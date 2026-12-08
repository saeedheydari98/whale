import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const require = createRequire(import.meta.url);
const cache = new Map();
let database;
function load(file) {
  file = path.resolve(file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} }; cache.set(file, module);
  const source = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const localRequire = name => {
    if (name === "@/lib/prisma") return { prisma: database };
    return name.startsWith("@/") || name.startsWith(".") ? load((name.startsWith("@/") ? path.resolve(name.slice(2)) : path.resolve(path.dirname(file), name)) + ".ts") : require(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${source}\n})`, { filename: file })(localRequire, module, module.exports);
  return module.exports;
}
const { installmentSchedule, creditLimit } = load("lib/whale-pay.ts");
const terms = { installmentCount: 4, firstPaymentAtCheckout: true, intervalDays: 30, dueDay: null };
for (let count = 1; count <= 36; count++) for (const first of [true, false]) {
  const schedule = installmentSchedule(100003, 30000, { ...terms, installmentCount: count, firstPaymentAtCheckout: first }, new Date("2026-12-08T10:00:00Z"));
  assert.equal(schedule.reduce((sum, item) => sum + item.principalAmount, 0), 100003);
  assert.equal(schedule.reduce((sum, item) => sum + item.amount, 0), 130003);
  assert.equal(schedule.filter(item => item.principalAmount > 0).length, count);
  assert.equal(new Set(schedule.map(item => item.sequence)).size, schedule.length);
  assert.ok(schedule.every(item => Number.isInteger(item.amount) && item.amount > 0));
}
const monthEnd = installmentSchedule(1000, 0, { ...terms, dueDay: 31 }, new Date("2027-01-31T23:00:00+03:30"));
assert.equal(monthEnd[1].dueAt, "2027-02-28T20:29:59.999Z");
assert.equal(monthEnd[2].dueAt, "2027-03-31T20:29:59.999Z");
const rule = { baseCredit: 100, purchaseCountStep: 2, creditPerCountStep: 50, purchaseAmountStep: 1000, creditPerAmountStep: 20, maximumCredit: 500 };
assert.deepEqual(creditLimit([rule], 5, 2100, 300, "add"), { automatic: 240, limit: 540 });
assert.deepEqual(creditLimit([rule], 5, 2100, 300, "override"), { automatic: 240, limit: 300 });
assert.equal(creditLimit([rule], 1000, 10000000, 0, "add").limit, 500);
assert.throws(() => installmentSchedule(3, 0, terms));
assert.throws(() => installmentSchedule(Number.MAX_SAFE_INTEGER, 0, terms));
console.log("Whale Pay money, rounding, credit-rule and calendar checks passed (72 schedule combinations).");
if (!process.argv.includes("--database")) process.exit(0);

// Every fixture lives in a fresh generated schema. No existing application rows are used or changed.
require("@next/env").loadEnvConfig(process.cwd());
const { PrismaClient } = require("@prisma/client");
const schema = `whale_pay_test_${randomUUID().replaceAll("-", "")}`;
assert.match(schema, /^whale_pay_test_[a-f0-9]{32}$/);
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set("schema", schema);
const setupUrl = new URL(url);
// Match the application's Neon adapter at runtime; use direct TCP only for DDL.
if (setupUrl.hostname.endsWith(".neon.tech")) setupUrl.hostname = setupUrl.hostname.replace("-pooler.", ".");
process.env.DATABASE_URL = url.toString();
if (url.hostname.endsWith(".neon.tech")) {
  const { Pool, neonConfig } = require("@neondatabase/serverless");
  const { PrismaNeon } = require("@prisma/adapter-neon");
  neonConfig.webSocketConstructor = require("ws");
  neonConfig.poolQueryViaFetch = true;
  database = new PrismaClient({ adapter: new PrismaNeon(new Pool({ connectionString: url.toString() }), { schema }) });
} else database = new PrismaClient({ datasourceUrl: url.toString() });
try {
  for (let attempt = 0; ; attempt++) {
    try {
      execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "db", "push", "--skip-generate"], {
        env: { ...process.env, DATABASE_URL: setupUrl.toString() }, stdio: "pipe", timeout: 120000,
      });
      break;
    } catch (error) {
      if (attempt === 2 || !String(error.stderr).includes("Schema engine error")) throw error;
      await database.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    }
  }
  console.log("Isolated database schema created; running real transactions.");
  const service = load("lib/api/whale-pay-service.ts");
  const checkout = load("lib/api/checkout-service.ts");
  const inPerson = load("lib/api/in-person-order-service.ts");
  const customer = await database.user.create({ data: { email: "whalepay-fixture@example.test", profiles: { create: { firstName: "علی", lastName: "رضایی", phone: "09123456789", email: "fixture@example.test", address: "تهران خیابان آزمایش" } }, whalePayAccount: { create: { manualCredit: 1000 } } }, include: { profiles: true } });
  await database.whalePaySetting.create({ data: { id: 1, enabled: true, paymentInstructions: "Test only" } });
  const plan = await database.whalePayPlan.create({ data: { name: "Fixture four", ...terms } });
  const product = await database.product.create({ data: { title: "Fixture", description: "Fixture", price: "1000", stockQuantity: 10 } });
  await database.discountRule.create({ data: { name: "Two paid purchases only", audienceType: "purchase_count", minimumValue: 2, lookbackDays: 30, discountType: "percentage", percent: 5, validDays: 10 } });
  await database.cart.create({ data: { profileId: customer.profiles[0].id, items: { create: { productId: product.id, title: "Fixture", description: "Fixture", price: "1", quantity: 1 } } } });
  const input = { userId: customer.id, shippingMethod: "pickup", whalePayPlanId: plan.id, requestKey: randomUUID() };
  const quote = await checkout.quoteCheckout(input);
  assert.equal(quote.whalePay.principal, 1000, "server price overrides stale cart price");
  assert.equal(quote.whalePay.upfrontAmount, 250);
  await assert.rejects(() => checkout.completeCheckout(input), error => error.status === 409, "requires accepted quote");
  input.whalePayConfirmation = quote.whalePay.confirmationToken;
  const results = await Promise.all([checkout.completeCheckout(input), checkout.completeCheckout(input)]);
  assert.equal(results[0].orderId, results[1].orderId, "concurrent same-key checkout creates one order");
  assert.equal(await database.order.count(), 1);
  let contract = await database.whalePayContract.findFirst({ include: { installments: { orderBy: { sequence: "asc" } } } });
  assert.equal((await service.whalePayAccount(database, customer.id)).outstanding, 1000);
  assert.equal((await database.order.findUnique({ where: { id: contract.orderId } })).status, "awaiting_payment");
  await assert.rejects(() => service.submitWhalePayPayment(customer.id + 99, contract.installments[0].id, "TEST-OTHER-USER"), error => error.status === 404);
  const payment = await service.submitWhalePayPayment(customer.id, contract.installments[0].id, "TEST-FIRST-PAYMENT");
  assert.equal((await service.submitWhalePayPayment(customer.id, contract.installments[0].id, "TEST-FIRST-PAYMENT")).id, payment.id);
  await assert.rejects(() => service.submitWhalePayPayment(customer.id, contract.installments[0].id, "TEST-PENDING-DUPLICATE"), error => error.status === 409);
  await Promise.all([service.reviewWhalePayPayment(customer.id, payment.id, true, "Test receipt verified"), service.reviewWhalePayPayment(customer.id, payment.id, true, "Test receipt verified")]);
  assert.equal((await service.whalePayAccount(database, customer.id)).outstanding, 750);
  assert.equal(await database.whalePayLedger.count({ where: { type: "repayment" } }), 1);
  assert.equal((await database.order.findUnique({ where: { id: contract.orderId } })).status, "credit_active");
  await service.cancelWhalePayContract(customer.id, contract.id, "Fixture cancellation");
  await service.cancelWhalePayContract(customer.id, contract.id, "Fixture retry");
  assert.equal((await database.user.findUnique({ where: { id: customer.id } })).walletBalance, 250);
  assert.equal((await database.product.findUnique({ where: { id: product.id } })).stockQuantity, 10);
  assert.equal((await service.whalePayAccount(database, customer.id)).outstanding, 0);
  assert.equal(await database.walletTransaction.count({ where: { type: "whale_pay_refund" } }), 1);
  await assert.rejects(() => service.submitWhalePayPayment(customer.id, contract.installments[1].id, "TEST-CANCELLED-PAYMENT"), error => error.status === 409);
  // Two independent purchases compete for one credit limit.
  await database.product.update({ where: { id: product.id }, data: { price: "600" } });
  const sale = { customerUserId: customer.id, lines: [{ productId: product.id, title: "Fixture", description: "Fixture", price: "600", quantity: 1 }], whalePayPlanId: plan.id, useWallet: false };
  const saleQuote = await inPerson.quoteInPersonOrder(sale);
  const concurrent = await Promise.allSettled([1, 2].map(() => inPerson.completeInPersonOrder({ ...sale, requestKey: randomUUID(), whalePayConfirmation: saleQuote.whalePay.confirmationToken })));
  assert.equal(concurrent.filter(item => item.status === "fulfilled").length, 1, "credit must not be overspent concurrently");
  assert.equal((await service.whalePayAccount(database, customer.id)).outstanding, 600);
  contract = await database.whalePayContract.findFirst({ where: { status: "awaiting_payment" }, include: { installments: true } });
  await database.whalePayInstallment.update({ where: { id: contract.installments.find(item => item.sequence === 1).id }, data: { dueAt: new Date("2020-01-01") } });
  await assert.rejects(() => inPerson.quoteInPersonOrder(sale), error => error.status === 409, "overdue debt blocks new credit");
  for (const installment of contract.installments) {
    const receipt = await service.submitWhalePayPayment(customer.id, installment.id, `TEST-SETTLE-${installment.id}`);
    await service.reviewWhalePayPayment(customer.id, receipt.id, true, "Test settlement");
  }
  assert.equal((await database.whalePayContract.findUnique({ where: { id: contract.id } })).status, "settled");
  assert.equal((await service.whalePayAccount(database, customer.id)).outstanding, 0);
  await database.whalePayCreditRule.create({ data: { name: "Fixture rule", ...rule } });
  const credited = await service.whalePayAccount(database, customer.id);
  assert.equal(credited.automaticCredit, 100, "cancelled purchase must not count towards rule thresholds");
  assert.equal(credited.creditLimit, 1100);
  assert.equal(await database.discountCode.count(), 0, "cancelled and unpaid purchases must not grant purchase-based discounts");
  await database.product.update({ where: { id: product.id }, data: { whalePayEligible: false } });
  await assert.rejects(() => inPerson.quoteInPersonOrder(sale), error => error.status === 409);
  console.log("Whale Pay isolated PostgreSQL integration passed: authoritative prices, quote acceptance, concurrent checkout/credit limits, ownership, duplicate payment/approval, cancellation/refund/restock, overdue block, early repayment, settlement and credit rules.");
} catch (error) {
  // CLI stderr may include database connection details; report only the safe message.
  if (error.stderr) throw new Error("Isolated database setup failed: " + String(error.stderr).replace(/postgres(?:ql)?:\/\/\S+/g, "[redacted database URL]"));
  throw error;
} finally {
  try { await database.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`); }
  finally { await database.$disconnect(); }
}
