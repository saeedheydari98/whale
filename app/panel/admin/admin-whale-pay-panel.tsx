"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAppUser } from "@/lib/app-user-context";
import { CustomInput } from "@/app/design-system/components/ui/input";
import { CustomButton } from "@/app/design-system/components/ui/button";
import { CustomSwitch } from "@/app/design-system/components/ui/switch";
import { CustomTabs } from "@/app/design-system/components/ui/tabs";
import { AppHeading } from "@/app/design-system/components/ui/text";
import Loading from "@/app/design-system/components/loading/loading";
import { formatAmount } from "@/lib/price-format";
import { EMPTY_PLAN, WhalePayCollection, whalePayFetch, useRefreshWhalePay, type WhalePayPlanRecord } from "../whale-pay-shared";
import { WhalePayAccountSummary, type WhalePayAccountView } from "../user/user-whale-pay-panel";
import { AdminUsersPanel } from "./admin-users-panel";

type Rule = { id: string; name: string; active: boolean; baseCredit: number; purchaseCountStep: number; creditPerCountStep: number; purchaseAmountStep: number; creditPerAmountStep: number; maximumCredit: number };
const EMPTY_RULE: Rule = { id: "", name: "", active: true, baseCredit: 0, purchaseCountStep: 1, creditPerCountStep: 0, purchaseAmountStep: 1_000_000, creditPerAmountStep: 0, maximumCredit: 10_000_000 };
type Settings = { enabled: boolean; paymentInstructions: string };
type Payment = { id: string; reference: string; submittedBy: number; installment: { amount: number; sequence: number; contract: { orderId: string; userId: number } } };
type Contract = { id: string; userId: number; orderId: string; status: string; principal: number; outstanding: number };
type Ledger = { id: string; userId: number; actorId: number | null; type: string; amount: number; createdAt: string; details: unknown };
const URL = "/api/admin/whale-pay";
const STATUS_LABELS: Record<string, string> = { awaiting_payment: "در انتظار پرداخت اولیه", active: "اقساط در جریان", settled: "تسویه‌شده", cancelled: "لغوشده", reserve: "مصرف اعتبار خرید", repayment: "آزادسازی اعتبار پس از پرداخت", cancel: "آزادسازی اعتبار لغو", credit_limit: "تغییر سقف اعتبار" };
function ledgerNote(details: unknown) {
  if (!details || typeof details !== "object") return "";
  const value = details as Record<string, unknown>;
  return String(value.reason ?? value.note ?? "");
}
export function AdminWhalePayPanel() {
  const { data: appUser } = useAppUser();
  const [tab, setTab] = useState("settings");
  const [plan, setPlan] = useState<WhalePayPlanRecord>({ ...EMPTY_PLAN });
  const [rule, setRule] = useState<Rule>({ ...EMPTY_RULE });
  const [settingsDraft, setSettingsDraft] = useState<Settings | null>(null);
  const [credit, setCredit] = useState({ userId: 0, manualCredit: 0, manualMode: "add", blocked: false, reason: "" });
  const [account, setAccount] = useState<WhalePayAccountView>();
  const [note, setNote] = useState("");
  const [productQuery, setProductQuery] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = useRefreshWhalePay();
  const settings = useQuery({ queryKey: ["whale-pay", "settings", appUser?.user?.id], queryFn: () => whalePayFetch<{ settings: Settings }>(URL), retry: false });
  const currentSettings = settingsDraft ?? settings.data?.settings ?? { enabled: false, paymentInstructions: "" };
  const save = async (body: unknown, after?: () => void) => {
    setBusy(true); setMessage("");
    try { await whalePayFetch(URL, body); after?.(); await refresh(); setMessage("تغییرات ذخیره شد."); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  };
  const loadAccount = async () => {
    setBusy(true); setMessage("");
    try { const result = await whalePayFetch<{ account: WhalePayAccountView }>(`${URL}?scope=account&userId=${credit.userId}`); setAccount(result.account); setCredit(value => ({ ...value, manualCredit: result.account.manualCredit, manualMode: result.account.manualMode, blocked: result.account.blocked })); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(false); }
  };
  return <section className="flex flex-col gap-4">
    <AppHeading level={2} className="text-lg font-bold">مدیریت وال‌پی</AppHeading>
    <CustomTabs value={tab} onChange={setTab} ariaLabel="بخش‌های وال‌پی" items={[
      { id: "settings", label: "تنظیمات" }, { id: "plans", label: "طرح اقساط" }, { id: "rules", label: "قوانین اعتبار" },
      { id: "credit", label: "اعتبار شخصی" }, { id: "payments", label: "تأیید پرداخت" }, { id: "contracts", label: "قراردادها" }, { id: "ledger", label: "گردش اعتبار" },
    ]} />
    {message ? <div role="status">{message}</div> : null}
    {tab === "settings" ? <Loading loading="skeleton-structure" isLoading={settings.isPending}><div className="flex flex-col gap-3">
      {settings.error ? <div role="alert">{settings.error.message}</div> : null}
      <CustomSwitch label="فعال بودن خرید با وال‌پی" checked={currentSettings.enabled} onChange={enabled => setSettingsDraft({ ...currentSettings, enabled })} />
      <CustomInput label="راهنمای پرداخت آزمایشی و اطلاعات واریز" value={currentSettings.paymentInstructions} onChange={event => setSettingsDraft({ ...currentSettings, paymentInstructions: event.target.value })} />
      <div className="text-sm">همه مبالغ تومان هستند. ثبت پیگیری به‌تنهایی تسویه نیست؛ مدیر باید دریافت مبلغ را تأیید کند. پرداخت اولیه تأییدنشده مانع آماده‌سازی و ارسال است.</div>
      <CustomButton disabled={busy || settings.isPending || settings.isError} onClick={() => void save({ action: "settings", ...currentSettings })}>ذخیره تنظیمات</CustomButton>
    </div></Loading> : null}
    {tab === "plans" ? <div className="flex flex-col gap-4">
      <AppHeading level={3} className="text-base font-bold">{plan.id ? "ویرایش طرح" : "طرح جدید"}</AppHeading>
      <CustomInput label="نام طرح" value={plan.name} onChange={event => setPlan({ ...plan, name: event.target.value })} />
      <div className="flex flex-wrap gap-3">
        <CustomSwitch label="فعال" checked={plan.active} onChange={active => setPlan({ ...plan, active })} />
        <CustomSwitch label="همه محصولات مجاز" checked={plan.allProducts} onChange={allProducts => setPlan({ ...plan, allProducts })} />
        <CustomSwitch label="قسط اول هنگام خرید" checked={plan.firstPaymentAtCheckout} onChange={firstPaymentAtCheckout => setPlan({ ...plan, firstPaymentAtCheckout })} />
      </div>
      {!plan.allProducts ? <div className="flex flex-col gap-3">
        <CustomInput label="جست‌وجوی محصولات طرح" value={productQuery} onChange={event => setProductQuery(event.target.value)} />
        <div>{plan.productIds.length} محصول انتخاب‌شده</div>
        <WhalePayCollection<{ id: number; title: string; whalePayEligible: boolean }> admin scope="products" query={productQuery} placeholder={{ id: 0, title: "محصول", whalePayEligible: true }}>{(item, loading) =>
          <CustomSwitch disabled={loading} checked={plan.productIds.includes(item.id)} label={`${item.title}${item.whalePayEligible ? "" : " (وال‌پی محصول غیرفعال است)"}`} onChange={selected => setPlan({ ...plan, productIds: selected ? [...new Set([...plan.productIds, item.id])] : plan.productIds.filter(id => id !== item.id) })} />
        }</WhalePayCollection>
      </div> : null}
      <div className="flex flex-wrap gap-3">{([ ["installmentCount", "تعداد کل اقساط"], ["intervalDays", "فاصله اقساط (روز)"], ["minimumAmount", "حداقل مبلغ مشمول"], ["maximumAmount", "حداکثر مبلغ مشمول"] ] as const).map(([field, label]) =>
        <CustomInput key={field} label={label} type="number" min={1} value={plan[field]} fullWidth={false} onChange={event => setPlan({ ...plan, [field]: Number(event.target.value) })} />
      )}</div>
      <CustomInput label="روز ثابت ماه میلادی (اختیاری، ۱ تا ۳۱؛ جایگزین فاصله روزانه)" type="number" min={1} max={31} value={plan.dueDay ?? ""} onChange={event => setPlan({ ...plan, dueDay: event.target.value ? Number(event.target.value) : null })} />
      <div className="text-sm">غیرفعال‌کردن وال‌پی در فرم محصول بر همه طرح‌ها اولویت دارد. تغییر طرح فقط خریدهای بعدی را تغییر می‌دهد.</div>
      <div className="flex gap-2"><CustomButton disabled={busy} onClick={() => void save({ action: "plan", plan: { ...plan, id: plan.id || undefined } }, () => setPlan({ ...EMPTY_PLAN }))}>ذخیره طرح</CustomButton><CustomButton variant="secondary" onClick={() => setPlan({ ...EMPTY_PLAN })}>طرح جدید</CustomButton></div>
      <WhalePayCollection<WhalePayPlanRecord> admin scope="plans" placeholder={EMPTY_PLAN}>{(item, loading) => <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary-border py-3"><span>{item.name || "طرح اقساط"} · {item.installmentCount} قسط · {item.active ? "فعال" : "غیرفعال"}</span><CustomButton disabled={loading} onClick={() => setPlan(item)}>ویرایش</CustomButton></div>}</WhalePayCollection>
    </div> : null}
    {tab === "rules" ? <div className="flex flex-col gap-4">
      <CustomInput label="نام قانون" value={rule.name} onChange={event => setRule({ ...rule, name: event.target.value })} />
      <CustomSwitch label="فعال" checked={rule.active} onChange={active => setRule({ ...rule, active })} />
      <div className="flex flex-wrap gap-3">{([
        ["baseCredit", "اعتبار پایه برای همه"], ["purchaseCountStep", "به ازای چند خرید تسویه‌شده"], ["creditPerCountStep", "افزایش اعتبار تعداد خرید"],
        ["purchaseAmountStep", "به ازای چند تومان خرید تسویه‌شده"], ["creditPerAmountStep", "افزایش اعتبار مبلغ خرید"], ["maximumCredit", "سقف این قانون"],
      ] as const).map(([field, label]) => <CustomInput key={field} label={label} type="number" min={0} value={rule[field]} fullWidth={false} onChange={event => setRule({ ...rule, [field]: Number(event.target.value) })} />)}</div>
      <div className="text-sm">اعتبار قوانین فعال با هم جمع می‌شود. محاسبه خودکار هنگام مشاهده اعتبار و خرید انجام می‌شود و اجرای دوباره، اعتبار تکراری ایجاد نمی‌کند. خرید اقساطی پس از تسویه کامل در محاسبه می‌آید.</div>
      <div className="flex gap-2"><CustomButton disabled={busy} onClick={() => void save({ action: "rule", rule: { ...rule, id: rule.id || undefined } }, () => setRule({ ...EMPTY_RULE }))}>ذخیره قانون</CustomButton><CustomButton variant="secondary" onClick={() => setRule({ ...EMPTY_RULE })}>قانون جدید</CustomButton></div>
      <WhalePayCollection<Rule> admin scope="rules" placeholder={EMPTY_RULE}>{(item, loading) => <div className="flex flex-wrap justify-between gap-3 border-b border-primary-border py-3"><span>{item.name || "قانون اعتبار"} · سقف {formatAmount(item.maximumCredit)} · {item.active ? "فعال" : "غیرفعال"}</span><CustomButton disabled={loading} onClick={() => setRule(item)}>ویرایش</CustomButton></div>}</WhalePayCollection>
    </div> : null}
    {tab === "credit" ? <div className="flex flex-col gap-3">
      <AdminUsersPanel onSelectUser={user => { setCredit({ ...credit, userId: user.id }); setAccount(undefined); }} />
      <CustomInput label="شناسه کاربر" type="number" min={1} value={credit.userId || ""} onChange={event => { setCredit({ ...credit, userId: Number(event.target.value) }); setAccount(undefined); }} />
      <CustomButton disabled={busy || !credit.userId} onClick={() => void loadAccount()}>دریافت اعتبار کاربر</CustomButton>
      {account ? <WhalePayAccountSummary account={account} /> : null}
      <CustomInput label="سقف اعتبار شخصی (تومان)" type="number" min={0} value={credit.manualCredit} onChange={event => setCredit({ ...credit, manualCredit: Number(event.target.value) })} />
      <CustomTabs value={credit.manualMode} onChange={manualMode => setCredit({ ...credit, manualMode })} ariaLabel="نوع اعتبار دستی" items={[{ id: "add", label: "افزوده به قوانین" }, { id: "override", label: "جایگزین قوانین" }]} />
      <CustomSwitch checked={credit.blocked} label="مسدودکردن خرید جدید" onChange={blocked => setCredit({ ...credit, blocked })} />
      <CustomInput label="علت تغییر اعتبار" value={credit.reason} onChange={event => setCredit({ ...credit, reason: event.target.value })} />
      <CustomButton disabled={busy || !account} onClick={() => void save({ action: "credit", ...credit, requestKey: crypto.randomUUID() }, () => setAccount(undefined))}>ثبت اعتبار</CustomButton>
    </div> : null}
    {tab === "payments" || tab === "contracts" ? <CustomInput label="توضیح تأیید، رد یا لغو (الزامی)" value={note} onChange={event => setNote(event.target.value)} /> : null}
    {tab === "payments" ? <WhalePayCollection<Payment> admin scope="payments" placeholder={{ id: "", reference: "", submittedBy: 0, installment: { amount: 0, sequence: 1, contract: { userId: 0, orderId: "" } } }}>{(item, loading) => <div className="flex flex-col gap-3 border-b border-primary-border py-3">
      <span>کاربر {item.installment.contract.userId} · سفارش {item.installment.contract.orderId}</span><span>پیگیری {item.reference} · مبلغ {formatAmount(item.installment.amount)} تومان</span>
      <div className="flex gap-2"><CustomButton disabled={loading || busy || note.trim().length < 3} onClick={() => void save({ action: "review", paymentId: item.id, approve: true, note })}>تأیید دریافت مبلغ</CustomButton><CustomButton variant="secondary" disabled={loading || busy || note.trim().length < 3} onClick={() => void save({ action: "review", paymentId: item.id, approve: false, note })}>رد پرداخت</CustomButton></div>
    </div>}</WhalePayCollection> : null}
    {tab === "contracts" ? <WhalePayCollection<Contract> admin scope="contracts" placeholder={{ id: "", userId: 0, orderId: "", status: "active", principal: 0, outstanding: 0 }}>{(item, loading) => <div className="flex flex-col gap-3 border-b border-primary-border py-3">
      <span>کاربر {item.userId} · سفارش {item.orderId} · {STATUS_LABELS[item.status] ?? item.status}</span><span>اصل اعتبار: {formatAmount(item.principal)} · بدهی: {formatAmount(item.outstanding)}</span>
      <CustomButton disabled={loading || busy || item.status === "cancelled" || note.trim().length < 3} onClick={() => void save({ action: "cancel", contractId: item.id, reason: note })}>لغو قبل از ارسال و بازگشت وجه به کیف پول</CustomButton>
    </div>}</WhalePayCollection> : null}
    {tab === "ledger" ? <WhalePayCollection<Ledger> admin scope="ledger" placeholder={{ id: "", userId: 0, actorId: null, type: "reserve", amount: 0, createdAt: "2026-01-01", details: {} }}>{item => <div className="flex flex-col gap-2 border-b border-primary-border py-3"><span>کاربر {item.userId} · {STATUS_LABELS[item.type] ?? item.type} · {formatAmount(item.amount)} تومان</span><span>ثبت‌کننده: {item.actorId ?? "سیستم"} · {new Date(item.createdAt).toLocaleString("fa-IR")}</span><div className="text-sm">{ledgerNote(item.details)}</div></div>}</WhalePayCollection> : null}
  </section>;
}
