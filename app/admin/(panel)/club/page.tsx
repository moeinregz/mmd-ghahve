import { db, pattern } from "@/lib/db";
import { faDateTime } from "@/lib/format";
import { deleteClubMemberAction } from "../../actions";
import { ConfirmButton } from "../../ui";

export const metadata = { title: "باشگاه مشتریان" };

type Member = { id: number; phone: string; name: string; source: string; created_at: string };

export default async function ClubMembers({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q || "").slice(0, 40);
  const col = (await db()).collection<Member>("club_members");
  const rows = await col
    .find(q ? { $or: [{ phone: pattern(q) }, { name: pattern(q) }] } : {})
    .sort({ id: -1 })
    .limit(1000)
    .toArray();
  const stats = {
    total: await col.countDocuments(),
    week: await col.countDocuments({
      created_at: { $gte: new Date(Date.now() - 604800000).toISOString().replace("T", " ").slice(0, 19) },
    }),
  };

  return (
    <>
      <div className="row between">
        <h1>باشگاه مشتریان</h1>
        <a href="/admin/club-export" className="btn">
          ⬇️ دانلود شماره‌ها (اکسل)
        </a>
      </div>
      <p className="muted" style={{ marginBottom: 14 }}>
        شماره‌هایی که از صفحه‌ی اول یا صفحه‌ی باشگاه برای خبر تخفیف‌ها ثبت شدن. فایل دانلودی با اکسل باز می‌شه و برای پنل
        پیامک قابل استفاده‌ست.
      </p>
      <div className="stats" style={{ marginBottom: 14 }}>
        <div className="stat">
          <span>کل اعضا</span>
          <b>{stats.total.toLocaleString("fa-IR")}</b>
        </div>
        <div className="stat">
          <span>۷ روز اخیر</span>
          <b>{(stats.week || 0).toLocaleString("fa-IR")}</b>
        </div>
      </div>
      <form className="row" style={{ flexWrap: "nowrap", marginBottom: 12 }}>
        <input className="input" name="q" defaultValue={q} placeholder="جستجوی شماره یا اسم" />
        <button className="btn light">جستجو</button>
      </form>
      <div className="card tbl-wrap" style={{ padding: 8 }}>
        <table className="tbl">
          <thead>
            <tr>
              <th>شماره موبایل</th>
              <th>اسم</th>
              <th>از کجا</th>
              <th>تاریخ عضویت</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td dir="ltr" style={{ textAlign: "right", fontWeight: 700 }}>
                  {m.phone}
                </td>
                <td>{m.name || "—"}</td>
                <td className="muted">{m.source === "club" ? "صفحه‌ی باشگاه" : "صفحه‌ی اول"}</td>
                <td className="muted" style={{ fontSize: ".8rem" }}>
                  {faDateTime(m.created_at)}
                </td>
                <td>
                  <form action={deleteClubMemberAction}>
                    <input type="hidden" name="id" value={m.id} />
                    <ConfirmButton message="این شماره از باشگاه حذف بشه؟">حذف</ConfirmButton>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && (
          <p className="muted center" style={{ padding: 20 }}>
            هنوز کسی عضو نشده.
          </p>
        )}
      </div>
    </>
  );
}
