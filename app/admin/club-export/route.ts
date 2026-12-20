import { db } from "@/lib/db";
import { currentAdminId } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** خروجی CSV شماره‌های باشگاه (با BOM تا اکسل فارسی رو درست نشون بده) */
export async function GET() {
  if (!(await currentAdminId())) return new Response("Unauthorized", { status: 401 });
  const rows = await (await db()).collection("club_members").find().sort({ id: 1 }).toArray();
  const esc = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    "phone,name,source,joined_at",
    ...rows.map((r) => [r.phone, r.name, r.source, r.created_at].map(esc).join(",")),
  ];
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="club-members-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
