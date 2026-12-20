import { redirect } from "next/navigation";
import AuthForms from "../club/AuthForms";
import { currentCustomer } from "@/lib/auth";
import { pointsEnabled } from "@/lib/settings";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "ورود / ثبت‌نام" };

const safe = (n?: string) => (n && n.startsWith("/") && !n.startsWith("//") ? n : "/account");

export default async function LoginPage({ searchParams }: { searchParams: { next?: string } }) {
  if (await currentCustomer()) redirect(safe(searchParams.next));
  return (
    <div className="container">
      <h1 className="page-title">ورود / ثبت‌نام</h1>
      <p className="muted" style={{ marginBottom: 16 }}>
        با ساختن حساب، سفارش‌هات رو پیگیری کن و آدرست برای خریدهای بعدی ذخیره می‌شه.
      </p>
      <AuthForms next={safe(searchParams.next)} points={pointsEnabled(await getSettings())} />
    </div>
  );
}
