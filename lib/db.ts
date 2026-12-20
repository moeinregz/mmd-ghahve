import "server-only";
import { MongoClient, type ClientSession } from "mongodb";
import initial from "./initial.json";
import { hashPassword } from "./hash";

const pool = globalThis as typeof globalThis & { mmdPool?: Promise<MongoClient> };
export const now = () => new Date().toISOString().slice(0, 19).replace("T", " ");
export const pattern = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
const database = (client: MongoClient) => client.db(process.env.MONGODB_DB || "mmd_ghahve");
async function connect() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw Error("Set MONGODB_URI");
  if ((process.env.SESSION_SECRET?.length || 0) < 32) throw Error("Set SESSION_SECRET (32+ characters)");
  const client = new MongoClient(uri, { maxPoolSize: 8, serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
    const d = database(client);
    if (await d.collection("setup").findOne({ version: 1 })) return client;
    const password = process.env.ADMIN_PASSWORD;
    if (!password || password.length < 12) throw Error("Set ADMIN_PASSWORD (12+ characters)");
    const unique: Record<string, string[]> = {
      setup: ["version"],
      admins: ["id", "username"],
      customers: ["id", "phone"],
      categories: ["id", "slug"],
      orders: ["id", "code"],
      club_members: ["id", "phone"],
      products: ["id"],
      counters: ["key"],
      settings: ["key"],
      slides: ["id"],
      coupons: ["code"],
      point_logs: ["id"],
    };
    await Promise.all(
      Object.entries(unique).flatMap(([name, keys]) =>
        keys.map((key) => d.collection(name).createIndex({ [key]: 1 }, { unique: true })),
      ),
    );
    await client
      .withSession((session) =>
        session.withTransaction(async () => {
          if (await d.collection("setup").findOne({ version: 1 }, { session })) return;
          await d.collection("setup").insertOne({ version: 1 }, { session });
          await d
            .collection("admins")
            .insertOne(
              { id: 1, username: process.env.ADMIN_USERNAME || "admin", password_hash: hashPassword(password) },
              { session },
            );
          await d.collection("settings").insertOne({ key: "store", values: initial.settings }, { session });
          for (const key of ["products", "categories", "slides", "coupons"] as const) {
            const rows = initial[key].map((row) => ({ ...row }));
            await d.collection(key).insertMany(rows, { session });
            await d.collection("counters").insertOne({ key, n: Math.max(...rows.map((r) => r.id)) }, { session });
          }
        }),
      )
      .catch(async (err) => {
        if (!(await d.collection("setup").findOne({ version: 1 }))) throw err;
      });
    return client;
  } catch (err) {
    await client.close();
    throw err;
  }
}
function client() {
  return (pool.mmdPool ??= connect().catch((e) => {
    delete pool.mmdPool;
    throw e;
  }));
}
export async function db() {
  return database(await client());
}
export async function atomic<T>(fn: (session: ClientSession) => Promise<T>) {
  return (await client()).withSession((s) => s.withTransaction(() => fn(s)));
}
export async function nextId(key: string, session?: ClientSession) {
  const row = await (
    await db()
  )
    .collection("counters")
    .findOneAndUpdate({ key }, { $inc: { n: 1 } }, { returnDocument: "after", upsert: true, session });
  return row!.n as number;
}
export async function logPoints(
  customer_id: number,
  amount: number,
  reason: string,
  session: ClientSession,
  order_id?: number,
) {
  const id = await nextId("point_logs", session);
  await (
    await db()
  )
    .collection("point_logs")
    .insertOne({ id, customer_id, amount, reason, order_id, created_at: now() }, { session });
}
export type Category = { id: number; name: string; slug: string; icon: string; sort: number };

export type Product = {
  id: number;
  name: string;
  category_id: number | null;
  short_desc: string;
  description: string;
  price: number;
  compare_price: number;
  stock: number;
  weight: number;
  options: string;
  image: string;
  color: string;
  badge: string;
  is_active: number;
  is_featured: number;
  sales_count: number;
  rating: number;
  basalam_id: string;
  basalam_photo: string;
  created_at: string;
  updated_at: string;
  category_slug?: string;
  category_name?: string;
};

export type Slide = {
  id: number;
  title: string;
  subtitle: string;
  button_text: string;
  button_link: string;
  image: string;
  bg: string;
  emoji: string;
  sort: number;
  is_active: number;
};

export type Customer = {
  id: number;
  name: string;
  phone: string;
  password_hash: string;
  points: number;
  total_spent: number;
  birthday: string;
  address: string;
  city: string;
  postal_code: string;
  created_at: string;
};

export type Order = {
  id: number;
  code: string;
  customer_id: number | null;
  name: string;
  phone: string;
  city: string;
  address: string;
  postal_code: string;
  note: string;
  subtotal: number;
  discount: number;
  points_used: number;
  points_discount: number;
  shipping: number;
  total: number;
  coupon_code: string;
  status: string;
  payment_provider: string;
  payment_authority: string;
  payment_ref: string;
  payment_meta: string;
  points_earned: number;
  tracking_code: string;
  created_at: string;
  paid_at: string;
};

export type OrderItem = {
  id: number;
  order_id: number;
  product_id: number | null;
  name: string;
  option: string;
  price: number;
  qty: number;
};

export type Coupon = {
  id: number;
  code: string;
  type: "percent" | "amount";
  value: number;
  min_total: number;
  max_uses: number;
  used: number;
  club_only: number;
  is_active: number;
  expires_at: string;
};
