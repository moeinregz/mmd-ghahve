import "server-only";
import { get, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { db } from "./db";

// Only the product route exposes public images. Receipt keys never come from the client.
export async function saveImage(kind: "products" | "receipts", data: Buffer) {
  const name = randomUUID() + ".webp";
  const key = kind + "/" + name;
  if (process.env.BLOB_READ_WRITE_TOKEN)
    await put(key, data, { access: "private", contentType: "image/webp", addRandomSuffix: false });
  else await (await db()).collection("images").insertOne({ key, data });
  return name;
}
export async function loadImage(kind: "products" | "receipts", name: string) {
  if (!/^[a-f0-9-]{36}\.webp$/.test(name)) return null;
  const key = kind + "/" + name;
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const r = await get(key, { access: "private", useCache: kind === "products" });
    if (r?.statusCode === 200) return Buffer.from(await new Response(r.stream).arrayBuffer());
  }
  const row = await (await db()).collection("images").findOne({ key });
  return row ? Buffer.from(row.data.buffer) : null;
}
