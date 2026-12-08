"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAppUser } from "@/lib/app-user-context";
import { AppHeading } from "@/app/design-system/components/ui/text";
import { CustomInput } from "@/app/design-system/components/ui/input";
import { CustomButton } from "@/app/design-system/components/ui/button";
import Loading from "@/app/design-system/components/loading/loading";
import { formatAmount } from "@/lib/price-format";
import { WhalePayCollection, whalePayFetch, useRefreshWhalePay } from "../whale-pay-shared";

export type WhalePayAccountView = { enabled: boolean; blocked: boolean; overdueCount: number; creditLimit: number; availableCredit: number; outstanding: number; automaticCredit: number; manualCredit: number; manualMode: string; paymentInstructions: string };
type Installment = { id: string; sequence: number; amount: number; dueAt: string; paidAt: string | null; cancelledAt: string | null; contract: { orderId: string; status: string }; payments: { status: string; reviewNote: string | null }[] };
const EMPTY_INSTALLMENT: Installment = { id: "", sequence: 1, amount: 0, dueAt: "2026-01-01", paidAt: null, cancelledAt: null, contract: { orderId: "", status: "active" }, payments: [] };
function InstallmentRow({ item, loading }: { item: Installment; loading: boolean }) {
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const refresh = useRefreshWhalePay();
  const pending = item.payments[0]?.status === "pending";
  const closed = Boolean(item.paidAt || item.cancelledAt || item.contract.status === "cancelled");
  const overdue = !closed && item.sequence > 0 && new Date(item.dueAt).getTime() < Date.now();
  const submit = async () => {
    setBusy(true); setMessage("");
    try { await whalePayFetch("/api/whale-pay", { installmentId: item.id, reference }); setReference(""); await refresh(); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  };
  return <article className="flex flex-col gap-3 rounded-xl border border-primary-border p-3">
    <AppHeading level={3} className="truncate text-base font-bold">{item.sequence === 0 ? "پرداخت اولیه" : `قسط ${item.sequence}`} · {formatAmount(item.amount)} تومان</AppHeading>
    <div className="flex flex-col gap-2"><span className="truncate">سفارش {item.contract.orderId}</span><span>{new Date(item.dueAt).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" })}</span></div>
    <div>{item.paidAt ? "تسویه‌شده" : closed ? "لغوشده" : pending ? "در انتظار بررسی پرداخت" : overdue ? "سررسید گذشته" : "پرداخت‌نشده"}</div>
    {item.payments[0]?.status === "rejected" ? <div>علت رد پرداخت: {item.payments[0].reviewNote}</div> : null}
    <div className="flex flex-wrap items-end gap-2">
      <CustomInput label="شماره پیگیری پرداخت" value={reference} onChange={event => setReference(event.target.value)} disabled={loading || busy || closed || pending} />
      <CustomButton onClick={() => void submit()} disabled={loading || busy || closed || pending || reference.trim().length < 6}>{busy ? "در حال ثبت" : "ثبت برای تأیید مدیر"}</CustomButton>
    </div>
    {message ? <div role="alert">{message}</div> : null}
  </article>;
}
export function WhalePayAccountSummary({ account }: { account?: WhalePayAccountView }) {
  return <div className="flex flex-col gap-3">
    <div className="flex flex-wrap gap-4">
      <span>سقف اعتبار: {formatAmount(account?.creditLimit ?? 0)} تومان</span>
      <span>قابل استفاده: {formatAmount(account?.availableCredit ?? 0)} تومان</span>
      <span>بدهی: {formatAmount(account?.outstanding ?? 0)} تومان</span>
    </div>
    {account?.blocked ? <div>خرید اعتباری این حساب مسدود است.</div> : null}
    {account?.overdueCount ? <div>برای خرید جدید ابتدا اقساط سررسیدشده را تسویه کنید.</div> : null}
    {account && !account.enabled ? <div>خرید جدید با وال‌پی فعلاً غیرفعال است؛ پرداخت بدهی‌های قبلی امکان‌پذیر است.</div> : null}
    <div className="whitespace-pre-wrap">{account?.paymentInstructions}</div>
  </div>;
}
export function UserWhalePayPanel() {
  const { data: appUser } = useAppUser();
  const query = useQuery({ queryKey: ["whale-pay", "account", appUser?.user?.id], enabled: Boolean(appUser?.user), queryFn: () => whalePayFetch<{ account: WhalePayAccountView }>("/api/whale-pay"), retry: false });
  return <section className="flex flex-col gap-4">
    <AppHeading level={2} className="text-lg font-bold">وال‌پی؛ اعتبار و اقساط</AppHeading>
    {query.error ? <div role="alert">{query.error.message}</div> : <Loading loading="skeleton-structure" isLoading={query.isPending}><WhalePayAccountSummary account={query.data?.account} /></Loading>}
    <WhalePayCollection<Installment> scope="installments" placeholder={EMPTY_INSTALLMENT}>{(item, loading) => <InstallmentRow item={item} loading={loading} />}</WhalePayCollection>
  </section>;
}
