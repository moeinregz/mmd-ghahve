import { currentAdminId } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadImage } from "@/lib/images";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  if (!(await currentAdminId())) return new Response(null, { status: 403 });
  const id = Number(new URL(req.url).searchParams.get("id"));
  const order = await (await db()).collection("orders").findOne({ id });
  const photo = order?.receipt ? await loadImage("receipts", order.receipt) : null;
  if (!photo) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(photo), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
