"use server";
import sharp from "sharp";
import { saveImage } from "@/lib/images";
import { changeOrder } from "@/lib/orders";
import { atomic, logPoints, nextId, now } from "@/lib/db";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { currentAdminId, loginAdmin, logoutAdmin } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/hash";
import { getSettings, setSettings, siteUrl } from "@/lib/settings";
import type { Order } from "@/lib/db";
import { toEnDigits } from "@/lib/format";
import { basalamCategories, basalamWhoAmI, pushAllToBasalam, pushProductToBasalam } from "@/lib/basalam";

export type AState = { error?: string; ok?: string };

async function requireAdmin() {
  const id = await currentAdminId();
  if (!id) redirect("/admin/login");
  return id;
}

const str = (fd: FormData, k: string, max = 2000) =>
  String(fd.get(k) ?? "")
    .trim()
    .slice(0, max);
const int = (fd: FormData, k: string) => {
  const n = parseInt(toEnDigits(String(fd.get(k) ?? "")).replace(/[,٬،\s]/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
};
const bool = (fd: FormData, k: string) => (fd.get(k) ? 1 : 0);

const ALLOWED: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

/** ذخیره‌ی عکس آپلودشده؛ اسم فایل رو برمی‌گردونه یا null */
async function saveUpload(fd: FormData, key: string): Promise<string | null> {
  const f = fd.get(key);
  if (!f || typeof f === "string" || !(f as File).size) return null;
  const file = f as File;
  const ext = ALLOWED[file.type];
  if (!ext) throw new Error("فقط عکس JPG، PNG، WEBP، GIF یا AVIF مجازه.");
  if (file.size > 5 * 1024 * 1024) throw new Error("حجم عکس حداکثر ۵ مگابایت.");
  return saveImage(
    "products",
    await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 30000000 })
      .rotate()
      .resize({ width: 2000, withoutEnlargement: true })
      .webp()
      .toBuffer(),
  );
}

function refreshStore() {
  revalidatePath("/", "layout");
}

/* ---------------- auth ---------------- */
export async function adminLoginAction(_: AState, fd: FormData): Promise<AState> {
  const u = str(fd, "username", 60);
  const p = String(fd.get("password") || "");
  const row = await (await db()).collection("admins").findOne({ username: u });
  if (!row || !verifyPassword(p, row.password_hash)) return { error: "نام کاربری یا رمز اشتباهه." };
  await loginAdmin(row.id);
  redirect("/admin/orders");
}

export async function adminLogoutAction() {
  logoutAdmin();
  redirect("/admin/login");
}

export async function adminPasswordAction(_: AState, fd: FormData): Promise<AState> {
  const id = await requireAdmin();
  const cur = String(fd.get("current") || "");
  const np = String(fd.get("next") || "");
  const row = (await (await db()).collection("admins").findOne({ id }))!;
  if (!verifyPassword(cur, row.password_hash)) return { error: "رمز فعلی اشتباهه." };
  if (np.length < 8) return { error: "رمز جدید حداقل ۸ کاراکتر باشه." };
  await (await db()).collection("admins").updateOne({ id }, { $set: { password_hash: hashPassword(np) } });
  await loginAdmin(id); // ورودهای قبلی (جاهای دیگه) باطل می‌شن؛ همین‌جا دوباره وارد می‌شی
  return { ok: "رمز عوض شد ✓" };
}

