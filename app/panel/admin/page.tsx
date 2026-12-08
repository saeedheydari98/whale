"use client";
import { AdminWhalePayPanel } from "./admin-whale-pay-panel";
import { NotificationsPanel } from "@/app/panel/notifications-panel";

import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  IoAlbumsOutline,
  IoNotificationsOutline,
  IoColorPaletteOutline,
  IoCubeOutline,
  IoImageOutline,
  IoLayersOutline,
  IoPricetagsOutline,
  IoRibbonOutline,
  IoShieldCheckmarkOutline,
  IoReceiptOutline,
  IoPeopleOutline,
  IoTicketOutline,
} from "react-icons/io5";
import Loading, { useStructureRouteLoading } from "@/app/design-system/components/loading/loading";
import { CustomTabs, type CustomTabItem } from "@/app/design-system/components/ui/tabs";
import { AdminAccessPanel } from "@/app/panel/admin/admin-access-panel";
import { AdminThemePanel } from "@/app/panel/admin/admin-theme-panel";
import { AdminProductsPanel, type AdminCatalogSection } from "@/app/panel/admin/admin-products-panel";
import { AdminSecurityPanel } from "@/app/panel/admin/admin-security-panel";
import { AdminUsersPanel } from "@/app/panel/admin/admin-users-panel";
import { AdminDiscountsPanel } from "@/app/panel/admin/admin-discounts-panel";
import { AdminOrdersPanel } from "@/app/panel/admin/admin-orders-panel";
import { AppHeading } from "@/app/design-system/components/ui/text";
import { useTransientAppMessage } from "@/app/design-system/components/feedback/notification-provider";
import { getAdminPanelStructure } from "@/lib/admin-structure";
import { useAppUser } from "@/lib/app-user-context";
import { subscribeAdminAccess } from "@/lib/admin-access";
import { hasAdminRole, subscribeAuthUser } from "@/lib/auth-client";
import { SUPERADMIN_PHONE } from "@/lib/auth-constants";

import { hasAdminPermission } from "@/lib/admin-permissions";

type AdminPanelUser = {
  adminPermissions?: unknown;
  username?: string | null;
  role?: string | null;
};

type AdminPanelTab = "whalePay" | "theme" | "security" | "orders" | "users" | "discounts" | "notifications" | AdminCatalogSection;

