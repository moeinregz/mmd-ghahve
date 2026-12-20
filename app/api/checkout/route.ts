import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createOrder, quote, type CartLine } from "@/lib/orders";
import { currentCustomer } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import sharp from "sharp";
import { methods } from "@/lib/settings";
import { normalizePhone, toEnDigits } from "@/lib/format";

const clean = (v: unknown, max = 300) =>
  String(v ?? "")
    .trim()
    .slice(0, max);

function rememberOrder(code: string) {
  const prev = (cookies().get("mg_orders")?.value || "").split(",").filter(Boolean);
  const next = [code, ...prev.filter((c) => c !== code)].slice(0, 20).join(",");
  cookies().set("mg_orders", next, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 180 });
}

export async function POST(req: Request) {
  const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
  const limit = 5 * 1024 * 1024;
  if (Number(req.headers.get("content-length")) > limit + 65536) return bad("حداکثر حجم رسید ۵ مگابایت است.");
  const form = await req.formData().catch(() => null);
  let body;
  try {
    body = JSON.parse(String(form?.get("order")));
  } catch {
    return bad("درخواست نامعتبر");
  }
  if (
    !Array.isArray(body?.items) ||
    body.items.length > 50 ||
    body.items.some((i: any) => !i || !Number.isInteger(i.qty) || i.qty < 1 || i.qty > 50)
  )
    return bad("سبد نامعتبر است.");
  let receipt: Buffer | undefined;
  if (body.gateway === "card" && body.total !== 0) {
    const file = form?.get("receipt");
    if (!(file instanceof File) || !file.size || file.size > limit) return bad("تصویر رسید تا ۵ مگابایت الزامی است.");
    try {
      const photo = sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 30000000, failOn: "warning" });
      const meta = await photo.metadata();
      if (!["jpeg", "png", "webp"].includes(meta.format || "") || (meta.pages || 1) > 1) throw Error();
      receipt = await photo
        .rotate()
        .resize({ width: 2600, height: 2600, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer();
    } catch {
      return bad("تصویر رسید معتبر نیست. JPG، PNG یا WebP انتخاب کنید.");
    }
  }
  if (!body) return NextResponse.json({ error: "درخواست نامعتبر" }, { status: 400 });

  const info = {
    name: clean(body.info?.name, 80),
    phone: normalizePhone(clean(body.info?.phone, 20)) || "",
    city: clean(body.info?.city, 60),
    address: clean(body.info?.address, 400),
    postal_code: toEnDigits(clean(body.info?.postal_code, 12)).replace(/\D/g, ""),
    note: clean(body.info?.note, 300),
  };
  if (info.name.length < 3) return NextResponse.json({ error: "نام گیرنده رو کامل بنویس." }, { status: 400 });
  if (!info.phone) return NextResponse.json({ error: "شماره موبایل درست نیست (مثلاً 09121234567)." }, { status: 400 });
  if (info.address.length < 10 || !info.city)
    return NextResponse.json({ error: "شهر و آدرس کامل رو وارد کن." }, { status: 400 });

  const me = await currentCustomer();
  const q = await quote((body.items || []) as CartLine[], { usePoints: !!body.usePoints, customer: me });
  if (q.errors.length) return bad(q.errors[0]);
  if (!q.lines.length) return NextResponse.json({ error: "سبد خرید خالیه یا محصولاتش ناموجود شدن." }, { status: 400 });

  if (q.total !== body.total) return bad("مبلغ سفارش تغییر کرده است. قبل از پرداخت مجدد با فروشگاه تماس بگیرید.");
  const s = await getSettings();
  // اگه کل مبلغ با امتیاز/کد تخفیف صفر شد، نیازی به درگاه نیست
  if (q.total === 0) {
    const order = await createOrder(q, info, me, "points");
    rememberOrder(order.code);
    return NextResponse.json({ url: `/order/${order.code}` });
  }

  const choice = methods(s).find((m) => m.id === body.gateway && m.value === body.destination);
  if (!choice || (choice.id === "card" && !receipt)) return bad("اطلاعات پرداخت تغییر کرده است. با فروشگاه تماس بگیرید.");
  const order = await createOrder(q, info, me, choice.id, receipt);
  rememberOrder(order.code);
  return NextResponse.json({ url: `/order/${order.code}` });
}
