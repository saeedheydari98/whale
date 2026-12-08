# Whale Pay development flow

Whale Pay is an internal, interest-free installment facility. It does not call a credit bureau or a payment gateway. All amounts are integer **toman**. It starts disabled. Existing ordinary checkout retains its development behavior.

## Configure and try it

1. Apply `npx prisma migrate deploy` and regenerate Prisma. Docker's database service applies the migration before starting the application; production images already copy `prisma/` and build from source. No additional service, port or secret is needed.
2. Sign in as the superadmin, or grant an administrator the separate `whalePay` permission in access management.
3. Open **Admin → Whale Pay → Settings**, enter development payment instructions and enable the facility.
4. Create an installment plan: 1–36 installments, first payment at checkout or deferred, minimum/maximum eligible amount, every N days or a fixed Gregorian day of each subsequent month. Shorter months clamp to their last day. Dates display in Persian and use Tehran time; future installments are due at 23:59:59 Tehran. Four installments with the first at checkout means one now and three later.
5. Apply the plan to all eligible products or choose individual products using the product search. The product creation/edit switch `whalePayEligible` overrides every plan: an excluded product always requires ordinary payment.
6. Configure active credit rules, a personal limit, or both. Each rule contributes base credit plus `floor(paidCount/countStep) × countCredit` plus `floor(paidGoodsAmount/amountStep) × amountCredit`, capped by that rule. Active rules add together. Personal `add` adds a limit; `override` replaces automatic entitlement, including with zero. The combined technical maximum is 2,000,000,000 toman. Lowering a limit never erases debt. A blocked account can still repay existing debt.
7. With a registered customer, complete the profile, add products and choose a Whale Pay plan at checkout. The preview shows the upfront payment and every due date. Mixed carts finance only eligible goods; discounts are allocated proportionally, wallet funds reduce eligible goods first, shipping and other goods are due upfront. Insufficient credit rejects the plan and keeps the cart. No automatic cashback is awarded on Whale Pay orders.
8. Submit the purchase. The server checks prices, stock, credit and the accepted preview again inside a serializable transaction. A changed preview requires re-quoting. The order and contract are recorded together. An initial payment, if present, must be approved before fulfillment can progress. In-person sales use the same flow with an existing selected customer account.
9. In **User → Whale Pay**, enter a test payment reference for an installment. In **Admin → Whale Pay → Payment review**, add a note and approve or reject it. A submitted reference alone does not settle a debt. Approval frees exactly the principal in that installment; early payment is allowed. Subsequent overdue installments prevent new credit purchases. There are no automated late penalties.
10. Before shipment, an administrator can cancel a contract with a reason. Unpaid installments are cancelled, pending receipts rejected, remaining credit released, inventory restored and confirmed payments plus consumed wallet funds refunded to the wallet exactly once. Shipped/delivered returns and partial returns are outside this development version; the API refuses pre-shipment cancellation after shipment.

## Consistency and API contract

- Account entitlement is evaluated on demand, so new users immediately receive the current rules without a mass-update job. Repeated evaluation never grants duplicate money. Purchase rules use fully settled, non-cancelled orders and goods amounts after discount, excluding shipping. Unsettled credit purchases cannot inflate the credit used to fund themselves.
- Credit is separate from the cash wallet. `outstanding` reserves the entire financed principal, including an initial financed installment until confirmed. Payment principal releases credit; cash shipping does not.
- Contract snapshots preserve plan terms and schedule when administrators later edit or disable a plan. The preview's `confirmationToken` must be echoed at submission. Reuse the same UUID `requestKey` and confirmation on retries. Conflicting reuse returns 409. Serializable transactions retry serialization/unique races, bounded to three attempts.
- Payment references are globally unique; one pending submission per installment is enforced transactionally. Ownership checks prevent customers from accessing another customer's installments. Review and cancellation are idempotent and recorded in the credit ledger.
- `GET /api/whale-pay`: `scope=account`, `structure`, `plans`, or `installments`. `POST` submits a receipt. All require login.
- `GET /api/admin/whale-pay`: `scope=settings`, `account&userId=…`, `structure`, `plans`, `rules`, `payments` (pending only), `contracts`, `ledger`, or `products`. `POST` actions: `settings`, `plan`, `rule`, `credit`, `review`, `cancel`. All require the Whale Pay admin permission.
- Collections fetch `scope=structure&collection=…` before measured `limit`/`offset` data. Structure is count-only. Account-scoped query keys and invalidation keep users isolated. Swagger contains English descriptions and request/response examples, including every admin action.
- Ordinary order fulfillment cannot advance awaiting-payment or cancelled orders. Cancelled orders have an explicit display state.

## Validation

`npm run check:whale-pay` checks credit formulas, bounded integer arithmetic, rounding and 72 schedule combinations. `npm run check:whale-pay -- --database` creates a uniquely named temporary PostgreSQL schema, tests the real services and transactions, and drops only that schema. It requires a development `DATABASE_URL` with schema-creation permission. It never uses existing customer rows. Integration coverage includes concurrent duplicate checkout, competing purchases against one limit, stale prices, quote acceptance, ownership, duplicate receipts/approvals, overdue blocking, settlement and cancellation/refund/restock.

Also run `npm run check:openapi`, `npm run check:ui`, `npx tsc --noEmit`, `npm run build`, `npm run build-storybook`, `npm run check:whale-pay-browser` and the affected SEO checks. The browser check starts a local production server, mocks payment mutations, and checks mobile/desktop geometry and request gating. Storybook → Commerce/Whale Pay covers mixed carts, deferred first payment and short months without a database.

## Flow references

Reviewed on 2026-12-08: [SnappPay pay-in-four](https://snapppay.ir/pay-in-four/) describes selecting goods, choosing installments at checkout and paying the first installment; [Digipay BNPL](https://www.mydigipay.com/bnpl/c-bnpl/) describes monthly/four-installment options, online/in-person purchases and credit replenishment after repayment. These informed the preview, first-payment and revolving-credit flows. Whale Pay uses its own configurable terms and manual credit decisions; it does not integrate with either provider or reproduce their changing credit limits, eligibility assessments or fees.
