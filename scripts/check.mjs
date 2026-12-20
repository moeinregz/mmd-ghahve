import { MongoClient } from "mongodb";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const name = "mmd_test_" + randomUUID();
if (!process.env.TEST_MONGODB_URI)
  throw Error("Set TEST_MONGODB_URI to a disposable replica set");
const client = new MongoClient(process.env.TEST_MONGODB_URI);
const db = client.db(name);
const url = "http://127.0.0.1:39101";
const proc = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "39101",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      ADMIN_PASSWORD: randomUUID(),
      SITE_URL: url,
      MONGODB_URI: process.env.TEST_MONGODB_URI,
      MONGODB_DB: name,
      SESSION_SECRET: randomUUID(),
      BLOB_READ_WRITE_TOKEN: "",
    },
  },
);
try {
  await new Promise((r) => setTimeout(r, 1500));
  const list = await (await fetch(url + "/api/catalog")).json();
  assert(list.length > 0);
  const card = "0000000000000000";
  await db
    .collection("settings")
    .updateOne({ key: "store" }, { $set: { "values.card_number": card } });
  const items = [{ id: 1, qty: 1, option: "آسیاب ترک" }];
  const info = {
    name: "مشتری تست",
    phone: "09120000000",
    city: "کرج",
    address: "آدرس آزمایشی فروشگاه",
  };
  const quote = async () =>
    (
      await fetch(url + "/api/quote", {
        method: "POST",
        body: JSON.stringify({ items }),
      })
    ).json();
  const { total, lines } = await quote();
  assert.equal(lines[0].option, items[0].option);
  async function order(gateway, photo, status) {
    const f = new FormData();
    f.set(
      "order",
      JSON.stringify({
        items,
        info,
        total,
        gateway,
        destination: gateway === "phone" ? "09911177679" : card,
      }),
    );
    if (photo)
      f.set("receipt", new Blob([photo], { type: "image/webp" }), "r.webp");
    const r = await fetch(url + "/api/checkout", { method: "POST", body: f });
    const result = await r.text();
    console.log(gateway, status, r.status, result.slice(0, 120));
    assert.equal(r.status, status);
  }
  await order("phone", null, 200);
  await order("card", null, 400);
  await order("card", "fake", 400);
  await order("card", Buffer.alloc(5242881), 400);
  await order("card", readFileSync("public/mamad.webp"), 200);
  assert.equal((await fetch(url + "/api/receipt?id=2")).status, 403);
  assert.equal(await db.collection("images").countDocuments(), 1);
  items[0].option = "";
  await order("phone", null, 400);
  assert.equal(
    await db.collection("orders").countDocuments({ status: "pending" }),
    2,
  );
  const html = await (await fetch(url + "/product/1")).text();
  for (const keyword of [
    "آسیاب خانگی",
    "product_price",
    "mamad.webp",
    "آسیاب نیمه صنعتی",
  ])
    assert(html.includes(keyword), keyword);
  console.log("OK");
} finally {
  proc.kill();
  await db.dropDatabase();
  await client.close();
}
