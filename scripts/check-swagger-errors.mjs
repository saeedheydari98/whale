import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

async function listen(server) {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return server.address().port;
}
const reservation = createServer();
const upstreamPort = await listen(reservation);
await new Promise(resolve => reservation.close(resolve));
const portReservation = createServer();
const port = await listen(portReservation);
await new Promise(resolve => portReservation.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, ["scripts/swagger-server.mjs"], {
  windowsHide: true,
  env: { ...process.env, PORT: String(port), NEXT_API_ORIGIN: `http://127.0.0.1:${upstreamPort}`, SWAGGER_STRICT_PORT: "true" },
  stdio: "ignore",
});
let browser;
let upstream;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    try { if ((await fetch(origin)).ok) break; } catch { /* Wait for the local server. */ }
    await delay(250);
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const page = await browser.newPage();
  const runtimeErrors = [];
  page.on("pageerror", error => runtimeErrors.push(error.message));
  await page.goto(origin);
  const errors = page.locator('[role="alert"].errors-wrapper');
  await errors.waitFor();
  assert.match(await errors.innerText(), /Could not reach the Next.js API/);
  assert.equal(await errors.locator("button").count(), 0);
  // Error visibility must not depend on Swagger's old collapse state.
  await page.evaluate(() => window.ui.layoutActions.show(["errorPane"], false));
  assert.ok(await errors.isVisible());

  upstream = createServer((_request, response) => {
    response.writeHead(200, { "Content-Type": "application/json" });
    response.end(JSON.stringify({ openapi: "3.0.3", info: { title: "Recovered API", version: "1" }, paths: {} }));
  });
  await new Promise(resolve => upstream.listen(upstreamPort, "127.0.0.1", resolve));
  await page.reload();
  await page.getByText("Recovered API", { exact: false }).first().waitFor();
  assert.equal(await errors.count(), 0);

  await page.evaluate(() => window.ui.errActions.newThrownErr({
    type: "thrown", level: "error", source: "resolver",
    message: 'Unresolved reference <img src=x onerror="alert(1)">',
    path: "paths./api/example.get.responses.200",
  }));
  await errors.waitFor();
  assert.match(await errors.innerText(), /Unresolved reference <img/);
  assert.match(await errors.innerText(), /paths\.\/api\/example/);
  assert.equal(await errors.locator("img,button").count(), 0);
  assert.deepEqual(runtimeErrors, []);
  console.log("Swagger errors: upstream 502 message, always-visible text, recovery, resolver details and escaped markup passed.");
} finally {
  await browser?.close();
  child.kill();
  if (upstream) {
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  }
}
