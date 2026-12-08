import { z } from "zod";
import { whalePayAdminSchema, whalePayPlanSchema, whalePayRuleSchema, whalePayPaymentSchema } from "./api/schemas";

type Schema = Record<string, unknown>;
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const money = { type: "integer", minimum: 0, maximum: 2000000000, example: 1000000 };
const id = { type: "string", example: "cm_whale_pay_1" };
const date = { type: "string", format: "date-time", example: "2026-12-08T10:00:00.000Z" };
const text = { type: "string" };
const bool = { type: "boolean" };
const nullableDate = { ...date, nullable: true };
const object = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: "object", properties, required });
const list = (schema: Schema) => ({ type: "array", items: schema });
const input = (schema: z.ZodType) => z.toJSONSchema(schema, { target: "openapi-3.0", io: "input" }) as Schema;
export const whalePayCheckoutProperties = {
  whalePayPlanId: { ...id, description: "Optional active Whale Pay plan; omit for ordinary checkout." },
  requestKey: { type: "string", format: "uuid", example: "a7e99574-b2f4-4c94-8d16-389a8388bd6b", description: "Required with Whale Pay. Reuse for retries of the same purchase." },
  whalePayConfirmation: { type: "string", pattern: "^[a-f0-9]{64}$", example: "a".repeat(64), description: "For submission, echo confirmationToken from the latest quote. Changed prices or terms return 409." },
};
export const whalePaySchemas: Record<string, Schema> = {
  WhalePayAdminInput: input(whalePayAdminSchema),
  WhalePayPaymentInput: input(whalePayPaymentSchema),
  WhalePayPlan: input(whalePayPlanSchema),
  WhalePayRule: input(whalePayRuleSchema),
  WhalePaySettings: object({ enabled: bool, paymentInstructions: text }),
  WhalePayAccount: object({ userId: { type: "integer", minimum: 1 }, enabled: bool, blocked: bool, overdueCount: money, manualCredit: money, manualMode: { type: "string", enum: ["add", "override"] }, automaticCredit: money, creditLimit: money, outstanding: money, availableCredit: money, paymentInstructions: text }),
  WhalePayScheduleItem: object({ sequence: { type: "integer", minimum: 0 }, amount: money, principalAmount: money, dueAt: date }),
  WhalePayQuote: object({ confirmationToken: whalePayCheckoutProperties.whalePayConfirmation, planId: id, planName: text, principal: money, upfrontAmount: money, availableCredit: money, schedule: list(ref("WhalePayScheduleItem")), terms: object({ installmentCount: { type: "integer", minimum: 1, maximum: 36 }, firstPaymentAtCheckout: bool, intervalDays: { type: "integer", minimum: 1, maximum: 365 }, dueDay: { type: "integer", minimum: 1, maximum: 31, nullable: true } }) }),
  WhalePayContract: object({ id, userId: { type: "integer", minimum: 1 }, orderId: id, requestKey: whalePayCheckoutProperties.requestKey, status: { type: "string", enum: ["awaiting_payment", "active", "settled", "cancelled"] }, planSnapshot: ref("WhalePayQuote"), principal: money, upfrontAmount: money, outstanding: money, cancelledAt: nullableDate, createdAt: date }),
  WhalePayPayment: object({ id, installmentId: id, reference: { type: "string", example: "TEST-RECEIPT-10001" }, status: { type: "string", enum: ["pending", "approved", "rejected"] }, submittedBy: { type: "integer", minimum: 1 }, reviewedBy: { type: "integer", minimum: 1, nullable: true }, reviewNote: { type: "string", nullable: true }, createdAt: date, reviewedAt: nullableDate }),
  WhalePayInstallment: object({ id, contractId: id, sequence: { type: "integer", minimum: 0 }, amount: money, principalAmount: money, dueAt: date, paidAt: nullableDate, cancelledAt: nullableDate, payments: list(ref("WhalePayPayment")), contract: object({ id, orderId: id, status: text, planSnapshot: ref("WhalePayQuote") }) }),
  WhalePayReviewPayment: { allOf: [ref("WhalePayPayment"), object({ installment: object({ id, amount: money, sequence: money, contract: object({ userId: { type: "integer", minimum: 1 }, orderId: id }) }) })] },
  WhalePayProductOption: object({ id: { type: "integer", minimum: 1 }, title: text, whalePayEligible: bool }),
  WhalePayLedger: object({ id, userId: { type: "integer", minimum: 1 }, actorId: { type: "integer", nullable: true }, type: { type: "string", enum: ["reserve", "repayment", "cancel", "credit_limit"] }, amount: { type: "integer" }, reference: id, details: { type: "object", additionalProperties: true }, createdAt: date }),
};
const defaultPlan = { name: "Four installments", active: true, allProducts: true, productIds: [], installmentCount: 4, firstPaymentAtCheckout: true, intervalDays: 30, dueDay: null, minimumAmount: 10000, maximumAmount: 10000000 };
const examples = {
  settings: { action: "settings", enabled: true, paymentInstructions: "Development: enter a test transfer reference; an administrator must approve it." },
  allProductsPlan: { action: "plan", plan: defaultPlan },
  selectedProductsPlan: { action: "plan", plan: { ...defaultPlan, allProducts: false, productIds: [1, 2], firstPaymentAtCheckout: false, installmentCount: 3, dueDay: 5 } },
  automaticCredit: { action: "rule", rule: { name: "Loyal customers", active: true, baseCredit: 1000000, purchaseCountStep: 3, creditPerCountStep: 500000, purchaseAmountStep: 10000000, creditPerAmountStep: 500000, maximumCredit: 10000000 } },
  personalCredit: { action: "credit", userId: 1, manualCredit: 5000000, manualMode: "override", blocked: false, reason: "Development credit grant", requestKey: "a7e99574-b2f4-4c94-8d16-389a8388bd6b" },
  approvePayment: { action: "review", paymentId: "cm_payment_1", approve: true, note: "Transfer verified" },
  rejectPayment: { action: "review", paymentId: "cm_payment_1", approve: false, note: "Reference not found" },
  cancelContract: { action: "cancel", contractId: "cm_contract_1", reason: "Customer cancelled before shipment" },
};
export const whalePayAdminExamples = Object.fromEntries(Object.entries(examples).map(([name, value]) => [name, { summary: name, value }]));
export const whalePayReadData = (admin: boolean): Schema => ({ anyOf: [
  object({ account: ref("WhalePayAccount") }),
  ...(admin ? [object({ settings: ref("WhalePaySettings") })] : []),
  object({ structure: object({ count: money }) }),
  object(Object.fromEntries((admin ? ["plans", "rules", "payments", "contracts", "ledger", "products"] : ["plans", "installments"]).map(key => [key, money]))),
  ...["WhalePayPlan", ...(admin ? ["WhalePayRule", "WhalePayReviewPayment", "WhalePayContract", "WhalePayLedger", "WhalePayProductOption"] : ["WhalePayInstallment"])].map(name => object({ items: list(ref(name)), total: money, nextOffset: { ...money, nullable: true } })),
] });
