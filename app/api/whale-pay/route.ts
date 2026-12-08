import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/api/auth";
import { apiOk, apiFail, apiServerError } from "@/lib/api/response";
import { rateLimit } from "@/lib/api/rate-limit";
import { parseJsonBody, validationError } from "@/lib/api/validation";
import { adminListQuerySchema, whalePayPaymentSchema } from "@/lib/api/schemas";
import { submitWhalePayPayment, whalePayAccount } from "@/lib/api/whale-pay-service";
import { CheckoutError } from "@/lib/api/order-core";

export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const limited = rateLimit(request); if (limited) return limited;
  const auth = await requireUser(request); if (!auth.ok) return auth.response;
  try {
    const params = new URL(request.url).searchParams;
    const scope = params.get("scope") ?? "account";
    const userId = auth.user.id;
    if (scope === "account") return apiOk({ account: await whalePayAccount(prisma, userId) });
    if (scope === "structure") {
      const [plans, installments] = await Promise.all([prisma.whalePayPlan.count({ where: { active: true } }), prisma.whalePayInstallment.count({ where: { contract: { userId } } })]);
      const counts: Record<string, number> = { plans, installments };
      const collection = params.get("collection");
      return collection ? apiOk({ structure: { count: counts[collection] ?? 0 } }) : apiOk(counts);
    }
    const parsed = adminListQuerySchema.safeParse(Object.fromEntries(params));
    if (!parsed.success) return validationError(parsed.error);
    const { limit, offset } = parsed.data;
    if (scope === "plans") { const [items, total] = await Promise.all([prisma.whalePayPlan.findMany({ where: { active: true }, take: limit, skip: offset, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }), prisma.whalePayPlan.count({ where: { active: true } })]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    if (scope === "installments") { const [items, total] = await Promise.all([prisma.whalePayInstallment.findMany({ where: { contract: { userId } }, take: limit, skip: offset, orderBy: [{ dueAt: "asc" }, { id: "asc" }], include: { payments: { orderBy: { createdAt: "desc" }, take: 1 }, contract: { select: { id: true, orderId: true, status: true, planSnapshot: true } } } }), prisma.whalePayInstallment.count({ where: { contract: { userId } } })]); const next = parsed.data.offset + items.length; return apiOk({ items, total, nextOffset: next < total ? next : null }); }
    return apiFail("بخش نامعتبر است.", 422);
  } catch (error) { console.error("Whale Pay read:", error); return apiServerError("دریافت اطلاعات وال‌پی انجام نشد."); }
}
export async function POST(request: Request) {
  const limited = rateLimit(request); if (limited) return limited;
  const auth = await requireUser(request); if (!auth.ok) return auth.response;
  const parsed = await parseJsonBody(request, whalePayPaymentSchema); if (!parsed.ok) return parsed.response;
  try { return apiOk({ payment: await submitWhalePayPayment(auth.user.id, parsed.data.installmentId, parsed.data.reference) }); }
  catch (error) { if (error instanceof CheckoutError) return apiFail(error.message, error.status); console.error("Whale Pay payment:", error); return apiServerError("ثبت پرداخت انجام نشد."); }
}
