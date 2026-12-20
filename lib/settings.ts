import "server-only";
import { db } from "./db";

export type Settings = Record<string, string>;

export function getSettings(): Settings {
  const rows = db().prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  const out: Settings = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function getSetting(key: string, fallback = ""): string {
  const r = db().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
  return r?.value ?? fallback;
}

export function setSettings(values: Settings) {
  const st = db().prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value");
  const tx = db().transaction((v: Settings) => {
    for (const [k, val] of Object.entries(v)) st.run(k, val);
  });
  tx(values);
}

export function num(s: Settings, key: string, fallback = 0): number {
  const n = Number(s[key]);
  return Number.isFinite(n) ? n : fallback;
}

/** امتیاز باشگاه مشتریان فعاله؟ (پیش‌فرض: خاموش — از «پنل ← تنظیمات ← باشگاه» روشن می‌شه) */
export function pointsEnabled(s: Settings = getSettings()): boolean {
  return s.club_points_enabled === "1";
}

export function siteUrl(): string {
  return (process.env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function methods(s = getSettings()) {
  const phone = (s.shop_phone || "").replace(/[۰-۹]/g,d=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[ ()-]/g,"");
  const list = [];
  if (/^\d{16}$/.test(s.card_number || "")) list.push({id:"card",title:"کارت به کارت",note:s.card_owner || "",value:s.card_number});
  if (/^\+?\d{8,15}$/.test(phone)) list.push({id:"phone",title:"هماهنگی تلفنی",note:"بعد از ثبت سفارش، کد سفارش را هنگام تماس اعلام کنید.",value:phone});
  return list;
}
