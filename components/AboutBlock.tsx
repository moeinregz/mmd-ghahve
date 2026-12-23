import Link from "next/link";
import { ABOUT } from "@/lib/content";

/** آدرس اینستاگرام از تنظیمات: می‌تونه آیدی (@mamadghahve) یا لینک کامل باشه */
export function instagramUrl(v: string): string {
  const t = (v || "").trim();
  if (!t) return "";
  if (/^https?:\/\//.test(t)) return t;
  return "https://instagram.com/" + t.replace(/^@/, "").replace(/^(www\.)?instagram\.com\//, "").replace(/\/$/, "");
}

const telHref = (p: string) => "tel:" + p.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[^\d+]/g, "");

export default function AboutBlock({ phone, instagram = "" }: { phone: string; instagram?: string }) {
  const ig = instagramUrl(instagram);
  return (
    <section className="section about">
      <div className="about-art" aria-hidden="true">
        <span className="a1" style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", top: "7%", right: "10%" }}>🫘</span>
        <img
          className="a2"
          src="/mamad.webp"
          alt=""
          width={1024}
          height={1024}
          loading="lazy"
          style={{ position: "absolute", width: "72%", height: "72%", borderRadius: "50%", boxShadow: "0 6px 18px #140b064d" }}
        />
        <span className="a3" style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", bottom: "8%", left: "9%" }}>🔥</span>
      </div>
      <div>
        <span className="pill">درباره‌ی ما</span>
        <h2 className="display">{ABOUT.title}</h2>
        <p>{ABOUT.text}</p>
        <ul>
          {ABOUT.points.map((p) => (
            <li key={p}>✓ {p}</li>
          ))}
        </ul>
        <div className="row" style={{ marginTop: 16 }}>
          <Link href="/shop" className="btn">دیدن محصولات</Link>
          <a href={telHref(phone)} className="btn light">📞 تماس و مشاوره: {phone}</a>
          {ig && (
            <a href={ig} target="_blank" rel="noopener" className="btn ig">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.5" cy="6.5" r="1.3" fill="currentColor" /></svg>
              پیج اینستاگرام
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
