import "server-only";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { cookies } from "next/headers";
import { db, type Customer } from "./db";
import { DATA_DIR } from "./paths";

/**
 * ورود با کوکی امضاشده (HMAC) — بدون نیاز به خوندن ردیف تازه‌نوشته‌شده از دیتابیس.
 * اگه برنامه روی چند پردازش اجرا بشه (مثل لیارا)، هر پردازشی که درخواست رو بگیره می‌تونه کوکی رو تأیید کنه
 * و کاربر وسط کار از حساب بیرون انداخته نمی‌شه.
 * توکن به رمز کاربر گره خورده: با عوض کردن رمز، همه‌ی ورودهای قبلی باطل می‌شن.
 */

const CUSTOMER_COOKIE = "mg_session";
const ADMIN_COOKIE = "mg_admin";
const DAY = 24 * 60 * 60 * 1000;
type Kind = "customer" | "admin";

let secretCache: Buffer | null = null;

/** کلید امضا: از SESSION_SECRET، وگرنه یک بار ساخته و روی دیسک (پوشه‌ی data) ذخیره می‌شه */
function secret(): Buffer {
  if (secretCache) return secretCache;
  const env = process.env.SESSION_SECRET;
  if (env && env.length >= 16) return (secretCache = Buffer.from(env));
  const file = path.join(DATA_DIR, ".session-secret");
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, crypto.randomBytes(32).toString("hex"), { flag: "wx" }); // فقط اگه وجود نداشت
  } catch {}
  const value = fs.readFileSync(file, "utf8").trim();
  if (value.length < 32) throw new Error("session secret file is invalid: " + file);
  return (secretCache = Buffer.from(value));
}

const b64u = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const sign = (payload: string) => crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
/** اثر انگشت رمز: با تغییر رمز، توکن‌های قبلی نامعتبر می‌شن */
const pwTag = (hash: string) => crypto.createHash("sha256").update(hash || "").digest("base64url").slice(0, 16);

function cookieName(kind: Kind) {
  return kind === "admin" ? ADMIN_COOKIE : CUSTOMER_COOKIE;
}

function passwordHashOf(kind: Kind, id: number): string | null {
  const row = db()
    .prepare(kind === "admin" ? "SELECT password_hash FROM admins WHERE id = ?" : "SELECT password_hash FROM customers WHERE id = ?")
    .get(id) as { password_hash: string } | undefined;
  return row?.password_hash ?? null;
}

function createSession(kind: Kind, userId: number, days: number) {
  const expires = Date.now() + days * DAY;
  const payload = b64u(JSON.stringify({ k: kind, u: userId, e: expires, v: pwTag(passwordHashOf(kind, userId) || "") }));
  cookies().set(cookieName(kind), `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && (process.env.SITE_URL || "").startsWith("https"),
    path: "/",
    expires: new Date(expires),
  });
}

/** توکن رو تأیید می‌کنه و شناسه‌ی کاربر رو برمی‌گردونه */
function readSession(kind: Kind): number | null {
  const raw = cookies().get(cookieName(kind))?.value;
  if (!raw || !raw.includes(".")) return null;
  const [payload, sig] = raw.split(".");
  const expected = sign(payload);
  const a = Buffer.from(sig || ""),
    b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let data: { k?: string; u?: number; e?: number; v?: string };
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (data.k !== kind || typeof data.u !== "number" || !data.e || data.e < Date.now()) return null;
  const hash = passwordHashOf(kind, data.u);
  if (hash === null || pwTag(hash) !== data.v) return null; // کاربر حذف شده یا رمز عوض شده
  return data.u;
}

function destroySession(kind: Kind) {
  cookies().delete(cookieName(kind));
}

export const loginCustomer = (id: number) => createSession("customer", id, 60);
export const logoutCustomer = () => destroySession("customer");
export const loginAdmin = (id: number) => createSession("admin", id, 7);
export const logoutAdmin = () => destroySession("admin");

export function currentCustomer(): Customer | null {
  const id = readSession("customer");
  if (!id) return null;
  return (db().prepare("SELECT * FROM customers WHERE id = ?").get(id) as Customer) || null;
}

export function currentAdminId(): number | null {
  return readSession("admin");
}
