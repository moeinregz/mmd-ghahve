import Link from "next/link";
import { CartProvider } from "@/components/CartProvider";
import CartCount from "@/components/CartCount";
import BottomNav from "@/components/BottomNav";
import { instagramUrl } from "@/components/AboutBlock";
import { siteUrl, getSettings, pointsEnabled } from "@/lib/settings";
import { currentCustomer } from "@/lib/auth";
import { categories } from "@/lib/products";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const s = await getSettings();
  const points = pointsEnabled(s);
  const me = await currentCustomer();
  const cats = await categories();
  const tel = (s.shop_phone || "").replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
  return (
    <CartProvider>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "OnlineStore",
            name: s.shop_name,
            url: siteUrl(),
            logo: siteUrl() + "/mamad.webp",
          }).replace(/</g, "\\u003c"),
        }}
      />
      <div className="topbar">
        🚚 ارسال رایگان برای خریدهای بالای {Number(s.free_shipping_over || 0).toLocaleString("fa-IR")} تومان
        {points && (
          <> · 🎁 با عضویت در باشگاه {Number(s.club_welcome_points || 0).toLocaleString("fa-IR")} امتیاز هدیه بگیر</>
        )}
      </div>
      <header className="header">
        <div className="container in">
          <Link href="/" className="logo" aria-label={s.shop_name}>
            <img src="/mamad.webp" alt="" width="50" height="50" style={{ borderRadius: "50%" }} />
            {s.shop_name}
          </Link>
          <nav className="nav hide-sm">
            <Link href="/shop">فروشگاه</Link>
            <Link href="/shop?sort=popular">پرفروش‌ها</Link>
            <Link href="/shop?sale=1">تخفیف‌ها</Link>
            <Link href="/club">باشگاه مشتریان</Link>
          </nav>
          <form className="search" action="/shop">
            <input name="q" placeholder="جستجوی قهوه، لوازم و…" aria-label="جستجو" />
            <button aria-label="جستجو">🔍</button>
          </form>
          <div className="icons">
            <Link href="/shop" className="icon-btn only-sm" aria-label="جستجو">
              🔍
            </Link>
            <Link
              href={me ? "/account" : "/login"}
              className="icon-btn hide-sm"
              aria-label="حساب کاربری"
              title={me ? me.name : "ورود / عضویت"}
            >
              👤
            </Link>
            <Link href="/cart" className="icon-btn" aria-label="سبد خرید">
              🛒
              <CartCount />
            </Link>
          </div>
        </div>
      </header>

      <main>{children}</main>

      <footer className="footer">
        <div className="container cols">
          <div>
            <div className="logo" style={{ marginBottom: 12 }}>
              <img src="/mamad.webp" alt="" width="50" height="50" style={{ borderRadius: "50%" }} />
              {s.shop_name}
            </div>
            <p>{s.shop_tagline}</p>
            <p style={{ marginTop: 8 }}>📍 {s.shop_address}</p>
            <p>
              📞 <a href={`tel:${tel}`}>{s.shop_phone}</a>
            </p>
            {s.instagram && (
              <p>
                📷{" "}
                <a href={instagramUrl(s.instagram)} target="_blank" rel="noopener">
                  اینستاگرام ممد قهوه
                </a>
              </p>
            )}
          </div>
          <div>
            <h4>دسته‌بندی‌ها</h4>
            <ul>
              {cats.map((c) => (
                <li key={c.id}>
                  <Link href={`/shop?cat=${c.slug}`}>{c.name}</Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h4>دسترسی سریع</h4>
            <ul>
              <li>
                <Link href="/club">باشگاه مشتریان</Link>
              </li>
              <li>
                <Link href="/login">ورود / ثبت‌نام</Link>
              </li>
              <li>
                <Link href="/account">پیگیری سفارش‌ها</Link>
              </li>
              <li>
                <Link href="/cart">سبد خرید</Link>
              </li>
              <li>
                <Link href="/shop?sale=1">تخفیف‌ها</Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="container copy">
          © {new Date().getFullYear().toLocaleString("fa-IR", { useGrouping: false })} {s.shop_name} — همه‌ی حقوق محفوظه.
        </div>
      </footer>
      <BottomNav />
    </CartProvider>
  );
}
