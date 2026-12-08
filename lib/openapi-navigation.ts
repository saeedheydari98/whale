export const apiSections = ["storefront", "account", "checkout", "admin", "system"] as const;
type Section = typeof apiSections[number];

export function operationCategory(path: string, method: string): { section: Section; tag: string } {
  if (path === "/api/whale-pay") return { section: "account", tag: "Whale Pay & installments" };
  if (path === "/api/admin/whale-pay") return { section: "admin", tag: "Whale Pay & credit rules" };
  if (path.startsWith("/api/auth/")) return { section: "account", tag: "Authentication" };
  if (path.startsWith("/api/cron/")) return { section: "system", tag: "Scheduled jobs" };
  if (path === "/api/openapi" || path === "/swagger") return { section: "system", tag: "Documentation" };
  if (/\/comments(?:\/|$)/.test(path)) return { section: "storefront", tag: "Product reviews" };
  if (path.startsWith("/api/cart")) return { section: "checkout", tag: path.includes("checkout") || path.includes("quote") ? "Checkout & pricing" : "Cart & items" };
  if (path.startsWith("/api/user/") || path === "/api/profile" || path === "/api/app/user") {
    const tag = path.includes("push") ? "Browser push" : path.includes("notifications") ? "Notifications" : path.includes("wallet") ? "Wallet & discounts" : path.includes("orders") ? "Order history" : path.includes("structure") ? "Account structure" : "Profile & preferences";
    return { section: "account", tag };
  }
  const isAdmin = path.startsWith("/api/admin/") || path === "/api/theme/admin" ||
    (method !== "get" && /^\/api\/(products|comments|showcases|banners|theme)(\/|$)/.test(path));
  if (isAdmin) {
    const tag = path.includes("security") ? "Access & security" : path.includes("notifications") ? "Notification rules" : path.includes("in-person") ? "In-person sales" : path.includes("orders") ? "Orders" : path.includes("discount") ? "Discounts & rules" : path.includes("commerce") ? "Commerce settings" : path.includes("users") ? "Customers" : path.includes("theme") ? "Theme" : path.includes("showcases") ? "Showcases" : path.includes("banners") ? "Banners" : path.includes("comments") ? "Review moderation" : path.includes("products") ? "Products" : "Dashboard & catalog structure";
    return { section: "admin", tag };
  }
  const tag = path.includes("comments") ? "Product reviews" : path.includes("search") || path.includes("suggestions") || path.includes("recommendations") ? "Search & recommendations" : path.includes("showcase") ? "Showcases" : path.includes("brand") ? "Brands" : path.includes("categor") ? "Categories" : path.includes("products") ? "Products" : path.includes("banners") ? "Banners" : path.includes("theme") ? "Theme" : "Bootstrap & structure";
  return { section: "storefront", tag };
}
