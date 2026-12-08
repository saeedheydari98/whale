import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { CheckoutError, type OrderDatabase, type OrderLineInput } from "./order-core";
import { readFormattedPriceNumber } from "@/lib/price-format";
import { creditLimit, installmentSchedule, MAX_CREDIT, type WhalePayQuote } from "@/lib/whale-pay";
import { normalizeColorStock } from "@/lib/color-counts";
import { readCartItemColorSelection } from "@/lib/cart-color-selection";
import { runDiscountRules } from "./discount-service";

export async function whalePayTransaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await prisma.$transaction(work, { isolationLevel: "Serializable", timeout: 20_000 }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2034", "P2002"].includes(error.code) && attempt < 2) continue;
      throw error;
    }
  }
}

export async function whalePayAccount(db: OrderDatabase, userId: number) {
  // Match Prisma's configured schema, including isolated test/development schemas.
  const schema = new URL(process.env.DATABASE_URL!).searchParams.get("schema") || "public";
  const table = (name: string) => Prisma.raw(`"${schema.replaceAll('"', '""')}"."${name}"`);
  const [account, rules, stats, overdue, settings] = await Promise.all([
    db.whalePayAccount.findUnique({ where: { userId } }),
    db.whalePayCreditRule.findMany({ where: { active: true } }),
    db.$queryRaw<Array<{ count: bigint; amount: Prisma.Decimal }>>(Prisma.sql`
      SELECT count(*) AS count, COALESCE(sum(GREATEST(0, CASE WHEN o.subtotal ~ '^[0-9]+$' THEN o.subtotal::numeric ELSE 0 END - CASE WHEN o."discountAmount" ~ '^[0-9]+$' THEN o."discountAmount"::numeric ELSE 0 END)), 0) AS amount
      FROM ${table("Order")} o LEFT JOIN ${table("WhalePayContract")} c ON c."orderId" = o.id
      WHERE o."userId" = ${userId} AND o.status = 'paid' AND (c.id IS NULL OR c.status = 'settled')`),
    db.whalePayInstallment.count({ where: { paidAt: null, cancelledAt: null, sequence: { gt: 0 }, dueAt: { lt: new Date() }, contract: { userId, status: { in: ["active", "awaiting_payment"] } } } }),
    db.whalePaySetting.findUnique({ where: { id: 1 } }),
  ]);
  const { automatic, limit } = creditLimit(rules, Number(stats[0]?.count ?? 0), Number(stats[0]?.amount ?? 0), account?.manualCredit ?? 0, account?.manualMode ?? "add");
  const outstanding = account?.outstanding ?? 0;
  return {
    userId, enabled: settings?.enabled ?? false, manualCredit: account?.manualCredit ?? 0, manualMode: account?.manualMode ?? "add",
    automaticCredit: automatic, creditLimit: limit, outstanding, availableCredit: Math.max(0, limit - outstanding),
    blocked: account?.blocked ?? false, overdueCount: overdue, paymentInstructions: settings?.paymentInstructions ?? "",
  };
}

