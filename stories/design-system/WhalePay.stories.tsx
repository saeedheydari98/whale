import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { WhalePaySummary } from "@/app/design-system/components/commerce/whale-pay";
import { installmentSchedule } from "@/lib/whale-pay";

const terms = { installmentCount: 4, firstPaymentAtCheckout: true, intervalDays: 30, dueDay: null };
const meta = {
  title: "Commerce/Whale Pay", component: WhalePaySummary, tags: ["autodocs"],
  args: { quote: { confirmationToken: "a".repeat(64), planId: "four", planName: "وال‌پی چهار قسطه", principal: 1_000_003, upfrontAmount: 280001, availableCredit: 5_000_000, terms, schedule: installmentSchedule(1_000_003, 30000, terms, new Date("2026-12-08T10:00:00Z")) } },
} satisfies Meta<typeof WhalePaySummary>;
export default meta;
type Story = StoryObj<typeof meta>;
export const MixedBasket: Story = {};
export const DeferredFirstPayment: Story = { args: { quote: { ...meta.args.quote, upfrontAmount: 0, terms: { ...terms, firstPaymentAtCheckout: false }, schedule: installmentSchedule(1_000_003, 0, { ...terms, firstPaymentAtCheckout: false }, new Date("2026-12-08T10:00:00Z")) } } };
export const MonthEnd: Story = { args: { quote: { ...meta.args.quote, terms: { ...terms, dueDay: 31 }, schedule: installmentSchedule(1_000_003, 30000, { ...terms, dueDay: 31 }, new Date("2027-01-31T10:00:00Z")) } } };
