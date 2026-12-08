import { parseJsonBody } from "@/lib/api/validation";
import { whalePayCheckoutSchema } from "@/lib/api/schemas";
import { apiFail, apiOk, apiServerError } from "@/lib/api/response";
import { requireUser } from "@/lib/api/auth";
import { rateLimit } from "@/lib/api/rate-limit";
import { CheckoutError, normalizeShippingMethod, quoteCheckout } from "@/lib/api/checkout-service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  const limited = rateLimit(request);
  if (limited) return limited;
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  try {
    const parsed = await parseJsonBody(request, whalePayCheckoutSchema);
    if (!parsed.ok) return parsed.response;
    const body = parsed.data;
    const quote = await quoteCheckout({
      userId: auth.user.id,
      shippingMethod: normalizeShippingMethod(body.shippingMethod),
      discountCode: body.discountCode,
      whalePayPlanId: body.whalePayPlanId,
      requestKey: body.requestKey,
    });
    return apiOk({ quote });
  } catch (error) {
    if (error instanceof CheckoutError) return apiFail(error.message, error.status);
    console.error("Checkout quote error:", error);
    return apiServerError("استعلام مبلغ پرداخت انجام نشد.");
  }
}