export async function quoteWhalePay(db: OrderDatabase, input: {
  userId: number; planId: string; lines: OrderLineInput[]; subtotal: number; discountAmount: number; walletAmount: number; total: number;
}): Promise<WhalePayQuote> {
  const [account, plan, products] = await Promise.all([
    whalePayAccount(db, input.userId),
    db.whalePayPlan.findUnique({ where: { id: input.planId } }),
    db.product.findMany({ where: { id: { in: input.lines.flatMap(line => line.productId ? [line.productId] : []) } }, select: { id: true, whalePayEligible: true, price: true, discountPrice: true } }),
  ]);
  if (!account.enabled || account.blocked || account.overdueCount > 0) throw new CheckoutError("خرید با وال‌پی غیرفعال است یا بدهی سررسیدشده دارید.", 409);
  if (!plan?.active) throw new CheckoutError("طرح اقساط در دسترس نیست.", 409);
  const eligible = input.lines.reduce((sum, line) => {
    const product = products.find(item => item.id === line.productId);
    return product?.whalePayEligible && (plan.allProducts || plan.productIds.includes(product.id))
      ? sum + readFormattedPriceNumber(product.discountPrice || product.price) * line.quantity : sum;
  }, 0);
  // Allocate the order discount proportionally and wallet to eligible goods first; shipping is always cash.
  if (![eligible, input.subtotal, input.discountAmount, input.walletAmount, input.total].every(value => Number.isSafeInteger(value) && value >= 0 && value <= MAX_CREDIT)) throw new CheckoutError("مبلغ سفارش خارج از محدوده وال‌پی است.", 422);
  const afterDiscount = input.subtotal > 0 ? Number(BigInt(eligible) * BigInt(input.subtotal - input.discountAmount) / BigInt(input.subtotal)) : 0;
  const principal = Math.min(input.total, Math.max(0, afterDiscount - input.walletAmount));
  if (!Number.isSafeInteger(input.total) || input.total > MAX_CREDIT || principal < Math.max(plan.minimumAmount, plan.installmentCount) || principal > plan.maximumAmount) {
    throw new CheckoutError("مبلغ محصولات مشمول با محدوده این طرح سازگار نیست.", 409);
  }
  if (principal > account.availableCredit) throw new CheckoutError("اعتبار قابل استفاده وال‌پی کافی نیست.", 409);
  const terms = { installmentCount: plan.installmentCount, firstPaymentAtCheckout: plan.firstPaymentAtCheckout, intervalDays: plan.intervalDays, dueDay: plan.dueDay };
  const schedule = installmentSchedule(principal, input.total - principal, terms);
  const confirmationToken = createHash("sha256").update(JSON.stringify({ planId: plan.id, terms, principal, total: input.total, lines: input.lines, discountAmount: input.discountAmount, walletAmount: input.walletAmount, dates: schedule.filter(item => item.sequence > 0).map(item => item.dueAt) })).digest("hex");
  return { confirmationToken, planId: plan.id, planName: plan.name, principal, upfrontAmount: schedule.find(item => item.sequence === 0)?.amount ?? 0, availableCredit: account.availableCredit, schedule, terms };
}

export async function reserveWhalePay(tx: Prisma.TransactionClient, input: { userId: number; orderId: string; requestKey: string; quote: WhalePayQuote }) {
  const { userId, orderId, requestKey, quote } = input;
  await tx.whalePayAccount.upsert({ where: { userId }, create: { userId, outstanding: quote.principal }, update: { outstanding: { increment: quote.principal } } });
  const contract = await tx.whalePayContract.create({ data: {
    userId, orderId, requestKey, principal: quote.principal, upfrontAmount: quote.upfrontAmount, outstanding: quote.principal,
    status: quote.upfrontAmount > 0 ? "awaiting_payment" : "active", planSnapshot: JSON.parse(JSON.stringify(quote)),
    installments: { create: quote.schedule.map(item => ({ ...item, dueAt: new Date(item.dueAt) })) },
  } });
  await tx.whalePayLedger.create({ data: { userId, type: "reserve", amount: quote.principal, reference: `reserve:${contract.id}`, details: { orderId } } });
  await tx.order.update({ where: { id: orderId }, data: { status: quote.upfrontAmount > 0 ? "awaiting_payment" : "credit_active", cashbackEarned: "0" } });
  return contract;
}

export async function submitWhalePayPayment(userId: number, installmentId: string, reference: string) {
  return whalePayTransaction(async tx => {
    const installment = await tx.whalePayInstallment.findUnique({ where: { id: installmentId }, include: { contract: true } });
    if (!installment || installment.contract.userId !== userId) throw new CheckoutError("قسط پیدا نشد.", 404);
    if (installment.cancelledAt || installment.contract.status === "cancelled") throw new CheckoutError("قرارداد لغو شده است.", 409);
    const previous = await tx.whalePayPayment.findUnique({ where: { reference } });
    if (previous?.installmentId === installmentId && previous.submittedBy === userId) return previous;
    if (previous) throw new CheckoutError("شماره پیگیری قبلاً ثبت شده است.", 409);
    if (installment.paidAt) throw new CheckoutError("قسط قبلاً تسویه شده است.", 409);
    const pending = await tx.whalePayPayment.findFirst({ where: { installmentId, status: "pending" } });
    if (pending) throw new CheckoutError("پرداخت این قسط در انتظار تأیید مدیر است.", 409);
    return tx.whalePayPayment.create({ data: { installmentId, reference, submittedBy: userId } });
  });
}

