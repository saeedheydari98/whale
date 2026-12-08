export const MAX_CREDIT = 2_000_000_000;

export type WhalePayTerms = {
  installmentCount: number;
  firstPaymentAtCheckout: boolean;
  intervalDays: number;
  /** Monthly Gregorian day, clamped to the last day of shorter months. */
  dueDay: number | null;
};
export type WhalePayScheduleItem = { sequence: number; amount: number; principalAmount: number; dueAt: string };
export type WhalePayQuote = {
  confirmationToken: string;
  planId: string; planName: string; principal: number; upfrontAmount: number;
  availableCredit: number; schedule: WhalePayScheduleItem[]; terms: WhalePayTerms;
};

export function creditLimit(rules: Array<{
  baseCredit: number; purchaseCountStep: number; creditPerCountStep: number;
  purchaseAmountStep: number; creditPerAmountStep: number; maximumCredit: number;
}>, count: number, amount: number, manualCredit: number, manualMode: string) {
  const automatic = Math.min(MAX_CREDIT, rules.reduce((sum, rule) => sum + Math.min(rule.maximumCredit,
    rule.baseCredit + Math.floor(count / rule.purchaseCountStep) * rule.creditPerCountStep
    + Math.floor(amount / rule.purchaseAmountStep) * rule.creditPerAmountStep), 0));
  return { automatic, limit: Math.min(MAX_CREDIT, manualMode === "override" ? manualCredit : automatic + manualCredit) };
}

/** Fixed Tehran offset: Iran no longer observes DST. Dates represent 23:59:59 Tehran. */
function dueDate(now: Date, index: number, terms: WhalePayTerms) {
  if (index === 0) return now.toISOString();
  const local = new Date(now.getTime() + 210 * 60_000);
  let date: Date;
  if (terms.dueDay !== null) {
    const month = local.getUTCMonth() + index;
    const last = new Date(Date.UTC(local.getUTCFullYear(), month + 1, 0)).getUTCDate();
    date = new Date(Date.UTC(local.getUTCFullYear(), month, Math.min(terms.dueDay, last), 20, 29, 59, 999));
  } else {
    date = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() + index * terms.intervalDays, 20, 29, 59, 999));
  }
  return date.toISOString();
}

export function installmentSchedule(principal: number, cashRemainder: number, terms: WhalePayTerms, now = new Date()): WhalePayScheduleItem[] {
  if (![principal, cashRemainder].every(value => Number.isSafeInteger(value) && value >= 0 && value <= MAX_CREDIT)
    || principal < terms.installmentCount || terms.installmentCount < 1 || terms.installmentCount > 36
    || !Number.isInteger(terms.installmentCount) || !Number.isInteger(terms.intervalDays) || terms.intervalDays < 1
    || (terms.dueDay !== null && (!Number.isInteger(terms.dueDay) || terms.dueDay < 1 || terms.dueDay > 31))) {
    throw new Error("Invalid installment terms");
  }
  const base = Math.floor(principal / terms.installmentCount);
  const remainder = principal % terms.installmentCount;
  const schedule: WhalePayScheduleItem[] = [];
  for (let i = 0; i < terms.installmentCount; i++) {
    const sequence = i + (terms.firstPaymentAtCheckout ? 0 : 1);
    const part = base + (i < remainder ? 1 : 0);
    schedule.push({ sequence, principalAmount: part, amount: part + (sequence === 0 ? cashRemainder : 0), dueAt: dueDate(now, sequence, terms) });
  }
  if (!terms.firstPaymentAtCheckout && cashRemainder > 0) schedule.unshift({ sequence: 0, amount: cashRemainder, principalAmount: 0, dueAt: now.toISOString() });
  return schedule;
}
