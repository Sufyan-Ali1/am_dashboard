"use client";
import { useQuery } from "@tanstack/react-query";
import { api, exactMoney } from "./common";
import { State } from "./ui";
import { OverviewInsights } from "./overview-insights";
import type { components } from "@retail/types";
export { exactMoney } from "./common";
function Amounts({ values }: { values: components["SalesAmount"][] }) {
  return (
    <>
      {values.length ? (
        values.map((v) => (
          <strong key={v.currency + v.exponent}>
            {exactMoney(v.minor, v.currency, v.exponent)}
          </strong>
        ))
      ) : (
        <strong>0</strong>
      )}
    </>
  );
}
export function Overview({
  owner,
}: {
  owner: boolean;
  money: (n: number) => string;
  navigate: (s: string) => void;
}) {
  const q = useQuery({ queryKey: ["overview"], queryFn: api.overview });
  return (
    <>
      <State query={q} />
      {q.data && (
        <>
          <div className="metrics">
            {owner && q.data.total_sales !== null && (
              <div>
                <p>Total sales</p>
                <Amounts values={q.data.total_sales ?? []} />
                <small>All time · completed online orders</small>
              </div>
            )}
            <div>
              <p>Total orders</p>
              <strong>{q.data.total_orders}</strong>
              <small>All time · online orders placed</small>
            </div>
            {owner && (
              <div>
                <p>Today's online sales</p>
                <Amounts values={q.data.today_sales ?? []} />
                <small>Completed today · {q.data.timezone}</small>
              </div>
            )}
            <div>
              <p>Today's online orders</p>
              <strong>{q.data.today_orders}</strong>
            </div>
            <div>
              <p>Awaiting confirmation</p>
              <strong>{q.data.pending_orders}</strong>
            </div>
            <div>
              <p>Completed online orders</p>
              <strong>{q.data.statuses.completed ?? 0}</strong>
            </div>
            {q.data.pending_bookings !== null && (
              <div>
                <p>Pending cake requests</p>
                <strong>{q.data.pending_bookings}</strong>
              </div>
            )}
          </div>
          <OverviewInsights
            owner={owner}
            statuses={q.data.statuses}
            fulfilment={q.data.fulfilment}
          />
        </>
      )}
    </>
  );
}