export async function reviewWhalePayPayment(actorId: number, paymentId: string, approve: boolean, note: string) {
  const result = await whalePayTransaction(async tx => {
    const payment = await tx.whalePayPayment.findUnique({ where: { id: paymentId }, include: { installment: { include: { contract: true } } } });
    if (!payment) throw new CheckoutError("پرداخت پیدا نشد.", 404);
    if (payment.status !== "pending") {
      if (payment.status === (approve ? "approved" : "rejected")) return payment;
      throw new CheckoutError("پرداخت قبلاً بررسی شده است.", 409);
    }
    const { installment } = payment;
    const contract = installment.contract;
    if (installment.cancelledAt || installment.paidAt || contract.status === "cancelled") throw new CheckoutError("قسط قابل تسویه نیست.", 409);
    const reviewed = await tx.whalePayPayment.update({ where: { id: paymentId }, data: { status: approve ? "approved" : "rejected", reviewedBy: actorId, reviewedAt: new Date(), reviewNote: note } });
    if (!approve) return reviewed;
    await tx.whalePayInstallment.update({ where: { id: installment.id }, data: { paidAt: new Date() } });
    await tx.whalePayAccount.update({ where: { userId: contract.userId }, data: { outstanding: { decrement: installment.principalAmount } } });
    const remaining = await tx.whalePayInstallment.count({ where: { contractId: contract.id, paidAt: null, cancelledAt: null } });
    const upfrontPending = await tx.whalePayInstallment.count({ where: { contractId: contract.id, sequence: 0, paidAt: null, cancelledAt: null } });
    const status = remaining === 0 ? "settled" : upfrontPending ? "awaiting_payment" : "active";
    await tx.whalePayContract.update({ where: { id: contract.id }, data: { outstanding: { decrement: installment.principalAmount }, status } });
    await tx.order.update({ where: { id: contract.orderId }, data: { status: status === "settled" ? "paid" : status === "active" ? "credit_active" : "awaiting_payment" } });
    await tx.whalePayLedger.create({ data: { userId: contract.userId, actorId, type: "repayment", amount: -installment.principalAmount, reference: `payment:${payment.id}`, details: { installmentId: installment.id, amount: installment.amount, note } } });
    return reviewed;
  });
  if (approve) await runDiscountRules({ userIds: [result.submittedBy] }).catch(error => console.error("Whale Pay discount rules:", error));
  return result;
}

export async function cancelWhalePayContract(actorId: number, contractId: string, reason: string) {
  return whalePayTransaction(async tx => {
    const contract = await tx.whalePayContract.findUnique({ where: { id: contractId }, include: { installments: true, order: { include: { items: true } } } });
    if (!contract) throw new CheckoutError("قرارداد پیدا نشد.", 404);
    if (contract.status === "cancelled") return contract;
    if (!["pending_approval", "processing"].includes(contract.order.fulfillmentStatus)) throw new CheckoutError("برای لغو، سفارش باید قبل از ارسال باشد.", 409);
    const now = new Date();
    await tx.whalePayInstallment.updateMany({ where: { contractId, paidAt: null }, data: { cancelledAt: now } });
    await tx.whalePayPayment.updateMany({ where: { installment: { contractId }, status: "pending" }, data: { status: "rejected", reviewedBy: actorId, reviewedAt: now, reviewNote: reason } });
    await tx.whalePayAccount.update({ where: { userId: contract.userId }, data: { outstanding: { decrement: contract.outstanding } } });
    const refund = contract.installments.filter(item => item.paidAt).reduce((sum, item) => sum + item.amount, 0) + Number(contract.order.walletAmount);
    if (refund > 0) {
      await tx.user.update({ where: { id: contract.userId }, data: { walletBalance: { increment: refund } } });
      await tx.walletTransaction.create({ data: { userId: contract.userId, orderId: contract.orderId, amount: refund, type: "whale_pay_refund" } });
    }
    for (const item of contract.order.items) {
      if (!item.productId) continue;
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) continue;
      const colors = normalizeColorStock(product.colorStock);
      const selected = readCartItemColorSelection(item.selectedColor, item.quantity);
      for (const [color, quantity] of Object.entries(selected)) colors[color] = (colors[color] ?? 0) + quantity;
      await tx.product.update({ where: { id: product.id }, data: { stockQuantity: { increment: item.quantity }, salesCount: { decrement: item.quantity }, colorStock: colors } });
    }
    if (contract.order.discountCode) await tx.discountCode.updateMany({ where: { code: contract.order.discountCode, userId: contract.userId }, data: { usedAt: null } });
    await tx.order.update({ where: { id: contract.orderId }, data: { status: "cancelled", fulfillmentStatus: "cancelled", statusHistory: { create: { status: "cancelled" } } } });
    await tx.whalePayLedger.create({ data: { userId: contract.userId, actorId, type: "cancel", amount: -contract.outstanding, reference: `cancel:${contractId}`, details: { reason, refundToWallet: refund } } });
    return tx.whalePayContract.update({ where: { id: contractId }, data: { status: "cancelled", outstanding: 0, cancelledAt: now } });
  });
}
