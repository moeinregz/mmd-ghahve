import "server-only";
import { db } from "./db";

export type Settings = Record<string, string>;

export async function getSettings(): Promise<Settings> {
  return (await (await db()).collection("settings").findOne({ key: "store" }))!.values;
}
export async function getSetting(key: string, fallback = "") {
  return (await getSettings())[key] ?? fallback;
}
export async function setSettings(values: Settings) {
  const updates = Object.fromEntries(Object.entries(values).map(([k, v]) => ["values." + k, v]));
  await (await db()).collection("settings").updateOne({ key: "store" }, { $set: updates });
}
export function num(s: Settings, key: string, fallback = 0): number {
  const n = Number(s[key]);
  return Number.isFinite(n) ? n : fallback;
}

/** امتیاز باشگاه مشتریان فعاله؟ (پیش‌فرض: خاموش — از «پنل ← تنظیمات ← باشگاه» روشن می‌شه) */
export function pointsEnabled(s: Settings): boolean {
  return s.club_points_enabled === "1";
}

export function siteUrl(): string {
  return (
    process.env.SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? "https://" + process.env.VERCEL_PROJECT_PRODUCTION_URL
      : "http://localhost:3000")
  ).replace(/\/$/, "");
}

export function methods(s: Settings) {
  const phone = (s.shop_phone || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[ ()-]/g, "");
  const list = [];
  if (/^\d{16}$/.test(s.card_number || ""))
    list.push({ id: "card", title: "کارت به کارت", note: s.card_owner || "", value: s.card_number });
  if (/^\+?\d{8,15}$/.test(phone))
    list.push({
      id: "phone",
      title: "هماهنگی تلفنی",
      note: "بعد از ثبت سفارش، کد سفارش را هنگام تماس اعلام کنید.",
      value: phone,
    });
  return list;
}
