import { reportIds } from "./report-definitions";
export const routes: Record<string, string> = {
  Overview: "/",
  Orders: "/orders",
  Products: "/products",
  Categories: "/categories",
  "Custom Cake Bookings": "/cake-bookings",
  "Cake Pricing": "/cake-bookings/pricing",
  Customers: "/customers",
  "Delivery and Pickup": "/delivery-pickup",
  Reports: "/reports",
  "Business Settings": "/settings/business",
  "Feature Settings": "/settings/features",
};
export const routeFor = (name: string) => routes[name] ?? "/";
export const orderPath = (id: string) => `/orders/${encodeURIComponent(id)}`;
export const bookingPath = (id: string) =>
  `/cake-bookings/${encodeURIComponent(id)}`;
export function resolveRoute(
  path: string,
): { screen: string; orderId?: string; bookingId?: string } | undefined {
  const report = /^\/reports\/([a-z-]+)$/.exec(path);
  if (report && reportIds.includes(report[1] as (typeof reportIds)[number]))
    return { screen: "Reports" };
  if (path === routes["Cake Pricing"]) return { screen: "Cake Pricing" };
  const booking = /^\/cake-bookings\/([A-Za-z0-9_-]+)$/.exec(path);
  if (booking) return { screen: "Custom Cake Bookings", bookingId: booking[1] };
  const order = /^\/orders\/([A-Za-z0-9_-]+)$/.exec(path);
  if (order) return { screen: "Orders", orderId: order[1] };
  const screen = Object.entries(routes).find(
    ([, route]) => route === path,
  )?.[0];
  return screen ? { screen } : undefined;
}
