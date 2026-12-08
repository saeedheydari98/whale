import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright";

const socket = createServer();
await new Promise(resolve => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise(resolve => socket.close(resolve));
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], { windowsHide: true, stdio: "ignore" });
let browser;
const plan = { id: "plan-fixture", name: "طرح آزمایشی", active: true, allProducts: true, productIds: [], installmentCount: 4, firstPaymentAtCheckout: true, intervalDays: 30, dueDay: null, minimumAmount: 1, maximumAmount: 5000000 };
const account = { enabled: true, blocked: false, overdueCount: 0, creditLimit: 5000000, availableCredit: 4000000, outstanding: 1000000, automaticCredit: 1000000, manualCredit: 4000000, manualMode: "add", paymentInstructions: "راهنمای پرداخت آزمایشی" };
try {
  for (let attempt = 0; ; attempt++) {
    try { if ((await fetch(origin + "/api/openapi")).ok) break; } catch {}
    if (attempt > 90) throw Error("Production server did not start");
    await delay(500);
  }
  assert.equal((await fetch(origin + "/api/whale-pay")).status, 401);
  assert.equal((await fetch(origin + "/api/admin/whale-pay")).status, 401);
  browser = await chromium.launch({ channel: "chrome", headless: true });
  for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();
    const errors = []; page.on("pageerror", error => errors.push(error.message));
    let mode = "user", paymentSubmitted = false, release;
    const gate = new Promise(resolve => { release = resolve; });
    let listRequested = false;
    const structures = new Set();
    const mutations = [];
    await page.route("**/api/**", async route => {
      const request = route.request(), url = new URL(request.url()), path = url.pathname;
      const reply = data => route.fulfill({ json: { ok: true, message: "REQUEST_SUCCEEDED", showMessage: "", data } });
      if (path === "/api/app/user" || path.startsWith("/api/auth/")) return reply({ user: { id: 987654, role: mode === "admin" ? "admin" : "user", adminPermissions: { whalePay: true }, username: "09123456789", email: "fixture@example.test", name: "کاربر آزمایشی", themeMode: "light", profile: { firstName: "علی", lastName: "رضایی", phone: "09123456789", email: "fixture@example.test", address: "تهران خیابان آزمایش", isAdminUnlocked: true } }, cart: { count: 0 } });
      if (path === "/api/user/structure" || path === "/api/admin/catalog/structure") return reply({ structure: { orders: 0, users: 0, products: 0, discounts: 0, unseenDiscounts: 0, unreadNotifications: 0, walletTransactions: 0 } });
      if (path === "/api/whale-pay" || path === "/api/admin/whale-pay") {
        const scope = url.searchParams.get("scope") ?? (mode === "admin" ? "settings" : "account");
        if (request.method() === "POST") {
          const body = request.postDataJSON(); mutations.push(body);
          if (body.installmentId) paymentSubmitted = true;
          return reply({ payment: { id: "receipt-fixture", status: "pending" }, plan });
        }
        if (scope === "account") return reply({ account });
        if (scope === "settings") return reply({ settings: { enabled: true, paymentInstructions: "تست" } });
        if (scope === "structure") {
          const collection = url.searchParams.get("collection"); structures.add(collection);
          return reply({ structure: { count: ["plans", "installments"].includes(collection) ? 1 : 0 } });
        }
        assert.ok(structures.has(scope), `${scope}: data requested before count`);
        const limit = Number(url.searchParams.get("limit"));
        assert.ok(limit > 0 && limit <= 100, `${scope}: missing measured limit`);
        if (scope === "installments") {
          listRequested = true; await gate;
          return reply({ items: [{ id: "installment-fixture", sequence: 1, amount: 250000, dueAt: "2027-01-08T20:29:59.999Z", paidAt: null, cancelledAt: null, contract: { orderId: "order-fixture", status: "active" }, payments: paymentSubmitted ? [{ status: "pending", reviewNote: null }] : [] }], total: 1, nextOffset: null });
        }
        return reply({ items: scope === "plans" ? [plan] : [], total: scope === "plans" ? 1 : 0, nextOffset: null });
      }
      if (path === "/api/cart") return reply({ cart: { items: [] } });
      if (path === "/api/user/notifications") return reply({ notifications: [], total: 0, nextOffset: null });
      return route.continue();
    });
    await page.goto(origin + "/panel/user?tab=whalePay");
    await page.waitForFunction(() => document.documentElement.dataset.themeReady === "true", { timeout: 60000 });
    for (let attempt = 0; !listRequested && attempt < 120; attempt++) await delay(250);
    assert.ok(listRequested, "Measured installment data request did not start");
    await delay(250);
    const bounds = () => page.locator("article").evaluateAll(nodes => nodes.filter(node => !node.closest('[data-loading-probe="true"]')).map(node => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
    const before = await bounds(); assert.equal(before.length, 1);
    release();
    await page.getByText("سفارش order-fixture", { exact: true }).waitFor();
    await delay(300);
    const after = await bounds(); assert.equal(after.length, 1);
    for (const key of ["x", "y", "width", "height"]) assert.ok(Math.abs(before[0][key] - after[0][key]) <= 2, `Installment ${key} shifted at ${viewport.width}: ${JSON.stringify({ before, after })}`);
    await page.getByRole("textbox", { name: "شماره پیگیری پرداخت", exact: true }).fill("TEST-RECEIPT-1234");
    await page.getByRole("button", { name: "ثبت برای تأیید مدیر", exact: true }).click();
    await page.getByText("در انتظار بررسی پرداخت", { exact: true }).waitFor();
    assert.equal(mutations[0].installmentId, "installment-fixture");
    mode = "admin";
    await page.evaluate(() => localStorage.clear());
    await page.goto(origin + "/panel/admin");
    await page.getByRole("heading", { name: "مدیریت وال‌پی", exact: true }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "طرح اقساط", exact: true }).click();
    await page.getByRole("button", { name: "ذخیره طرح", exact: true }).scrollIntoViewIfNeeded();
    await page.locator("[data-app-scroll-container]").evaluateAll(nodes => nodes.forEach(node => { node.scrollTop = node.scrollHeight; }));
    await page.getByRole("button", { name: "ویرایش", exact: true }).waitFor();
    await page.getByRole("button", { name: "ویرایش", exact: true }).click();
    await page.getByLabel("تعداد کل اقساط", { exact: true }).fill("6");
    await page.getByRole("button", { name: "ذخیره طرح", exact: true }).click();
    await page.getByText("تغییرات ذخیره شد.", { exact: true }).waitFor();
    assert.ok(mutations.some(body => body.action === "plan" && body.plan.installmentCount === 6 && body.plan.id === plan.id));
    await page.getByRole("button", { name: "تأیید پرداخت", exact: true }).click();
    await page.getByText("موردی وجود ندارد.", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(`Whale Pay browser ${viewport.width}px passed: structure-before-data, measured pagination, row geometry, receipt submission, plan edit, empty state and no runtime errors.`);
    await context.close();
  }
} finally { await browser?.close(); server.kill(); }
