"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useCart } from "@/components/CartProvider";
import { useQuote } from "@/components/useQuote";

type Me = { name: string; phone: string; address: string; city: string; postal_code: string; points: number } | null;
type Gw = { id: string; title: string; value: string; note: string };

export default function CheckoutForm({ gateways, me, points }: { gateways: Gw[]; me: Me; points: boolean }) {
  const { items, ready, clear } = useCart();
  const [usePoints, setUsePoints] = useState(false);
  const [gw, setGw] = useState(gateways[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [f, setF] = useState({
    name: me?.name || "",
    phone: me?.phone || "",
    city: me?.city || "",
    address: me?.address || "",
    postal_code: me?.postal_code || "",
    note: "",
  });
  const { quote, loading } = useQuote(items, "", usePoints);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!mounted || !ready) return <p className="muted">در حال بارگذاری…</p>;
  if (!items.length)
    return (
      <div className="empty card">
        <div className="i">🛒</div>
        <p>سبد خریدت خالیه.</p>
        <Link href="/shop" className="btn" style={{ marginTop: 12 }}>
          رفتن به فروشگاه
        </Link>
      </div>
    );

  const up = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (!quote || loading || busy) return;
    const data = new FormData(e.currentTarget as HTMLFormElement);
    const file = data.get("receipt");
    if (file instanceof File && file.size > 5242880) return setErr("حجم رسید باید حداکثر ۵ مگابایت باشد.");
    data.set(
      "order",
      JSON.stringify({
        items: items.map(({ id, qty, option }) => ({ id, qty, option })),
        usePoints,
        gateway: gw,
        info: f,
        total: quote.total,
        destination: gateways.find((g) => g.id === gw)?.value,
      }),
    );
    setBusy(true);
    try {
      if (file instanceof File && file.size > 4000000) {
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw Error("نوع فایل معتبر نیست.");
        const image = await createImageBitmap(file);
        const scale = Math.min(1, 2400 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        image.close();
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
        if (!blob || blob.size > 4000000) throw Error("لطفاً تصویر کوچک‌تری انتخاب کنید.");
        data.set("receipt", blob, "receipt.jpg");
      }
      const r = await fetch("/api/checkout", {
        method: "POST",
        body: data,
      });
      if (r.status === 413) throw Error("حجم فایل برای سرور زیاد است.");
      const j = await r.json();
      if (!r.ok || !j.url) throw new Error(j.error || "خطا در ثبت سفارش");
      clear();
      localStorage.removeItem("mg_cart_v1");
      window.location.href = j.url;
    } catch (x) {
      setErr((x as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="cart-layout" onSubmit={submit}>
      <div className="stack">
        {!me && points && (
          <div className="alert warn">
            عضو باشگاه نیستی؟{" "}
            <Link href="/login?next=/checkout" style={{ fontWeight: 700, textDecoration: "underline" }}>
              وارد شو یا ثبت‌نام کن
            </Link>{" "}
            تا از این خرید امتیاز بگیری.
          </div>
        )}
        <div className="card">
          <b style={{ display: "block", marginBottom: 12 }}>📦 اطلاعات گیرنده</b>
          <div className="grid2">
            <div className="field">
              <label>نام و نام خانوادگی</label>
              <input required value={f.name} onChange={up("name")} autoComplete="name" />
            </div>
            <div className="field">
              <label>شماره موبایل</label>
              <input
                required
                value={f.phone}
                onChange={up("phone")}
                inputMode="tel"
                dir="ltr"
                placeholder="09xxxxxxxxx"
                autoComplete="tel"
              />
            </div>
            <div className="field">
              <label>شهر</label>
              <input required value={f.city} onChange={up("city")} />
            </div>
            <div className="field">
              <label>کد پستی</label>
              <input value={f.postal_code} onChange={up("postal_code")} inputMode="numeric" dir="ltr" />
            </div>
            <div className="field span2">
              <label>آدرس کامل</label>
              <textarea required value={f.address} onChange={up("address")} style={{ minHeight: 70 }} />
            </div>
            <div className="field span2">
              <label>توضیحات (اختیاری)</label>
              <input value={f.note} onChange={up("note")} />
            </div>
          </div>
        </div>
        <div className="card">
          <b style={{ display: "block", marginBottom: 12 }}>💳 روش پرداخت</b>
          <div className="stack">
            {quote?.total === 0 ? (
              <p>نیازی به واریز نیست.</p>
            ) : (
              <>
                {gateways.length === 0 && <div className="alert bad">روش پرداخت فعال نیست.</div>}
                {gateways.map((g) => (
                  <label key={g.id} className={`gw ${gw === g.id ? "on" : ""}`}>
                    <input type="radio" name="gw" checked={gw === g.id} onChange={() => setGw(g.id)} />
                    <span>
                      <b>{g.title}</b>
                      <small>{g.note}</small>
                    </span>
                  </label>
                ))}
                {gateways
                  .filter((g) => g.id === gw)
                  .map((g) =>
                    g.id === "phone" ? (
                      <a key={g.id} className="btn" href={"tel:" + g.value}>
                        تماس با فروشگاه <bdi dir="ltr">{g.value}</bdi>
                      </a>
                    ) : (
                      <div key={g.id} className="field">
                        <strong dir="ltr" style={{ textAlign: "center", fontSize: "1.3rem", userSelect: "all" }}>
                          {g.value.match(/.{4}/g)?.join(" ")}
                        </strong>
                        {quote && !loading && !quote.errors.length && (
                          <p>مبلغ {quote.total.toLocaleString("fa-IR")} تومان واریز کنید و عکس رسید را بفرستید.</p>
                        )}
                        <label htmlFor="proof">تصویر رسید (حداکثر ۵ مگابایت، JPG، PNG یا WebP)</label>
                        <input
                          id="proof"
                          required
                          type="file"
                          name="receipt"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ maxWidth: "100%" }}
                        />
                      </div>
                    ),
                  )}
              </>
            )}
          </div>
        </div>
      </div>

      <aside className="card summary">
        <b style={{ display: "block", marginBottom: 8 }}>خلاصه‌ی سفارش</b>
        {quote?.lines.map((l) => (
          <div className="r" key={l.product_id + l.option} style={{ fontSize: ".85rem" }}>
            <span>
              {l.name} {l.option && <small className="muted">({l.option})</small>} × {l.qty.toLocaleString("fa-IR")}
            </span>
            <span>{l.line.toLocaleString("fa-IR")}</span>
          </div>
        ))}
        {quote?.errors?.map((e, i) => (
          <div key={i} className="alert warn" style={{ margin: "6px 0" }}>
            {e}
          </div>
        ))}

        {me && points && (
          <label className="check" style={{ margin: "6px 0 10px", fontSize: ".9rem" }}>
            <input
              type="checkbox"
              checked={usePoints}
              onChange={(e) => setUsePoints(e.target.checked)}
              disabled={!quote?.maxPoints}
            />
            <span>
              استفاده از امتیاز باشگاه ({me.points.toLocaleString("fa-IR")} امتیاز داری
              {quote ? `، تا ${quote.maxPoints.toLocaleString("fa-IR")} قابل استفاده` : ""})
            </span>
          </label>
        )}

        <div className="r">
          <span>جمع کالاها</span>
          <span>{(quote?.subtotal ?? 0).toLocaleString("fa-IR")} تومان</span>
        </div>
        {!!quote?.pointsDiscount && (
          <div className="r green">
            <span>امتیاز باشگاه</span>
            <span>−{quote.pointsDiscount.toLocaleString("fa-IR")}</span>
          </div>
        )}
        <div className="r">
          <span>ارسال</span>
          <span>{quote ? (quote.shipping ? quote.shipping.toLocaleString("fa-IR") + " تومان" : "رایگان") : "…"}</span>
        </div>
        <div className="r total">
          <span>قابل پرداخت</span>
          <span>{(quote?.total ?? 0).toLocaleString("fa-IR")} تومان</span>
        </div>

        {err && (
          <div className="alert bad" style={{ marginTop: 10 }}>
            {err}
          </div>
        )}
        <button
          className="btn gold block"
          style={{ marginTop: 14 }}
          disabled={busy || loading || !quote || !!quote.errors.length || (!gw && quote.total > 0) || !quote.lines.length}
        >
          {busy ? "در حال ثبت…" : gw === "card" && quote?.total ? "ارسال رسید و ثبت سفارش" : "ثبت سفارش"}
        </button>
      </aside>
    </form>
  );
}
