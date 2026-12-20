import "server-only";
import { productById, productOptions } from "./products";
import crypto from "crypto";
import { db, type Coupon, type Customer, type Order, type OrderItem, type Product } from "./db";
import { getSettings, num, pointsEnabled } from "./settings";
import { pointsFor } from "./club";

export type CartLine = { id: number; qty: number; option?: string };

export type QuoteLine = {
  product_id: number;
  name: string;
  option: string;
  price: number;
  qty: number;
  line: number;
  image: string;
  color: string;
  stock: number;
};

export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  coupon: string;
  couponError: string;
  shipping: number;
  pointsUsed: number;
  pointsDiscount: number;
  maxPoints: number;
  total: number;
  errors: string[];
};

/** محاسبه‌ی قیمت سمت سرور. هیچ قیمتی از مرورگر قبول نمی‌شه. */
export async function quote(
  cart: CartLine[],
  opts: { coupon?: string; usePoints?: boolean; customer?: Customer | null },
): Promise<Quote> {
  const s = await getSettings();
  const errors: string[] = [];
  const lines: QuoteLine[] = [];
  const counts = new Map<number, number>();

  for (const c of (cart || []).slice(0, 50)) {
    const qty = Math.max(1, Math.min(50, Math.floor(Number(c.qty) || 1)));
    const p = await productById(Number(c.id));
    if (!p || !p.is_active) {
      errors.push("یکی از محصولات سبد دیگه موجود نیست و حذف شد.");
      continue;
    }
    const options = productOptions(p);
    const opts = options
      ? options
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
    const option = c.option && opts.includes(c.option) ? c.option : opts[0] || "";
    if (opts.length && !opts.includes(c.option || "")) {
      errors.push(`نوع آسیاب «${p.name}» را دوباره از صفحه محصول انتخاب کنید.`);
      continue;
    }
    const count = (counts.get(p.id) || 0) + qty;
    counts.set(p.id, count);
    if (count > p.stock && qty <= p.stock) errors.push(`مجموع تعداد «${p.name}» بیشتر از موجودی است.`);
    let q = qty;
    if (p.stock < q) {
      if (p.stock <= 0) {
        errors.push(`«${p.name}» ناموجود شد.`);
        continue;
      }
      errors.push(`از «${p.name}» فقط ${p.stock} عدد موجوده.`);
      q = p.stock;
    }
    lines.push({
      product_id: p.id,
      name: p.name,
      option,
      price: p.price,
      qty: q,
      line: p.price * q,
      image: p.image,
      color: p.color,
      stock: p.stock,
    });
  }

  const subtotal = lines.reduce((a, l) => a + l.line, 0);

  let discount = 0;
  let couponError = "";
  let coupon = "";
  // کد تخفیف فعلاً از سایت حذف شده؛ این بخش فقط وقتی کدی فرستاده بشه کار می‌کنه
  if (opts.coupon) {
    const code = opts.coupon.trim().toUpperCase();
    const cp = await (await db()).collection<Coupon>("coupons").findOne({ code });
    if (!cp || !cp.is_active) couponError = "کد تخفیف معتبر نیست.";
    else if (cp.expires_at && new Date(cp.expires_at) < new Date()) couponError = "مهلت این کد تموم شده.";
    else if (cp.max_uses && cp.used >= cp.max_uses) couponError = "ظرفیت این کد تکمیل شده.";
    else if (cp.club_only && !opts.customer) couponError = "این کد فقط برای اعضای باشگاهه؛ اول وارد شو.";
    else if (subtotal < cp.min_total) couponError = `این کد برای خرید بالای ${cp.min_total.toLocaleString("fa-IR")} تومانه.`;
    else {
      discount =
        cp.type === "percent" ? Math.floor((subtotal * Math.min(100, cp.value)) / 100) : Math.min(subtotal, cp.value);
      coupon = cp.code;
    }
  }

  const afterDiscount = subtotal - discount;
  const freeOver = num(s, "free_shipping_over");
  const shipping = lines.length === 0 ? 0 : freeOver && afterDiscount >= freeOver ? 0 : num(s, "shipping_fee");

  // امتیاز باشگاه
  const pointValue = Math.max(0, num(s, "club_point_value", 100));
  const maxPct = Math.max(0, Math.min(100, num(s, "club_max_redeem_percent", 30)));
  let maxPoints = 0;
  let pointsUsed = 0;
  if (opts.customer && pointValue > 0 && pointsEnabled(s)) {
    const capByOrder = Math.floor((afterDiscount * maxPct) / 100 / pointValue);
    maxPoints = Math.max(0, Math.min(opts.customer.points, capByOrder));
    if (opts.usePoints) pointsUsed = maxPoints;
  }
  const pointsDiscount = pointsUsed * pointValue;
  const total = Math.max(0, afterDiscount - pointsDiscount + shipping);

  return { lines, subtotal, discount, coupon, couponError, shipping, pointsUsed, pointsDiscount, maxPoints, total, errors };
}

