import { toBuffer } from "qrcode";
import { getDb } from "@/lib/db";
import { promptPayPayload } from "@/lib/promptpay";
import { sessionTotal } from "@/lib/queries";

/** รูป QR พร้อมเพย์ที่ใส่ยอดของบิลที่เปิดอยู่ของโต๊ะนี้ ยอดคิดจากฐานข้อมูล ไม่เชื่อค่าจากเบราว์เซอร์ */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = await getDb();
  const [row] = await db.query<{ session_id: number | null; promptpay: string | null }>(
    `select s.id as session_id, shop.promptpay
     from dining_tables t cross join shop
     left join table_sessions s on s.table_id = t.id and s.closed_at is null
     where t.qr_token = $1 and t.is_active`,
    [token],
  );
  if (!row?.session_id || !row.promptpay) return new Response(null, { status: 404 });
  const total = await sessionTotal(db, row.session_id);
  if (total <= 0) return new Response(null, { status: 404 });
  const png = await toBuffer(promptPayPayload(row.promptpay, total), { width: 480, margin: 3, errorCorrectionLevel: "M" });
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "no-store" },
  });
}
