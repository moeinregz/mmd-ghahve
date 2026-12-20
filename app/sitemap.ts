import { siteUrl } from "@/lib/settings";
import { searchProducts } from "@/lib/products";
export const dynamic = "force-dynamic";
export default async function sitemap() {
  return ["", "/shop", ...(await searchProducts({})).map((p) => "/product/" + p.id)].map((path) => ({
    url: siteUrl() + path,
  }));
}
