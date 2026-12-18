import { getDb } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response(null, { status: 404 });
  const [image] = await (await getDb()).query<{ mime: string; data: Uint8Array<ArrayBuffer> }>(
    "select mime, data from images where id = $1",
    [id],
  );
  if (!image) return new Response(null, { status: 404 });
  return new Response(image.data, {
    headers: { "Content-Type": image.mime, "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