export default function AdminPanelPage() {
  const { data: appUserData, refresh: refreshAppUser } = useAppUser();
  const appUser = appUserData?.user ?? null;
  const [hasAdminAccess, setHasAdminAccess] = useState<boolean | null>(() =>
    appUserData ? hasAdminRole(appUserData.user) : null
  );
  const [authUser, setAuthUser] = useState<AdminPanelUser | null>(() => appUser);
  const [selectedTab, setActiveTab] = useState<AdminPanelTab>("theme");
  const structureQuery = useQuery({
    queryKey: ["admin-structure", appUser?.id, authUser?.role, authUser?.adminPermissions],
    queryFn: () => getAdminPanelStructure({ force: true }),
    enabled: hasAdminAccess === true,
    staleTime: 30_000, refetchOnWindowFocus: false, retry: false,
  });
  const structure = structureQuery.data;
  const structureReady = !structureQuery.isPending;
  useTransientAppMessage(structureQuery.error?.message ?? "");

  useStructureRouteLoading(hasAdminAccess === null || (hasAdminAccess === true && !structureReady));

  useEffect(() => {
    if (!appUserData) return;
    setAuthUser(appUserData.user);
    setHasAdminAccess(hasAdminRole(appUserData.user));
  }, [appUserData]);

  useEffect(() => {
    let cancelled = false;

    const syncAccessFromApi = async () => {
      const refreshed = await refreshAppUser({ force: true });
      const user = refreshed.user;
      if (cancelled) return;
      const access = hasAdminRole(user);
      setAuthUser(user);
      setHasAdminAccess(access);
    };

    const unsubscribeAdminAccess = subscribeAdminAccess(() => {
      void syncAccessFromApi().catch((error) => {
        if (cancelled) return;
        console.error("Admin access profile refresh error:", error);
        setAuthUser(null);
        setHasAdminAccess(false);
      });
    });
    const unsubscribeAuthUser = subscribeAuthUser(() => {
      void syncAccessFromApi()
      .catch((error) => {
        if (cancelled) return;
        console.error("Admin access profile refresh error:", error);
        setAuthUser(null);
        setHasAdminAccess(false);
      });
    });

    const refreshPermissions = () => { void syncAccessFromApi().catch(() => { setAuthUser(null); setHasAdminAccess(false); }); };
    window.addEventListener("focus", refreshPermissions);
    refreshPermissions();
    return () => {
      cancelled = true;
      window.removeEventListener("focus", refreshPermissions);
      unsubscribeAdminAccess();
      unsubscribeAuthUser();
    };
  }, [refreshAppUser]);

  const isSuperadmin = authUser?.role === "superadmin" && authUser?.username === SUPERADMIN_PHONE;
  const allTabs: Array<CustomTabItem<AdminPanelTab>> = [
    { id: "whalePay", label: "وال‌پی", icon: <IoReceiptOutline /> },
    { id: "theme", label: "ظاهر", icon: <IoColorPaletteOutline /> },
    ...(isSuperadmin ? [{ id: "security" as const, label: "دسترسی‌ها", icon: <IoShieldCheckmarkOutline /> }] : []),
    { id: "products", label: "محصولات", icon: <IoCubeOutline /> },
    { id: "orders", label: "سفارش ها", icon: <IoReceiptOutline /> },
    { id: "users", label: "کاربران", icon: <IoPeopleOutline /> },
    { id: "notifications", label: "اعلان‌ها", icon: <IoNotificationsOutline /> },
    { id: "discounts", label: "تخفیف‌ها", icon: <IoTicketOutline /> },
    { id: "banners", label: "بنرها", icon: <IoImageOutline /> },
    { id: "showcases", label: "ویترین‌ها", icon: <IoAlbumsOutline /> },
    { id: "categories", label: "دسته‌بندی‌ها", icon: <IoPricetagsOutline /> },
    { id: "brands", label: "برندها", icon: <IoRibbonOutline /> },
    { id: "storefront", label: "چیدمان", icon: <IoLayersOutline /> },
  ];

  const tabs = allTabs.filter(tab => tab.id === "security" ? isSuperadmin : hasAdminPermission(authUser, tab.id));
  const activeTab = tabs.find(tab => tab.id === selectedTab)?.id ?? tabs[0]?.id;
  return (
    <main className="min-h-full bg-primary-base p-3 text-primary-text sm:p-4">
      {hasAdminAccess === null ? (
        <Loading loading="skeleton-structure" isLoading>
          <div className="flex w-full flex-col gap-3">
            <section className="flex flex-col gap-4">
              <AppHeading level={1} className="text-primary text-2xl font-bold">پنل مدیریت</AppHeading>
              <CustomTabs compactMobile items={tabs} value={activeTab} onChange={setActiveTab} ariaLabel="بخش‌های پنل مدیریت" />
            </section>
          </div>
        </Loading>
      ) : hasAdminAccess ? (
        <div className="flex w-full flex-col gap-3">
          <section className="flex flex-col gap-4">
            <AppHeading level={1} className="text-primary text-2xl font-bold">پنل مدیریت</AppHeading>
            <CustomTabs compactMobile items={tabs} value={activeTab} onChange={setActiveTab} ariaLabel="بخش‌های پنل مدیریت" />
          </section>

          {tabs.length === 0 ? <div className="text-sm text-secondary-text">هنوز دسترسی بخشی برای شما تعیین نشده است.</div> : null}
          {activeTab === "theme" ? <AdminThemePanel /> : null}
          {activeTab === "security" && isSuperadmin ? <AdminSecurityPanel counts={structure?.accessRequests} usersCount={structure?.users} /> : null}
          {activeTab === "whalePay" ? <AdminWhalePayPanel /> : null}
          {activeTab === "orders" ? (
            <AdminOrdersPanel
              totalCount={structure?.orders}
              inPersonCount={structure?.inPersonOrders}
              productsCount={structure?.products}
              usersCount={structure?.users}
            />
          ) : null}
          {activeTab === "users" ? <AdminUsersPanel totalCount={structure?.users} /> : null}
          {activeTab === "notifications" ? <NotificationsPanel admin usersCount={structure?.users} /> : null}
          {activeTab === "discounts" ? <AdminDiscountsPanel totalUsersCount={structure?.users} rulesCount={structure?.discountRules} /> : null}
          {activeTab && activeTab !== "whalePay" && activeTab !== "theme" && activeTab !== "security" && activeTab !== "orders" && activeTab !== "users" && activeTab !== "discounts" && activeTab !== "notifications" ? (
            <AdminProductsPanel key={activeTab} section={activeTab} storefrontCounts={structure?.storefront} />
          ) : null}
        </div>
      ) : (
        <div className="flex min-h-[50vh] items-center justify-center">
          <AdminAccessPanel onUnlock={() => setHasAdminAccess(true)} />
        </div>
      )}
    </main>
  );
}
