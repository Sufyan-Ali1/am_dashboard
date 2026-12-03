import Dashboard from "../../features/shell";
import { resolveRoute } from "../../features/routes";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ section: string[] }>;
}) {
  const { section } = await params;
  const route = resolveRoute("/" + section.join("/"));
  if (!route) notFound();
  return (
    <Dashboard
      initialScreen={route.screen}
      initialOrderId={route.orderId}
      initialBookingId={route.bookingId}
    />
  );
}
