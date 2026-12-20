"use server";
import { redirect } from "next/navigation";
import { atomic, nextId, now, logPoints } from "@/lib/db";
import { db, type Customer } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/hash";
import { loginCustomer, logoutCustomer, currentCustomer } from "@/lib/auth";
import { normalizePhone } from "@/lib/format";
import { getSetting, pointsEnabled } from "@/lib/settings";
import { getSettings } from "@/lib/settings";

export type FormState = { error?: string; ok?: string };

function safeNext(n: FormDataEntryValue | null) {
  const s = String(n || "");
  return s.startsWith("/") && !s.startsWith("//") ? s : "/account";
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const name = String(fd.get("name") || "")
    .trim()
    .slice(0, 80);
  const phone = normalizePhone(String(fd.get("phone") || ""));
  const pw = String(fd.get("password") || "");
  const birthday = String(fd.get("birthday") || "").slice(0, 10);
  if (name.length < 3) return { error: "اسمت رو کامل بنویس." };
  if (!phone) return { error: "شماره موبایل درست نیست." };
  if (pw.length < 6) return { error: "رمز حداقل ۶ کاراکتر باشه." };
  const d = await db();

  const welcome = pointsEnabled(await getSettings())
    ? Math.max(0, Number(await getSetting("club_welcome_points", "0")) || 0)
    : 0;
  let id: number;
  try {
    id = await atomic(async (session) => {
      const id = await nextId("customers", session);
      await d
        .collection("customers")
        .insertOne(
          {
            id,
            name,
            phone,
            password_hash: hashPassword(pw),
            points: welcome,
            birthday,
            created_at: now(),
            total_spent: 0,
            address: "",
            city: "",
            postal_code: "",
          },
          { session },
        );
      if (welcome) await logPoints(id, welcome, "هدیه عضویت", session);
      return id;
    });
  } catch (e) {
    if ((e as { code?: number }).code === 11000) return { error: "شماره قبلاً ثبت شده است." };
    throw e;
  }

  await loginCustomer(id);
  redirect(safeNext(fd.get("next")));
}

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const phone = normalizePhone(String(fd.get("phone") || ""));
  const pw = String(fd.get("password") || "");
  const c = phone ? await (await db()).collection<Customer>("customers").findOne({ phone }) : null;
  if (!c || !verifyPassword(pw, c.password_hash)) return { error: "شماره یا رمز اشتباهه." };
  await loginCustomer(c.id);
  redirect(safeNext(fd.get("next")));
}

export async function logoutAction() {
  logoutCustomer();
  redirect("/club");
}

export async function profileAction(_: FormState, fd: FormData): Promise<FormState> {
  const me = await currentCustomer();
  if (!me) return { error: "اول وارد شو." };
  const name = String(fd.get("name") || "")
    .trim()
    .slice(0, 80);
  if (name.length < 3) return { error: "اسم رو کامل بنویس." };
  const field = (key: string, n: number) => String(fd.get(key) || "").slice(0, n);
  await (
    await db()
  )
    .collection("customers")
    .updateOne(
      { id: me.id },
      {
        $set: {
          name,
          city: field("city", 60),
          address: field("address", 400),
          postal_code: field("postal_code", 12),
          birthday: field("birthday", 10),
        },
      },
    );

  const npw = String(fd.get("new_password") || "");
  if (npw) {
    if (npw.length < 6) return { error: "رمز جدید حداقل ۶ کاراکتر باشه." };
    await (await db()).collection("customers").updateOne({ id: me.id }, { $set: { password_hash: hashPassword(npw) } });
    await loginCustomer(me.id);
  }
  return { ok: "ذخیره شد ✓" };
}

/** عضویت در باشگاه مشتریان با شماره موبایل (برای اطلاع‌رسانی تخفیف‌ها) */
export async function joinClubAction(_: FormState, fd: FormData): Promise<FormState> {
  if (String(fd.get("website") || "")) return { ok: "ثبت شد ✓" }; // فیلد پنهان ضدربات
  const phone = normalizePhone(String(fd.get("phone") || ""));
  const name = String(fd.get("name") || "")
    .trim()
    .slice(0, 60);
  if (!phone) return { error: "شماره موبایل درست نیست (مثلاً ۰۹۱۲۱۲۳۴۵۶۷)." };
  const result = await (
    await db()
  )
    .collection("club_members")
    .updateOne(
      { phone },
      {
        $setOnInsert: {
          phone,
          name,
          id: await nextId("club_members"),
          source: String(fd.get("source") || "").slice(0, 20),
          created_at: now(),
        },
      },
      { upsert: true },
    );
  const r = { changes: result.upsertedCount };
  if (!Number(r.changes)) return { ok: "این شماره قبلاً عضو باشگاه شده 🌟 از تخفیف‌ها باخبرت می‌کنیم." };
  return { ok: "عضو باشگاه شدی 🎉 تخفیف‌ها و محصولات جدید رو برات می‌فرستیم." };
}
