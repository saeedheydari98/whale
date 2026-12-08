import { swaggerHtml } from "../lib/swagger-ui.mjs";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

const preferredPort = Number(process.env.PORT || process.env.SWAGGER_PORT || 3001);
const maxPort = preferredPort + 20;
let port = preferredPort;
const nextOrigin = process.env.NEXT_API_ORIGIN || "http://localhost:3000";
const openApiUrl = `${nextOrigin.replace(/\/$/, "")}/api/openapi`;

async function proxyApi(request, response, url) {
  try {
    // Keep browser requests and auth cookies on the Swagger origin. The upstream
    // host is fixed by configuration; paths cannot select another destination.
    const target = new URL(nextOrigin);
    target.pathname = url.pathname;
    target.search = url.search;
    const headers = new Headers();
    for (const name of ["accept", "authorization", "content-type", "cookie", "x-account-id"]) {
      const value = request.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }
    const hasBody = request.method !== "GET" && request.method !== "HEAD";
    const upstream = await fetch(target, {
      method: request.method,
      headers,
      ...(hasBody ? { body: request, duplex: "half" } : {}),
      redirect: "manual",
    });
    response.statusCode = upstream.status;
    for (const name of ["content-type", "cache-control", "location", "retry-after"]) {
      const value = upstream.headers.get(name);
      if (value) response.setHeader(name, value);
    }
    const cookies = upstream.headers.getSetCookie();
    if (cookies.length) response.setHeader("set-cookie", cookies);
    if (upstream.body && request.method !== "HEAD") {
      await pipeline(Readable.fromWeb(upstream.body), response);
    } else {
      response.end();
    }
  } catch {
    if (response.headersSent || response.destroyed) {
      response.destroy();
      return;
    }
    response.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify({
      ok: false,
      message: `Could not reach the Next.js API at ${nextOrigin}. Start it with npm run dev.`,
    }));
  }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host}`);

  const assets = ['swagger-ui.css', 'swagger-ui-bundle.js', 'swagger-ui-standalone-preset.js'];
  const asset = url.pathname.replace('/swagger-assets/', '');
  if (url.pathname.startsWith('/swagger-assets/') && assets.includes(asset)) {
    try {
      const root = dirname(createRequire(import.meta.url).resolve('swagger-ui-dist/package.json'));
      const body = await readFile(join(root, asset));
      response.writeHead(200, { 'Content-Type': asset.endsWith('.css') ? 'text/css' : 'text/javascript', 'X-Content-Type-Options': 'nosniff' });
      response.end(body);
    } catch { response.writeHead(500); response.end('Swagger asset unavailable'); }
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname === "/icon") {
    await proxyApi(request, response, url);
    return;
  }

  if (url.pathname === "/" || url.pathname === "/swagger") {
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
    });
    response.end(swaggerHtml());
    return;
  }

  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("Not found");
});

server.on("error", (error) => {
  if (error && error.code === "EADDRINUSE" && process.env.SWAGGER_STRICT_PORT !== "true" && port < maxPort) {
    const nextPort = port + 1;
    console.warn(`Port ${port} is already in use. Trying ${nextPort}...`);
    port = nextPort;
    server.listen(port, "0.0.0.0");
    return;
  }

  console.error(error);
  process.exit(1);
});

server.on("listening", () => {
  console.log(`Swagger UI is serving on http://localhost:${port}`);
  console.log(`OpenAPI source: ${openApiUrl}`);
});

server.listen(port, "0.0.0.0");
