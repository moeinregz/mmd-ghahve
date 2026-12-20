import Link from "next/link";
import { redirect } from "next/navigation";
import { currentAdminId } from "@/lib/auth";
import { adminLogoutAction } from "../actions";
import AdminNav from "./AdminNav";

export const metadata = { title: { default: "پنل مدیریت", template: "%s | پنل ممد قهوه" }, robots: { index: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await currentAdminId())) redirect("/admin/login");
  return (
    <div className="admin">
      <aside>
        <Link href="/admin" className="logo">
          <img src="/mamad.webp" width="44" height="44" alt="" style={{ borderRadius: "50%" }} />
          پنل ممد قهوه
        </Link>
        <AdminNav />
        <form action={adminLogoutAction} style={{ marginTop: 18 }} className="hide-sm">
          <button className="btn light sm block">خروج</button>
        </form>
      </aside>
      <main>{children}</main>
    </div>
  );
}
