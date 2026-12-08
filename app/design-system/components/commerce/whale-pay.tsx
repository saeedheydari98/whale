"use client";

import { AppHeading } from "../ui/text";
import { formatAmount } from "@/lib/price-format";
import type { WhalePayQuote } from "@/lib/whale-pay";

export function WhalePaySummary({ quote }: { quote: WhalePayQuote }) {
  return <section className="flex flex-col gap-3" aria-label="برنامه اقساط وال‌پی">
    <AppHeading level={3} className="text-base font-bold">{quote.planName}</AppHeading>
    <div className="flex flex-wrap gap-4">
      <span>مبلغ اعتباری: {formatAmount(quote.principal)} تومان</span>
      <span>پرداخت اولیه: {formatAmount(quote.upfrontAmount)} تومان</span>
    </div>
    <div className="flex flex-col gap-2">
      {quote.schedule.map(item => <div key={item.sequence} className="flex flex-wrap justify-between gap-2 border-b border-primary-border py-2">
        <span>{item.sequence === 0 ? "پرداخت اولیه" : `قسط ${item.sequence}`}</span>
        <span>{item.sequence === 0 ? "هنگام خرید" : new Date(item.dueAt).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}</span>
        <span>{formatAmount(item.amount)} تومان</span>
      </div>)}
    </div>
    <div className="text-sm text-secondary-text">بدون سود و جریمه خودکار؛ پرداخت با ثبت پیگیری و تأیید مدیر. شرایط این خرید پس از ثبت ثابت می‌ماند. لغو قبل از ارسال، مبالغ تأییدشده را به کیف پول برمی‌گرداند.</div>
  </section>;
}
