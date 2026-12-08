import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/api/auth";
import { apiOk, apiFail, apiServerError } from "@/lib/api/response";
import { rateLimit } from "@/lib/api/rate-limit";
import { parseJsonBody, validationError } from "@/lib/api/validation";
import { adminListQuerySchema, whalePayAdminSchema } from "@/lib/api/schemas";
import { cancelWhalePayContract, reviewWhalePayPayment, whalePayAccount, whalePayTransaction } from "@/lib/api/whale-pay-service";
import { CheckoutError } from "@/lib/api/order-core";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const limited = rateLimit(request); if (limited) return limited;
  const auth = await requireAdmin(request); if (!auth.ok) return auth.response;
  try {
    const params = new URL(request.url).searchParams;
    const scope = params.get("scope") ?? "settings";
    const productWhere = { deletedAt: null, ...(params.get("q") ? { title: { contains: params.get("q")!.slice(0, 200), mode: "insensitive" as const } } : {}) };
    if (scope === "settings") return apiOk({ settings: await prisma.whalePaySetting.findUnique({ where: { id: 1 } }) ?? { enabled: false, paymentInstructions: "" } });
    if (scope === "account") {
      const userId = Number(params.get("userId"));
      if (!Number.isSafeInteger(userId) || userId < 1) return apiFail("کاربر نامعتبر است.", 422);
      if (!await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })) return apiFail("کاربر پیدا نشد.", 404);
      return apiOk({ account: await whalePayAccount(prisma, userId) });
    }
    if (scope === "structure") {
      const [plans, rules, payments, contracts, ledger, products] = await Promise.all([
        prisma.whalePayPlan.count(), prisma.whalePayCreditRule.count(), prisma.whalePayPayment.count({ where: { status: "pending" } }), prisma.whalePayContract.count(), prisma.whalePayLedger.count(),
        prisma.product.count({ where: productWhere }),
      ]);
      const counts: Record<string, number> = { plans, rules, payments, contracts, ledger, products };
      const collection = params.get("collection");
      return collection ? apiOk({ structure: { count: counts[collection] ?? 0 } }) : apiOk(counts);
    }
    const parsed = adminListQuerySchema.safeParse(Object.fromEntries(params));
    if (!parsed.success) return validationError(parsed.error);
    const paging = { take: parsed.data.limit, skip: parsed.data.offset, orderBy: [{ createdAt: "desc" as const }, { id: "desc" as const }] };
    if (scope === "products") {
      const [items, total] = await Promise.all([prisma.product.findMany({ ...paging, where: productWhere, select: { id: true, title: true, whalePayEligible: true } }), prisma.product.count({ where: productWhere })]);
      const next = parsed.data.offset + items.length;
      return apiOk({ items, total, nextOffset: next < total ? next : null });
    }
    if (scope === "plans") { const [items, total] = await Promise.all([prisma.whalePayPlan.findMany(paging), prisma.whalePayPlan.count({})]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    if (scope === "rules") { const [items, total] = await Promise.all([prisma.whalePayCreditRule.findMany(paging), prisma.whalePayCreditRule.count({})]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    if (scope === "payments") { const [items, total] = await Promise.all([prisma.whalePayPayment.findMany({ ...paging, where: { status: "pending" }, include: { installment: { include: { contract: { select: { userId: true, orderId: true } } } } } }), prisma.whalePayPayment.count({ where: { status: "pending" } })]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    if (scope === "contracts") { const [items, total] = await Promise.all([prisma.whalePayContract.findMany(paging), prisma.whalePayContract.count({})]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    if (scope === "ledger") { const [items, total] = await Promise.all([prisma.whalePayLedger.findMany(paging), prisma.whalePayLedger.count({})]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    return apiFail("بخش نامعتبر است.", 422);
  } catch (error) { console.error("Admin Whale Pay read:", error); return apiServerError("دریافت اطلاعات وال‌پی انجام نشد."); }
}
export async function POST(request: Request) {
  const limited = rateLimit(request); if (limited) return limited;
  const auth = await requireAdmin(request); if (!auth.ok) return auth.response;
  const parsed = await parseJsonBody(request, whalePayAdminSchema); if (!parsed.ok) return parsed.response;
  const input = parsed.data;
  try {
    if (input.action === "settings") {
      const { enabled, paymentInstructions } = input;
      if (enabled && !paymentInstructions) return apiFail("راهنمای پرداخت را وارد کنید.", 422);
      return apiOk({ settings: await prisma.whalePaySetting.upsert({ where: { id: 1 }, create: { id: 1, enabled, paymentInstructions }, update: { enabled, paymentInstructions } }) });
    }
    if (input.action === "plan") {
      const { id, ...data } = input.plan;
      if (!data.allProducts && await prisma.product.count({ where: { id: { in: [...new Set(data.productIds)] } } }) !== new Set(data.productIds).size) return apiFail("محصول انتخاب‌شده وجود ندارد.", 422);
      return apiOk({ plan: id ? await prisma.whalePayPlan.update({ where: { id }, data }) : await prisma.whalePayPlan.create({ data }) });
    }
    if (input.action === "rule") {
      const { id, ...data } = input.rule;
      return apiOk({ rule: id ? await prisma.whalePayCreditRule.update({ where: { id }, data }) : await prisma.whalePayCreditRule.create({ data }) });
    }
    if (input.action === "credit") {
      await whalePayTransaction(async tx => {
      const { userId, manualCredit, manualMode, blocked, requestKey, reason } = input;
      const reference = `credit:${requestKey}`;
      const previous = await tx.whalePayLedger.findUnique({ where: { reference } });
      if (previous) {
        const details = previous.details as Record<string, unknown>;
        if (previous.userId !== userId || details.manualCredit !== manualCredit || details.manualMode !== manualMode || details.blocked !== blocked) throw new CheckoutError("شناسه درخواست متعلق به تغییر دیگری است.", 409);
        return tx.whalePayAccount.findUnique({ where: { userId } });
      }
      if (!await tx.user.findUnique({ where: { id: userId }, select: { id: true } })) throw new CheckoutError("کاربر پیدا نشد.", 404);
      const before = await tx.whalePayAccount.findUnique({ where: { userId } });
      const account = await tx.whalePayAccount.upsert({ where: { userId }, create: { userId, manualCredit, manualMode, blocked }, update: { manualCredit, manualMode, blocked } });
      await tx.whalePayLedger.create({ data: { userId, actorId: auth.user.id, type: "credit_limit", amount: manualCredit - (before?.manualCredit ?? 0), reference, details: { reason, before, manualCredit, manualMode, blocked } } });
      return account;
      });
      return apiOk({ account: await whalePayAccount(prisma, input.userId) });
    }
    if (input.action === "review") return apiOk({ payment: await reviewWhalePayPayment(auth.user.id, input.paymentId, input.approve, input.note) });
    return apiOk({ contract: await cancelWhalePayContract(auth.user.id, input.contractId, input.reason) });
  } catch (error) { if (error instanceof CheckoutError) return apiFail(error.message, error.status); console.error("Admin Whale Pay mutation:", error); return apiServerError("ذخیره تغییرات وال‌پی انجام نشد."); }
}
