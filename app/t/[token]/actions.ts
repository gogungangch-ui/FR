"use server";

import { getDb } from "@/lib/db";
import type { Result } from "@/lib/types";

export interface OrderLine {
  id: number;
  /** ราคาต่อจานที่ลูกค้าเห็น รวมตัวเลือกแล้ว ใช้เทียบกับราคาปัจจุบัน */
  price: number;
  qty: number;
  choices: number[];
  note: string;
}

const MAX_INT = 2 ** 31 - 1;
const isInt = (n: unknown, min: number, max: number) => Number.isInteger(n) && Number(n) >= min && Number(n) <= max;

function validLines(lines: unknown): lines is OrderLine[] {
  return (
    Array.isArray(lines) && lines.length > 0 && lines.length <= 50 &&
    lines.every((l) => l && isInt(l.id, 1, MAX_INT) && isInt(l.price, 0, MAX_INT) && isInt(l.qty, 1, 50) &&
      typeof l.note === "string" && l.note.length <= 200 &&
      Array.isArray(l.choices) && l.choices.length <= 50 && l.choices.every((c: unknown) => isInt(c, 1, MAX_INT)) &&
      new Set(l.choices).size === l.choices.length)
  );
}

interface Choice {
  item_id: number;
  group_id: number;
  group_name: string;
  multiple: boolean;
  id: number;
  name: string;
  price: number;
  available: boolean;
}

export async function placeOrder(token: string, sessionId: number, clientKey: string, lines: OrderLine[]): Promise<Result> {
  if (typeof token !== "string" || !isInt(sessionId, 1, MAX_INT) || !/^[0-9a-f-]{36}$/.test(String(clientKey)) || !validLines(lines)) {
    return { error: "รายการสั่งไม่ถูกต้อง กรุณาลองใหม่" };
  }
  const db = await getDb();
  return db.tx(async (t) => {
    // ล็อกรอบของโต๊ะไว้ ออเดอร์จะได้ไม่แทรกเข้ามาระหว่างปิดบิล
    const [session] = await t.query(
      `select s.id from table_sessions s join dining_tables d on d.id = s.table_id
       where d.qr_token = $1 and d.is_active and s.id = $2 and s.closed_at is null for update of s`,
      [token, sessionId],
    );
    if (!session) return { error: "โต๊ะนี้ปิดบิลไปแล้วหรือยังไม่เปิด กรุณาแจ้งพนักงาน" };

    const sent = await t.query("select 1 from orders where client_key = $1", [clientKey]);
    if (sent.length > 0) return { ok: "ส่งออเดอร์แล้ว" };

    const ids = lines.map((l) => l.id);
    const items = await t.query<{ id: number; name: string; price: number; is_available: boolean }>(
      `select id, name, price_satang as price, is_available from menu_items
       where id = any($1::int[]) and not is_archived`,
      [ids],
    );
    const choices = await t.query<Choice>(
      `select o.menu_item_id as item_id, g.id as group_id, g.name as group_name, g.is_multiple as multiple,
         c.id, c.name, c.price_satang as price, c.is_available as available
       from menu_item_options o join option_groups g on g.id = o.group_id join option_choices c on c.group_id = g.id
       where o.menu_item_id = any($1::int[]) order by g.id, c.sort, c.id`,
      [ids],
    );

    const ready: { id: number; name: string; price: number; options: string; line: OrderLine }[] = [];
    const gone = new Set<string>();
    let repriced = false;
    for (const line of lines) {
      const item = items.find((i) => i.id === line.id);
      if (!item?.is_available) {
        gone.add(item?.name ?? "เมนูที่ถูกลบ");
        continue;
      }
      const offered = choices.filter((c) => c.item_id === item.id);
      const picked = offered.filter((c) => line.choices.includes(c.id));
      if (picked.length !== line.choices.length) {
        return { error: `ตัวเลือกของ ${item.name} มีการเปลี่ยนแปลง กรุณาเอาออกแล้วเลือกใหม่` };
      }
      for (const group of new Map(offered.map((c) => [c.group_id, c])).values()) {
        const count = picked.filter((c) => c.group_id === group.group_id).length;
        if (!group.multiple && count !== 1) return { error: `กรุณาเลือก "${group.group_name}" ของ ${item.name}` };
      }
      picked.filter((c) => !c.available).forEach((c) => gone.add(`${c.name} (${item.name})`));
      const price = item.price + picked.reduce((sum, c) => sum + c.price, 0);
      if (price !== line.price) repriced = true;
      ready.push({ id: item.id, name: item.name, price, options: picked.map((c) => c.name).join(", "), line });
    }
    if (gone.size > 0) return { error: `หมดแล้ว: ${[...gone].join(", ")} กรุณาเอาออกจากตะกร้า` };
    if (repriced) return { error: "มีเมนูที่ราคาเปลี่ยน กรุณาดูยอดในตะกร้าอีกครั้งแล้วกดสั่ง" };

    const [order] = await t.query<{ id: number }>(
      "insert into orders (session_id, client_key) values ($1, $2) returning id",
      [sessionId, clientKey],
    );
    for (const r of ready) {
      await t.query(
        `insert into order_items (order_id, menu_item_id, name, options, price_satang, qty, note)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [order.id, r.id, r.name, r.options, r.price, r.line.qty, r.line.note.trim()],
      );
    }
    // สั่งเพิ่มแปลว่ายังไม่เช็คบิล
    await t.query("update table_sessions set bill_requested_at = null where id = $1", [sessionId]);
    return { ok: "ส่งออเดอร์แล้ว" };
  });
}

/** เรียกหรือยกเลิกการเรียกเช็คบิล */
export async function requestBill(token: string, sessionId: number, wanted: boolean): Promise<Result> {
  if (typeof token !== "string" || !isInt(sessionId, 1, MAX_INT)) return { error: "กรุณาลองใหม่" };
  const rows = await (await getDb()).query(
    `update table_sessions s
     set bill_requested_at = case when $3::boolean then coalesce(s.bill_requested_at, now()) end
     from dining_tables d
     where d.id = s.table_id and d.qr_token = $1 and s.id = $2 and s.closed_at is null
       and exists (select 1 from orders o join order_items i on i.order_id = o.id
                   where o.session_id = s.id and not i.is_cancelled)
     returning s.id`,
    [token, sessionId, wanted === true],
  );
  return rows.length > 0 ? {} : { error: "โต๊ะนี้ยังไม่มีรายการให้เช็คบิล หรือปิดบิลไปแล้ว" };
}
