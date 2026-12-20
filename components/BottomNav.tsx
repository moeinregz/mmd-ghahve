"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import CartCount from "./CartCount";

const linksFor = () => [
  { href: "/", i: "🏠", t: "خانه" },
  { href: "/shop", i: "🛍️", t: "فروشگاه" },
  { href: "/cart", i: "🛒", t: "سبد" },
  { href: "/club", i: "🎁", t: "باشگاه" },
  { href: "/account", i: "👤", t: "حساب" },
];

export default function BottomNav() {
  const path = usePathname();
  const LINKS = linksFor();
  return (
    <nav className="bottom-nav only-sm" aria-label="منوی پایین">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} className={(l.href === "/" ? path === "/" : path.startsWith(l.href.split("?")[0]) && !(l.href.includes("?") && path === "/shop")) ? "on" : ""}>
          <span className="i">{l.i}</span>
          {l.t}
          {l.href === "/cart" && <CartCount />}
        </Link>
      ))}
    </nav>
  );
}
