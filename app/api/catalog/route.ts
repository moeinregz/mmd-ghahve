import { catalog } from "@/lib/catalog";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const rows = await catalog();
  if (new URL(req.url).searchParams.get("format") !== "csv") return Response.json(rows);
  const escape = (v: unknown) =>
    '"' +
    String(v)
      .replace(/^[\s]*[=+@-]/, "'$&")
      .replace(/"/g, '""') +
    '"';
  const csv = [Object.keys(rows[0] || {}), ...rows.map((r) => Object.values(r))]
    .map((row) => row.map(escape).join(","))
    .join("\r\n");
  return new Response("\ufeff" + csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename=products.csv" },
  });
}