function orderCode(): string {
  // MG + ۸ رقم تصادفی
  return "MG" + crypto.randomInt(10_000_000, 99_999_999);
}

export type CheckoutInfo = { name: string; phone: string; city: string; address: string; postal_code: string; note: string };

import { atomic, logPoints, nextId, now } from "./db";
import { saveImage } from "./images";
import type { ClientSession } from "mongodb";
type Stored = Order & { items: OrderItem[]; receipt: string };
export async function createOrder(
  q: Quote,
  info: CheckoutInfo,
  customer: Customer | null,
  provider: string,
  receipt?: Buffer,
) {
  const d = await db();
  const photo = receipt ? await saveImage("receipts", receipt) : "";
  return atomic(async (session) => {
    const id = await nextId("orders", session);
    const code = orderCode() + "-" + crypto.randomBytes(6).toString("hex");
    const row: Stored = {
      ...info,
      id,
      code,
      customer_id: customer?.id ?? null,
      subtotal: q.subtotal,
      discount: q.discount,
      points_used: q.pointsUsed,
      points_discount: q.pointsDiscount,
      shipping: q.shipping,
      total: q.total,
      coupon_code: q.coupon,
      status: "pending",
      payment_provider: provider,
      payment_authority: "",
      payment_ref: "",
      payment_meta: "",
      points_earned: 0,
      tracking_code: "",
      created_at: now(),
      paid_at: "",
      receipt: photo,
      items: q.lines.map(({ product_id, name, option, price, qty }, i) => ({
        product_id,
        name,
        option,
        price,
        qty,
        id: i + 1,
        order_id: id,
      })),
    };
    if (customer) {
      const result = await d
        .collection("customers")
        .updateOne(
          { id: customer.id, points: { $gte: q.pointsUsed } },
          {
            $inc: { points: -q.pointsUsed },
            $set: { city: info.city, address: info.address, postal_code: info.postal_code },
          },
          { session },
        );
      if (!result.matchedCount) throw Error("POINTS");
      if (q.pointsUsed) await logPoints(customer.id, -q.pointsUsed, "سفارش " + code, session, id);
    }
    await d.collection<Stored>("orders").insertOne(row, { session });
    if (!q.total) await transition(id, "paid", "FREE-" + code, session);
    return row;
  });
}
export async function orderByCode(code: string) {
  return (await db()).collection<Stored>("orders").findOne({ code });
}
export async function orderItems(id: number) {
  return (await (await db()).collection<Stored>("orders").findOne({ id }))?.items || [];
}
async function transition(id: number, status: string, ref: string, session: ClientSession) {
  const d = await db(),
    orders = d.collection<Stored>("orders");
  const o = await orders.findOne({ id }, { session });
  if (!o) throw Error("ORDER");
  if (o.status === status) return;
  const allowed: Record<string, string[]> = {
    pending: ["paid", "cancelled", "failed"],
    paid: ["processing", "shipped"],
    processing: ["shipped"],
    shipped: ["delivered"],
  };
  if (!allowed[o.status]?.includes(status)) throw Error("STATUS");
  const patch: Partial<Order> = { status };
  if (status === "paid") {
    for (const it of o.items) {
      const r = await d
        .collection("products")
        .updateOne(
          { id: it.product_id, stock: { $gte: it.qty } },
          { $inc: { stock: -it.qty, sales_count: it.qty } },
          { session },
        );
      if (!r.matchedCount) throw Error("STOCK");
    }
    patch.payment_ref = ref;
    patch.paid_at = now();
    if (o.customer_id) {
      const s = await getSettings();
      const c = await d.collection<Customer>("customers").findOne({ id: o.customer_id }, { session });
      if (c) {
        const earned = pointsEnabled(s) ? pointsFor(o.total - o.shipping, c.total_spent, num(s, "club_earn_per", 10000)) : 0;
        await d
          .collection("customers")
          .updateOne({ id: c.id }, { $inc: { points: earned, total_spent: o.total } }, { session });
        if (earned) await logPoints(c.id, earned, "خرید " + o.code, session, id);
        patch.points_earned = earned;
      }
    }
  } else if (o.status === "pending" && o.customer_id && o.points_used) {
    await d.collection("customers").updateOne({ id: o.customer_id }, { $inc: { points: o.points_used } }, { session });
    await logPoints(o.customer_id, o.points_used, "برگشت امتیاز " + o.code, session, id);
  }
  await orders.updateOne({ id }, { $set: patch }, { session });
}
export async function changeOrder(id: number, status: string, tracking_code: string) {
  const d = await db();
  return atomic(async (session) => {
    await transition(id, status, "MANUAL", session);
    await d.collection("orders").updateOne({ id }, { $set: { tracking_code } }, { session });
  });
}
