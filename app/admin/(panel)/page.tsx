import { redirect } from "next/navigation";

/** صفحه‌ی اول پنل = سفارش‌ها */
export default function AdminHome() {
  redirect("/admin/orders");
}
