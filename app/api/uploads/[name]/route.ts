import { loadImage } from "@/lib/images";
export async function GET(_req: Request, { params }: { params: { name: string } }) {
  const buf = await loadImage("products", params.name);
  if (!buf) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public,max-age=31536000,immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
