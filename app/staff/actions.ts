"use server";

import { requireUser } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { baht } from "@/lib/format";
import { sessionTotal } from "@/lib/queries";
import type { OrderStatus, PaymentMethod, Result } from "@/lib/types";

export async function openTable(tableId: number): Promise<Result> {
  await requireUser();
  const rows = await (await getDb()).query(
    `insert into table_sessions (table_id)
     select id from dining_tables where id = $1 and is_active
     on conflict (table_id) where closed_at is null do nothing returning id`,
    [tableId],
  );
  return rows.length > 0 ? {} : { error: "โต๊ะนี้เปิดอยู่แล้ว" };
}

export async function setOrderStatus(orderId: number, status: Exclude<OrderStatus, "cancelled">): Promise<Result> {
  await requireUser();
  if (!["received", "cooking", "served"].includes(status)) return { error: "สถานะไม่ถูกต้อง" };
  return (await getDb()).tx(async (t) => {
    const rows = await t.query(
      `update orders o set status = $2 from table_sessions s
       where o.id = $1 and s.id = o.session_id and s.closed_at is null and o.status <> 'cancelled' returning o.id`,
      [orderId, status],
    );
    if (rows.length === 0) return { error: "ออเดอร์นี้ถูกยกเลิกหรือปิดบิลไปแล้ว" };
    await t.query("update order_items set is_served = $2 where order_id = $1 and not is_cancelled", [orderId, status === "served"]);
    return {};
  });
}

/** แก้หนึ่งจาน แล้วปรับสถานะของทั้งออเดอร์ให้ตรงกับจานที่เหลือ */
async function changeItem(itemId: number, change: "is_cancelled = true" | "is_served = true" | "is_served = false"): Promise<Result> {
  await requireUser();
  return (await getDb()).tx(async (t) => {
    // ล็อกรอบของโต๊ะก่อน ยอดจะได้ไม่เปลี่ยนระหว่างปิดบิล
    const [row] = await t.query<{ order_id: number }>(
      `select o.id as order_id from order_items i
       join orders o on o.id = i.order_id join table_sessions s on s.id = o.session_id
       where i.id = $1 and not i.is_cancelled and s.closed_at is null for update of s`,
      [itemId],
    );
    if (!row) return { error: "รายการนี้ถูกยกเลิกหรือปิดบิลไปแล้ว" };
    await t.query(`update order_items set ${change} where id = $1`, [itemId]);
    await t.query(
      `update orders set status = case
         when not exists (select 1 from order_items where order_id = $1 and not is_cancelled) then 'cancelled'
         when not exists (select 1 from order_items where order_id = $1 and not is_cancelled and not is_served) then 'served'
         when status = 'served' then 'cooking'
         else status end
       where id = $1`,
      [row.order_id],
    );
    return {};
  });
}

export async function cancelItem(itemId: number): Promise<Result> {
  return changeItem(itemId, "is_cancelled = true");
}

export async function serveItem(itemId: number, served: boolean): Promise<Result> {
  return changeItem(itemId, served ? "is_served = true" : "is_served = false");
}

/** method เป็น null = ยกเลิกโต๊ะที่ยังไม่มียอด */
export async function closeTable(sessionId: number, method: PaymentMethod | null, expected: number): Promise<Result> {
  const user = await requireUser();
  if (method !== null && method !== "cash" && method !== "transfer") return { error: "วิธีชำระเงินไม่ถูกต้อง" };
  return (await getDb()).tx(async (t) => {
    const [session] = await t.query(
      "select id from table_sessions where id = $1 and closed_at is null for update",
      [sessionId],
    );
    if (!session) return { error: "บิลนี้ปิดไปแล้ว" };
    const total = await sessionTotal(t, sessionId);
    if (total !== expected) return { error: `ยอดเปลี่ยนเป็น ${baht(total)} ตรวจรายการอีกครั้งก่อนรับเงิน` };
    if (method === null && total > 0) return { error: "โต๊ะนี้มียอดค้างอยู่ ต้องรับเงินหรือยกเลิกรายการก่อน" };
    await t.query(
      `update order_items set is_served = true
       where not is_cancelled and order_id in (select id from orders where session_id = $1)`,
      [sessionId],
    );
    await t.query(
      "update orders set status = 'served' where session_id = $1 and status in ('received', 'cooking')",
      [sessionId],
    );
    await t.query(
      "update table_sessions set closed_at = now(), closed_by = $2, payment_method = $3, total_satang = $4 where id = $1",
      [sessionId, user.id, total > 0 ? method : null, total],
    );
    return {};
  });
}

export async function setAvailable(itemId: number, available: boolean): Promise<Result> {
  await requireUser();
  await (await getDb()).query("update menu_items set is_available = $2 where id = $1", [itemId, available === true]);
  return {};
}

export async function setChoiceAvailable(choiceId: number, available: boolean): Promise<Result> {
  await requireUser();
  await (await getDb()).query("update option_choices set is_available = $2 where id = $1", [choiceId, available === true]);
  return {};
}
