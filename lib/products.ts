import "server-only";
import { db, type Category, type Product, type Slide } from "./db";

export const grinds = ["بدون آسیاب (دان قهوه)", "آسیاب ترک", "آسیاب نیمه صنعتی", "آسیاب خانگی", "آسیاب فرانسه"];
export function productOptions(p: Product) {
  return p.category_slug === "beans" || /^(دان قهوه|قهوه دانه|دانه قهوه)$/.test(p.category_name || "")
    ? grinds.join(",")
    : p.options;
}

import { pattern } from "./db";
import type { Document } from "mongodb";
export async function categories(): Promise<Category[]> {
  return (await db())
    .collection<Category>("categories")
    .find({}, { projection: { _id: 0 } })
    .sort({ sort: 1, id: 1 })
    .toArray();
}
async function query(filter: Document, sort: Document, limit = 0, cat = "") {
  const stages: Document[] = [
    { $match: filter },
    { $sort: sort },
    { $lookup: { from: "categories", localField: "category_id", foreignField: "id", as: "cat" } },
    { $set: { category_name: { $first: "$cat.name" }, category_slug: { $first: "$cat.slug" } } },
    { $project: { _id: 0, cat: 0 } },
  ];
  if (cat) stages.push({ $match: { category_slug: cat } });
  if (limit) stages.push({ $limit: limit });
  return (await db()).collection("products").aggregate<Product>(stages).toArray();
}
export const newest = (limit = 10) => query({ is_active: 1 }, { id: -1 }, limit);
export const popular = (limit = 10) => query({ is_active: 1 }, { sales_count: -1, rating: -1 }, limit);
export const featured = (limit = 10) => query({ is_active: 1, is_featured: 1 }, { id: -1 }, limit);
const sale = { $gt: ["$compare_price", "$price"] };
export async function discounted(limit = 10) {
  const rows = await query({ is_active: 1, $expr: sale }, { id: -1 });
  return rows.sort((a, b) => a.price / a.compare_price - b.price / b.compare_price).slice(0, limit);
}
export async function productById(id: number) {
  return (await query({ id }, { id: 1 }, 1))[0] || null;
}
export const related = (p: Product, limit = 8) =>
  query({ is_active: 1, id: { $ne: p.id }, category_id: p.category_id }, { sales_count: -1 }, limit);
export type ShopQuery = { cat?: string; q?: string; sort?: string; sale?: string };
export function searchProducts(q: ShopQuery, admin = false) {
  const filter: Document = admin ? {} : { is_active: 1 };
  if (q.q) filter.$or = ["name", "short_desc", "description"].map((k) => ({ [k]: pattern(String(q.q).slice(0, 80)) }));
  if (q.sale) filter.$expr = sale;
  return query(
    filter,
    q.sort === "cheap"
      ? { price: 1 }
      : q.sort === "expensive"
        ? { price: -1 }
        : q.sort === "popular"
          ? { sales_count: -1 }
          : { id: -1 },
    0,
    String(q.cat || ""),
  );
}
export async function activeSlides(): Promise<Slide[]> {
  return (await db())
    .collection<Slide>("slides")
    .find({ is_active: 1 }, { projection: { _id: 0 } })
    .sort({ sort: 1, id: 1 })
    .toArray();
}
export type CardProduct = Pick<
  Product,
  | "id"
  | "name"
  | "short_desc"
  | "price"
  | "compare_price"
  | "stock"
  | "image"
  | "color"
  | "badge"
  | "options"
  | "category_name"
  | "rating"
>;

export function toCard(p: Product): CardProduct {
  return {
    id: p.id,
    name: p.name,
    short_desc: p.short_desc,
    price: p.price,
    compare_price: p.compare_price,
    stock: p.stock,
    image: p.image,
    color: p.color,
    badge: p.badge,
    options: productOptions(p),
    category_name: p.category_name,
    rating: p.rating,
  };
}
