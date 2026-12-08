"use client";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import Loading, { DynamicLoadingCollection } from "@/app/design-system/components/loading/loading";
import { useStructurePagedCollection } from "@/hooks/use-admin-paged-collection";
import { CustomButton } from "@/app/design-system/components/ui/button";
import { AppHeading } from "@/app/design-system/components/ui/text";

export async function whalePayFetch<T>(url: string, body?: unknown): Promise<T> {
  const response = await fetch(url, { method: body === undefined ? "GET" : "POST", cache: "no-store", ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }) });
  const payload = await response.json();
  if (!response.ok || payload.ok === false) throw new Error(payload.showMessage || "عملیات وال‌پی انجام نشد.");
  return payload.data;
}
export function useRefreshWhalePay() {
  const client = useQueryClient();
  return async () => { await Promise.all([
    client.invalidateQueries({ queryKey: ["whale-pay"] }),
    client.invalidateQueries({ queryKey: ["collection-structure"] }),
    client.invalidateQueries({ queryKey: ["admin-list"] }),
    client.invalidateQueries({ queryKey: ["user-structure"] }),
  ]); };
}
export function WhalePayCollection<T extends { id: string | number }>({ admin = false, scope, placeholder, children, query = "" }: {
  admin?: boolean; scope: string; placeholder: T; children: (item: T, loading: boolean) => ReactNode; query?: string;
}) {
  const endpoint = admin ? "/api/admin/whale-pay" : "/api/whale-pay";
  const page = useStructurePagedCollection<T>({ endpoint, params: `scope=${scope}&q=${encodeURIComponent(query)}`, itemKey: "items", structureEndpoint: `${endpoint}?scope=structure&collection=${scope}` });
  if (page.error) return <div role="alert" className="flex flex-col gap-2">{page.error}<CustomButton onClick={() => void page.refresh()}>تلاش مجدد</CustomButton></div>;
  return <div className="flex flex-col gap-3">
    {page.total === 0 ? <div>موردی وجود ندارد.</div> : null}
    <DynamicLoadingCollection {...page.collectionProps} items={page.items} isLoading={page.loading} getKey={item => item.id} lazy className="flex flex-col gap-3"
      renderSkeleton={() => <Loading loading="skeleton-structure" isLoading>{children(placeholder, true)}</Loading>}
      renderItem={item => children(item, false)} />
  </div>;
}
export type WhalePayPlanRecord = {
  id: string; name: string; active: boolean; allProducts: boolean; productIds: number[];
  installmentCount: number; firstPaymentAtCheckout: boolean; intervalDays: number; dueDay: number | null; minimumAmount: number; maximumAmount: number;
};
export const EMPTY_PLAN: WhalePayPlanRecord = { id: "", name: "", active: true, allProducts: true, productIds: [], installmentCount: 4, firstPaymentAtCheckout: true, intervalDays: 30, dueDay: null, minimumAmount: 1, maximumAmount: 2_000_000_000 };
export function WhalePayPlanPicker({ value, onChange, admin = false }: { value?: string; onChange: (id: string | undefined) => void; admin?: boolean }) {
  return <section className="flex flex-col gap-3">
    <AppHeading level={3} className="text-base font-bold">روش پرداخت</AppHeading>
    <CustomButton variant={value ? "secondary" : "primary"} onClick={() => onChange(undefined)}>پرداخت معمولی</CustomButton>
    <WhalePayCollection<WhalePayPlanRecord> admin={admin} scope="plans" placeholder={EMPTY_PLAN}>{(plan, loading) =>
      <CustomButton disabled={loading || !plan.active} variant={value === plan.id ? "primary" : "secondary"} onClick={() => onChange(plan.id)}>
        <span className="truncate">{plan.name || "طرح وال‌پی"} · {plan.installmentCount} قسط</span>
      </CustomButton>
    }</WhalePayCollection>
  </section>;
}
