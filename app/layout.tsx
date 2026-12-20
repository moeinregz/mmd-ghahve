import type { Metadata, Viewport } from "next";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "ممد قهوه | فروشگاه آنلاین قهوه", template: "%s | ممد قهوه" },
  description:
    "خرید آنلاین قهوه‌ی تازه‌برشته، قهوه دانه و آسیاب‌شده، لوازم دم‌آوری و پک هدیه از ممد قهوه. ارسال به سراسر ایران.",
  icons: { icon: { url: "/mamad.webp", type: "image/webp", sizes: "1024x1024" }, apple: "/mamad.webp" },
};

export const viewport: Viewport = { themeColor: "#3b2316", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Lalezar&family=Vazirmatn:wght@300;400;500;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
