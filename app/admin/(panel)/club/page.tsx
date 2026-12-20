import { db } from "@/lib/db";
import { faDateTime } from "@/lib/format";
import { deleteClubMemberAction } from "../../actions";
import { ConfirmButton } from "../../ui";

export const metadata = { title: "باشگاه مشتریان" };

type Member = { id: number; phone: string; name: string; source: string; created_at: string };

export default function ClubMembers({ searchParams }: { searchParams: { q?: string } }) {
  const q = (searchParams.q || "").slice(0, 40);
  const rows = db()
    .prepare(`SELECT * FROM club_members ${q ? "WHERE phone LIKE ? OR name LIKE ?" : ""} ORDER BY id DESC LIMIT 1000`)
    .all(...(q ? [`%${q}%`, `%${q}%`] : [])) as Member[];
  const stats = db()
    .prepare("SELECT COUNT(*) AS total, SUM(created_at >= datetime('now','-7 days')) AS week FROM club_members")
    .get() as { total: number; week: number | null };
  return (
    <>
      <div className="row between">
        <h1>باشگاه مشتریان</h1>
        <a href="/admin/club-export" className="btn">⬇️ دانلود شماره‌ها (اکسل)</a>
      </div>
      <p className="muted" style={{ marginBottom: 14 }}>شماره‌هایی که از صفحه‌ی اول یا صفحه‌ی باشگاه برای خبر تخفیف‌ها ثبت شدن. فایل دانلودی با اکسل باز می‌شه و برای پنل پیامک قابل استفاده‌ست.</p>
      <div className="stats" style={{ marginBottom: 14 }}>
        <div className="stat"><span>کل اعضا</span><b>{stats.total.toLocaleString("fa-IR")}</b></div>
        <div className="stat"><span>۷ روز اخیر</span><b>{(stats.week || 0).toLocaleString("fa-IR")}</b></div>
      </div>
      <form className="row" style={{ flexWrap: "nowrap", marginBottom: 12 }}>
        <input className="input" name="q" defaultValue={q} placeholder="جستجوی شماره یا اسم" />
        <button className="btn light">جستجو</button>
      </form>
      <div className="card tbl-wrap" style={{ padding: 8 }}>
        <table className="tbl">
          <thead>
            <tr><th>شماره موبایل</th><th>اسم</th><th>از کجا</th><th>تاریخ عضویت</th><th></th></tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <td dir="ltr" style={{ textAlign: "right", fontWeight: 700 }}>{m.phone}</td>
                <td>{m.name || "—"}</td>
                <td className="muted">{m.source === "club" ? "صفحه‌ی باشگاه" : "صفحه‌ی اول"}</td>
                <td className="muted" style={{ fontSize: ".8rem" }}>{faDateTime(m.created_at)}</td>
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
        {!rows.length && <p className="muted center" style={{ padding: 20 }}>هنوز کسی عضو نشده.</p>}
      </div>
    </>
  );
}
