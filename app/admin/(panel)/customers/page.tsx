import { db, pattern, type Customer } from "@/lib/db";
import { tierOf } from "@/lib/club";
import { faDate } from "@/lib/format";
import { adjustPointsAction } from "../../actions";
import { pointsEnabled } from "@/lib/settings";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "مشتری‌ها" };

export default async function Customers({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q || "").slice(0, 40);
  const d = await db();
  const rows = await d
    .collection("customers")
    .aggregate<Customer & { orders_count: number }>([
      { $match: q ? { $or: [{ phone: pattern(q) }, { name: pattern(q) }] } : {} },
      { $sort: { total_spent: -1 } },
      { $limit: 300 },
      {
        $lookup: {
          from: "orders",
          localField: "id",
          foreignField: "customer_id",
          pipeline: [
            { $match: { status: { $in: ["paid", "processing", "shipped", "delivered"] } } },
            { $project: { _id: 1 } },
          ],
          as: "paid",
        },
      },
      { $set: { orders_count: { $size: "$paid" } } },
    ])
    .toArray();

  const points = pointsEnabled(await getSettings());
  const sum = (await d
    .collection("customers")
    .aggregate([{ $group: { _id: null, c: { $sum: 1 }, p: { $sum: "$points" } } }])
    .next()) || { c: 0, p: 0 };
  return (
    <>
      <h1>مشتری‌ها</h1>
      <div className="stats" style={{ marginBottom: 14 }}>
        <div className="stat">
          <span>اعضا</span>
          <b>{sum.c.toLocaleString("fa-IR")}</b>
        </div>
        {points && (
          <div className="stat">
            <span>امتیازهای خرج‌نشده</span>
            <b>{sum.p.toLocaleString("fa-IR")}</b>
          </div>
        )}
      </div>
      <form className="row" style={{ flexWrap: "nowrap", marginBottom: 12 }}>
        <input className="input" name="q" defaultValue={q} placeholder="نام یا موبایل" />
        <button className="btn light">جستجو</button>
      </form>
      <div className="card tbl-wrap" style={{ padding: 8 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>نام</th>
              <th>موبایل</th>
              {points && <th>سطح</th>}
              <th>خرید</th>
              {points && <th>امتیاز</th>}
              <th>عضویت</th>
              {points && <th>افزودن/کسر امتیاز</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => {
              const t = tierOf(c.total_spent);
              return (
                <tr key={c.id}>
                  <td>
                    {c.name}
                    {c.birthday && (
                      <div className="muted" style={{ fontSize: ".72rem" }}>
                        🎂 {c.birthday}
                      </div>
                    )}
                  </td>
                  <td dir="ltr" style={{ textAlign: "right" }}>
                    {c.phone}
                  </td>
                  {points && (
                    <td>
                      <span className="pill" style={{ background: t.color, color: "#fff" }}>
                        {t.name}
                      </span>
                    </td>
                  )}
                  <td>
                    {c.total_spent.toLocaleString("fa-IR")}
                    <div className="muted" style={{ fontSize: ".72rem" }}>
                      {c.orders_count.toLocaleString("fa-IR")} سفارش
                    </div>
                  </td>
                  {points && (
                    <td>
                      <b>{c.points.toLocaleString("fa-IR")}</b>
                    </td>
                  )}
                  <td className="muted" style={{ fontSize: ".78rem" }}>
                    {faDate(c.created_at)}
                  </td>
                  {points && (
                    <td>
                      <form action={adjustPointsAction} className="row" style={{ flexWrap: "nowrap", gap: 4 }}>
                        <input type="hidden" name="id" value={c.id} />
                        <input
                          className="input"
                          name="amount"
                          placeholder="+۵۰ یا -۲۰"
                          style={{ width: 90, padding: "6px 8px" }}
                          dir="ltr"
                        />
                        <input
                          className="input"
                          name="reason"
                          placeholder="دلیل"
                          style={{ width: 110, padding: "6px 8px" }}
                        />
                        <button className="btn light sm">✓</button>
                      </form>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="muted center" style={{ padding: 20 }}>
            هنوز عضوی نیست.
          </p>
        )}
      </div>
    </>
  );
}
