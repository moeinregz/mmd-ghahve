import { redirect } from "next/navigation";

/** صفحه‌ی اول پنل = سفارش‌ها */
export default async function AdminHome() {
  redirect("/admin/orders");
}
