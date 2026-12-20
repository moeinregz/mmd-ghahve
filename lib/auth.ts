import "server-only";
import crypto from "crypto";

import { cookies } from "next/headers";
import { db, type Customer } from "./db";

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

function secret() {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 32) throw Error("Invalid SESSION_SECRET");
  return Buffer.from(key);
}

const b64u = (s: string | Buffer) => Buffer.from(s).toString("base64url");
const sign = (payload: string) => crypto.createHmac("sha256", secret()).update(payload).digest("base64url");
/** اثر انگشت رمز: با تغییر رمز، توکن‌های قبلی نامعتبر می‌شن */
const pwTag = (hash: string) =>
  crypto
    .createHash("sha256")
    .update(hash || "")
    .digest("base64url")
    .slice(0, 16);

function cookieName(kind: Kind) {
  return kind === "admin" ? ADMIN_COOKIE : CUSTOMER_COOKIE;
}

async function passwordHashOf(kind: Kind, id: number) {
  const row = await (await db()).collection(kind === "admin" ? "admins" : "customers").findOne({ id });

  return row?.password_hash ?? null;
}

async function createSession(kind: Kind, userId: number, days: number) {
  const expires = Date.now() + days * DAY;
  const payload = b64u(
    JSON.stringify({ k: kind, u: userId, e: expires, v: pwTag((await passwordHashOf(kind, userId)) || "") }),
  );
  cookies().set(cookieName(kind), `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && (process.env.SITE_URL || "").startsWith("https"),
    path: "/",
    expires: new Date(expires),
  });
}

/** توکن رو تأیید می‌کنه و شناسه‌ی کاربر رو برمی‌گردونه */
async function readSession(kind: Kind) {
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
  const hash = await passwordHashOf(kind, data.u);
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

export async function currentCustomer() {
  const id = await readSession("customer");
  if (!id) return null;
  return (await db()).collection<Customer>("customers").findOne({ id }, { projection: { _id: 0 } });
}

export async function currentAdminId() {
  return await readSession("admin");
}
