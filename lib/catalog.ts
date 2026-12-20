import { productOptions, searchProducts } from "./products";
import { siteUrl } from "./settings";
import { imgSrc } from "@/components/ProductArt";

export async function catalog() {
  return (await searchProducts({})).map((p) => ({
    id: p.id,
    options: productOptions(p),
    title: p.name,
    category: p.category_name || "",
    description: p.description || p.short_desc,
    price_toman: p.price,
    price_rial: p.price * 10,
    stock: Math.max(0, p.stock),
    weight_g: p.weight,
    image: p.image ? new URL(imgSrc(p.image), siteUrl()).href : "",
    url: siteUrl() + "/product/" + p.id,
  }));
}