/* ---------------- products ---------------- */
export async function saveProductAction(_: AState, fd: FormData): Promise<AState> {
  await requireAdmin();
  const id = int(fd, "id");
  const name = str(fd, "name", 150);
  const price = int(fd, "price");
  if (name.length < 2) return { error: "اسم محصول رو بنویس." };
  if (price <= 0) return { error: "قیمت معتبر وارد کن." };
  let image = str(fd, "image_url", 500);
  try {
    const up = await saveUpload(fd, "image_file");
    if (up) image = up;
  } catch (e) {
    return { error: (e as Error).message };
  }
  if (fd.get("remove_image")) image = "";
  const catId = int(fd, "category_id") || null;
  const vals = [
    name,
    catId,
    str(fd, "short_desc", 200),
    str(fd, "description", 5000),
    price,
    int(fd, "compare_price"),
    int(fd, "stock"),
    int(fd, "weight") || 250,
    str(fd, "options", 500).replace(/،/g, ","),
    image,
    /^#[0-9a-f]{6}$/i.test(str(fd, "color")) ? str(fd, "color") : "#6b3f26",
    str(fd, "badge", 30),
    bool(fd, "is_active"),
    bool(fd, "is_featured"),
  ];
  let pid = id;
  const fields =
    "name category_id short_desc description price compare_price stock weight options image color badge is_active is_featured".split(
      " ",
    );
  const data = Object.fromEntries(fields.map((k, i) => [k, vals[i]]));
  const col = (await db()).collection("products");
  if (id) await col.updateOne({ id }, { $set: { ...data, updated_at: now() } });
  else {
    pid = await nextId("products");
    await col.insertOne({
      ...data,
      id: pid,
      sales_count: 0,
      rating: 5,
      basalam_id: "",
      basalam_photo: "",
      created_at: now(),
      updated_at: now(),
    });
  }

  refreshStore();
  if (id) {
    revalidatePath(`/admin/products/${id}`);
    return { ok: "ذخیره شد ✓" };
  }
  redirect(`/admin/products/${pid}?saved=1`);
}

export async function deleteProductAction(fd: FormData) {
  await requireAdmin();
  await (await db()).collection("products").deleteOne({ id: int(fd, "id") });
  refreshStore();
  redirect("/admin/products?deleted=1");
}

export async function toggleProductAction(fd: FormData) {
  await requireAdmin();
  await (
    await db()
  )
    .collection("products")
    .updateOne({ id: int(fd, "id") }, [{ $set: { is_active: { $subtract: [1, "$is_active"] } } }]);
  refreshStore();
}

export async function quickStockAction(fd: FormData) {
  await requireAdmin();
  await (
    await db()
  )
    .collection("products")
    .updateOne(
      { id: int(fd, "id") },
      { $set: { stock: Math.max(0, int(fd, "stock")), price: Math.max(1, int(fd, "price")) } },
    );
  refreshStore();
}

/* ---------------- categories ---------------- */
export async function saveCategoryAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id");
  const name = str(fd, "name", 60);
  const slug =
    str(fd, "slug", 60)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-") || "cat-" + Date.now();
  const icon = str(fd, "icon", 8) || "☕";
  const sort = int(fd, "sort");
  if (!name) return;
  const col = (await db()).collection("categories");
  if (id) await col.updateOne({ id }, { $set: { name, slug, icon, sort } });
  else
    await col.updateOne(
      { slug },
      { $setOnInsert: { id: await nextId("categories"), slug, name, icon, sort } },
      { upsert: true },
    );

  refreshStore();
}

export async function deleteCategoryAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id"),
    d = await db();
  await atomic(async (session) => {
    await d.collection("categories").deleteOne({ id }, { session });
    await d.collection("products").updateMany({ category_id: id }, { $set: { category_id: null } }, { session });
  });
  refreshStore();
}

/* ---------------- orders ---------------- */
const STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled", "failed"];

export async function updateOrderAction(_: AState, fd: FormData): Promise<AState> {
  await requireAdmin();
  const id = int(fd, "id");
  const status = String(fd.get("status") || "");
  if (!STATUSES.includes(status)) return { error: "وضعیت نامعتبر" };
  try {
    await changeOrder(id, status, str(fd, "tracking_code", 60));
  } catch (e) {
    return {
      error:
        (e as Error).message === "STOCK"
          ? "موجودی کافی نیست."
          : "تغییر وضعیت انجام نشد. پرداخت و ترتیب مراحل را بررسی کنید.",
    };
  }
  refreshStore();
  return { ok: "ذخیره شد ✓" };
}

