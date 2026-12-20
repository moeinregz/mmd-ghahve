import { currentAdminId } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";
export function GET(req: Request) {
  if (!currentAdminId()) return new Response(null, {status:403});
  const id = Number(new URL(req.url).searchParams.get("id"));
  const row = db().prepare("SELECT photo FROM receipts WHERE order_id=?").get(id) as {photo: Uint8Array} | undefined;
  if (!row) return new Response(null,{status:404});
  return new Response(new Uint8Array(row.photo), {headers:{
    "Content-Type":"image/webp", "Cache-Control":"private, no-store",
    "X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"
  }});
}