export async function basalamTestAction(_: AState, _fd: FormData): Promise<AState> {
  await requireAdmin();
  const r = await basalamWhoAmI();
  if (r.ok && r.vendorId) {
    const s = await getSettings();
    if (!s.basalam_vendor_id) {
      await setSettings({ basalam_vendor_id: r.vendorId });
      revalidatePath("/admin/settings");
      return { ok: "✅ " + r.message + " شناسه‌ی غرفه خودکار ذخیره شد." };
    }
    if (s.basalam_vendor_id !== r.vendorId)
      return { error: `⚠️ ${r.message} ولی شناسه‌ی غرفه تو تنظیمات (${s.basalam_vendor_id}) با این فرق داره.` };
  }
  return r.ok ? { ok: "✅ " + r.message } : { error: "❌ " + r.message };
}

export async function basalamCategoryAction(_: AState, fd: FormData): Promise<AState> {
  await requireAdmin();
  const q = str(fd, "q", 60);
  const list = await basalamCategories(q);
  if (!list.length) return { error: "دسته‌ای پیدا نشد (یا اتصال برقرار نیست)." };
  return { ok: list.map((c) => `${c.id} — ${c.path}`).join("\n") };
}

/* ---------------- club members ---------------- */
export async function deleteClubMemberAction(fd: FormData) {
  await requireAdmin();
  await (await db()).collection("club_members").deleteOne({ id: int(fd, "id") });
  revalidatePath("/admin/club");
}

/* ---------------- customers ---------------- */
export async function adjustPointsAction(fd: FormData) {
  await requireAdmin();
  const id = int(fd, "id");
  const amount = parseInt(toEnDigits(String(fd.get("amount") || "0")), 10) || 0;
  if (!amount) return;
  await atomic(async (session) => {
    const c = (await db()).collection("customers");
    const row = await c.findOne({ id }, { session });
    if (!row) return;
    const delta = Math.max(-row.points, amount);
    await c.updateOne({ id }, { $inc: { points: delta } }, { session });
    await logPoints(id, delta, str(fd, "reason", 100) || "تغییر دستی توسط مدیر", session);
  });

  revalidatePath("/admin/customers");
}

/* ---------------- settings ---------------- */
const SETTING_KEYS = [
  "dk_token",
  "dk_map",
  "snappmarket_token",
  "card_number",
  "card_owner",
  "shop_name",
  "shop_tagline",
  "shop_phone",
  "shop_address",
  "instagram",
  "shipping_fee",
  "free_shipping_over",
  "club_earn_per",
  "club_point_value",
  "club_welcome_points",
  "club_max_redeem_percent",
  "zarinpal_merchant",
  "snappay_base_url",
  "snappay_client_id",
  "snappay_client_secret",
  "snappay_username",
  "snappay_password",
  "digipay_base_url",
  "digipay_client_id",
  "digipay_client_secret",
  "digipay_username",
  "digipay_password",
  "digipay_ticket_type",
  "basalam_token",
  "basalam_vendor_id",
  "basalam_category_id",
  "basalam_base_url",
  "basalam_unit_type",
  "basalam_preparation_days",
  "basalam_price_unit",
];
const SETTING_FLAGS = [
  "club_points_enabled",
  "pay_mock_enabled",
  "zarinpal_enabled",
  "zarinpal_sandbox",
  "snappay_enabled",
  "digipay_enabled",
];
const NUMERIC = [
  "shipping_fee",
  "free_shipping_over",
  "club_earn_per",
  "club_point_value",
  "club_welcome_points",
  "club_max_redeem_percent",
];

export async function saveSettingsAction(_: AState, fd: FormData): Promise<AState> {
  await requireAdmin();
  const section = String(fd.get("_section") || "");
  const out: Record<string, string> = {};
  for (const k of SETTING_KEYS) {
    if (!fd.has(k)) continue;
    let v = str(fd, k, 2000);
    if (NUMERIC.includes(k)) v = String(int(fd, k));
    // فیلد رمز خالی یعنی «تغییر نده»
    if (/(secret|password|token)$/.test(k) && v === "") continue;
    if (k === "dk_map") v = toEnDigits(v);
    if (k === "card_number" && v) {
      v = toEnDigits(v).replace(/[ -]/g, "");
      if (!/^\d{16}$/.test(v)) return { error: "شماره کارت باید ۱۶ رقم باشد." };
    }
    out[k] = v;
  }
  for (const k of SETTING_FLAGS) if (fd.has("_flag_" + k)) out[k] = fd.get(k) ? "1" : "0";
  await setSettings(out);
  refreshStore();
  return { ok: `تنظیمات ${section} ذخیره شد ✓` };
}

/* ---------------- basalam ---------------- */
export async function basalamPushAction(_: AState, fd: FormData): Promise<AState> {
  await requireAdmin();
  const id = int(fd, "id");
  if (id) {
    const r = await pushProductToBasalam(id);
    revalidatePath(`/admin/products/${id}`);
    return r.ok ? { ok: r.message } : { error: r.message };
  }
  const r = await pushAllToBasalam();
  revalidatePath("/admin/products");
  return r.fail
    ? { error: `${r.ok} موفق، ${r.fail} ناموفق. ${r.errors.join(" | ")}` }
    : { ok: `${r.ok} محصول با باسلام همگام شد.` };
}

export async function publishCatalog(_: AState, fd: FormData): Promise<AState> {
  await requireAdmin();
  const { catalog } = await import("@/lib/catalog");
  const rows = await catalog();
  const s = await getSettings();
  const send = async (url: string, token: string, method: string, body: unknown) => {
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || json?.success === false || json?.status === "error" || Number(json?.status) >= 400)
      throw Error("HTTP " + res.status);
  };
  if (fd.get("channel") === "snapp") {
    const url = process.env.SNAPPMARKET_BRIDGE_URL;
    if (!url?.startsWith("https://") || !s.snappmarket_token)
      return { error: "آدرس HTTPS واسط در سرور و توکن آن را تنظیم کنید." };
    try {
      await send(url, s.snappmarket_token, "POST", { products: rows });
      return { ok: "واسط درخواست را پذیرفت. نتیجه انتشار را در پنل مقصد بررسی کنید." };
    } catch {
      return { error: "ارسال به واسط اسنپ‌مارکت ناموفق بود." };
    }
  }
  if (fd.get("channel") !== "dk" || !s.dk_token || !s.dk_map) return { error: "توکن و جدول شناسه‌ها را ذخیره کنید." };
  const pairs = s.dk_map
    .trim()
    .split(/\s+/)
    .map((v) => v.split(":"));
  if (
    pairs.some((pair) => pair.length !== 2 || pair.some((n) => !/^\d+$/.test(n))) ||
    new Set(pairs.map((p) => Number(p[1]))).size !== pairs.length
  )
    return { error: "هر خط یک جفت شناسه یکتا وارد کنید." };
  const failed: string[] = [];
  for (const [id, variant] of pairs) {
    const row = rows.find((p) => p.id === Number(id));
    if (!row || !row.price_rial) {
      failed.push(id + " (کالای غیرفعال یا بدون قیمت)");
      continue;
    }
    try {
      await send("https://seller.digikala.com/open-api/v1/variants/" + variant, s.dk_token, "PUT", {
        selling_price: row.price_rial,
        seller_stock: row.stock,
      });
    } catch (err) {
      failed.push(id + " (" + (err as Error).message + ")");
    }
  }
  return failed.length
    ? { error: "شناسه‌های ناموفق " + failed.join("، ") }
    : { ok: "درخواست‌های به‌روزرسانی پذیرفته شد. قیمت و موجودی را در پنل مقصد بررسی کنید." };
}
