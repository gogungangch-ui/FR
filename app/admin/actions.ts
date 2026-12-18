"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { hashPassword, requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { parseBaht } from "@/lib/format";
import { readImage, storeImage } from "@/lib/image";
import { checkPromptPay } from "@/lib/promptpay";
import type { Result } from "@/lib/types";

const text = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const id = (data: FormData) => Number(data.get("id"));

async function owner() {
  const user = await requireOwner();
  return { user, db: await getDb() };
}
function saved(message = "บันทึกแล้ว"): Result {
  revalidatePath("/admin", "layout");
  return { ok: message };
}

// ---------- เมนู ----------

export async function addCategory(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  if (!name || name.length > 40) return { error: "ใส่ชื่อหมวด ไม่เกิน 40 ตัวอักษร" };
  await db.query("insert into categories (name, sort) select $1, coalesce(max(sort), -1) + 1 from categories", [name]);
  return saved("เพิ่มหมวดแล้ว");
}

export async function renameCategory(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  if (!name || name.length > 40) return { error: "ใส่ชื่อหมวด ไม่เกิน 40 ตัวอักษร" };
  await db.query("update categories set name = $2 where id = $1", [id(data), name]);
  return saved();
}

export async function saveItem(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  const description = text(data, "description");
  const price = parseBaht(data.get("price"));
  const category = Number(data.get("category"));
  if (!name || name.length > 80) return { error: "ใส่ชื่อเมนู ไม่เกิน 80 ตัวอักษร" };
  if (description.length > 200) return { error: "คำอธิบายยาวเกิน 200 ตัวอักษร" };
  if (price === null) return { error: "ราคาไม่ถูกต้อง ใส่เป็นตัวเลข เช่น 65 หรือ 65.50" };

  const image = await readImage(data.get("image"));
  if (image && "error" in image) return image;
  const featured = data.get("featured") === "on";
  const itemId = data.get("id") ? id(data) : null;
  await db.tx(async (t) => {
    const imageId = image && (await storeImage(t, image.bytes));
    if (itemId === null) {
      await t.query(
        `insert into menu_items (category_id, name, description, price_satang, image_id, is_featured)
         values ($1, $2, $3, $4, $5, $6)`,
        [category, name, description, price, imageId, featured],
      );
      return;
    }
    const [old] = await t.query<{ image_id: string | null }>("select image_id from menu_items where id = $1", [itemId]);
    await t.query(
      `update menu_items set category_id = $2, name = $3, description = $4, price_satang = $5,
         image_id = coalesce($6::uuid, image_id), is_featured = $7 where id = $1`,
      [itemId, category, name, description, price, imageId, featured],
    );
    if (imageId && old?.image_id) await t.query("delete from images where id = $1", [old.image_id]);
  });
  return saved(itemId === null ? "เพิ่มเมนูแล้ว" : "บันทึกแล้ว");
}

/** เก็บแถวไว้เพราะบิลเก่าอ้างถึง แค่ไม่แสดงในเมนู */
export async function removeItem(data: FormData): Promise<Result> {
  const { db } = await owner();
  await db.query("update menu_items set is_archived = true where id = $1", [id(data)]);
  return saved("ลบเมนูแล้ว");
}

// ---------- ตัวเลือกของเมนู ----------

export async function saveGroup(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  if (!name || name.length > 40) return { error: "ใส่ชื่อกลุ่มตัวเลือก ไม่เกิน 40 ตัวอักษร" };
  const ids = data.getAll("choice_id").map(Number);
  const names = data.getAll("choice_name").map((v) => String(v).trim());
  const prices = data.getAll("choice_price").map((v) => (String(v).trim() === "" ? 0 : parseBaht(v)));
  const multiple = data.get("multiple") === "many";
  if (names.length < (multiple ? 1 : 2)) return { error: multiple ? "ใส่ตัวเลือกอย่างน้อย 1 อย่าง" : "แบบต้องเลือก 1 อย่าง ต้องมีตัวเลือกอย่างน้อย 2 อย่าง" };
  if (names.length > 20) return { error: "ใส่ตัวเลือกได้ไม่เกิน 20 อย่างต่อกลุ่ม" };
  if (names.some((n) => !n || n.length > 40)) return { error: "ใส่ชื่อตัวเลือกให้ครบ ไม่เกิน 40 ตัวอักษร" };
  if (prices.some((p) => p === null)) return { error: "ราคาเพิ่มไม่ถูกต้อง ใส่เป็นตัวเลข เช่น 10 หรือเว้นว่าง" };

  const groupId = data.get("id") ? id(data) : null;
  await db.tx(async (t) => {
    const [group] = groupId === null
      ? await t.query<{ id: number }>("insert into option_groups (name, is_multiple) values ($1, $2) returning id", [name, multiple])
      : await t.query<{ id: number }>("update option_groups set name = $2, is_multiple = $3 where id = $1 returning id", [groupId, name, multiple]);
    // แก้แถวเดิมแทนการลบสร้างใหม่ ตะกร้าที่ลูกค้าเลือกค้างไว้จะได้ยังใช้ได้
    await t.query("delete from option_choices where group_id = $1 and not (id = any($2::int[]))", [group.id, ids.filter((n) => n > 0)]);
    for (const [sort, choice] of names.entries()) {
      if (ids[sort] > 0) {
        await t.query("update option_choices set name = $3, price_satang = $4, sort = $5 where id = $1 and group_id = $2", [ids[sort], group.id, choice, prices[sort], sort]);
      } else {
        await t.query("insert into option_choices (group_id, name, price_satang, sort) values ($1, $2, $3, $4)", [group.id, choice, prices[sort], sort]);
      }
    }
    await t.query("delete from menu_item_options where group_id = $1", [group.id]);
    await t.query(
      "insert into menu_item_options (menu_item_id, group_id) select id, $1::int from menu_items where id = any($2::int[])",
      [group.id, data.getAll("item").map(Number)],
    );
  });
  return saved(groupId === null ? "เพิ่มตัวเลือกแล้ว" : "บันทึกแล้ว");
}

export async function removeGroup(data: FormData): Promise<Result> {
  const { db } = await owner();
  await db.query("delete from option_groups where id = $1", [id(data)]);
  return saved("ลบตัวเลือกแล้ว");
}

// ---------- โต๊ะ ----------

const newToken = () => randomBytes(12).toString("base64url");

export async function addTable(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  if (!name || name.length > 20) return { error: "ใส่ชื่อโต๊ะ ไม่เกิน 20 ตัวอักษร" };
  await db.query("insert into dining_tables (name, qr_token) values ($1, $2)", [name, newToken()]);
  return saved("เพิ่มโต๊ะแล้ว");
}

export async function resetQr(data: FormData): Promise<Result> {
  const { db } = await owner();
  await db.query("update dining_tables set qr_token = $2 where id = $1", [id(data), newToken()]);
  return saved("เปลี่ยน QR แล้ว อย่าลืมพิมพ์ใบใหม่");
}

export async function removeTable(data: FormData): Promise<Result> {
  const { db } = await owner();
  const rows = await db.query(
    `update dining_tables t set is_active = false where id = $1
     and not exists (select 1 from table_sessions s where s.table_id = t.id and s.closed_at is null) returning id`,
    [id(data)],
  );
  return rows.length > 0 ? saved("ลบโต๊ะแล้ว") : { error: "โต๊ะนี้ยังเปิดอยู่ ปิดบิลก่อนแล้วค่อยลบ" };
}

// ---------- รายจ่าย ----------

export async function addExpense(data: FormData): Promise<Result> {
  const { db, user } = await owner();
  const amount = parseBaht(data.get("amount"));
  const category = text(data, "category");
  const description = text(data, "description");
  const date = text(data, "date");
  if (!amount) return { error: "จำนวนเงินไม่ถูกต้อง ใส่เป็นตัวเลขมากกว่า 0" };
  if (!EXPENSE_CATEGORIES.includes(category)) return { error: "เลือกหมวดรายจ่าย" };
  if (!/^20\d\d-\d\d-\d\d$/.test(date) || Number.isNaN(Date.parse(date))) return { error: "วันที่ไม่ถูกต้อง" };
  if (description.length > 200) return { error: "รายละเอียดยาวเกิน 200 ตัวอักษร" };
  await db.query(
    "insert into expenses (spent_on, category, description, amount_satang, created_by) values ($1, $2, $3, $4, $5)",
    [date, category, description, amount, user.id],
  );
  return saved("บันทึกรายจ่ายแล้ว");
}

export async function removeExpense(data: FormData): Promise<Result> {
  const { db } = await owner();
  await db.query("delete from expenses where id = $1", [id(data)]);
  return saved("ลบแล้ว");
}

// ---------- ตั้งค่า ----------

export async function renameShop(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  if (!name || name.length > 60) return { error: "ใส่ชื่อร้าน ไม่เกิน 60 ตัวอักษร" };
  await db.query("update shop set name = $1", [name]);
  return saved();
}

export async function saveCover(data: FormData): Promise<Result> {
  const { db } = await owner();
  const image = await readImage(data.get("image"));
  if (!image) return { error: "เลือกรูปก่อนบันทึก" };
  if ("error" in image) return image;
  await db.tx(async (t) => {
    const [old] = await t.query<{ cover_id: string | null }>("select cover_id from shop");
    await t.query("update shop set cover_id = $1", [await storeImage(t, image.bytes)]);
    if (old.cover_id) await t.query("delete from images where id = $1", [old.cover_id]);
  });
  return saved("เปลี่ยนภาพปกแล้ว");
}

/** เว้นว่าง = เลิกใช้เลขพร้อมเพย์ */
export async function savePromptPay(data: FormData): Promise<Result> {
  const { db } = await owner();
  const input = text(data, "promptpay");
  if (!input) {
    await db.query("update shop set promptpay = null");
    return saved("ลบเลขพร้อมเพย์แล้ว");
  }
  const checked = checkPromptPay(input);
  if ("error" in checked) return checked;
  await db.query("update shop set promptpay = $1", [checked.id]);
  return saved("บันทึกแล้ว ลองสแกน QR ด้านล่างเพื่อตรวจชื่อบัญชี");
}

export async function savePayQr(data: FormData): Promise<Result> {
  const { db } = await owner();
  const image = await readImage(data.get("image"));
  if (!image) return { error: "เลือกรูปก่อนบันทึก" };
  if ("error" in image) return image;
  await db.tx(async (t) => {
    const [old] = await t.query<{ pay_qr_id: string | null }>("select pay_qr_id from shop");
    await t.query("update shop set pay_qr_id = $1", [await storeImage(t, image.bytes)]);
    if (old.pay_qr_id) await t.query("delete from images where id = $1", [old.pay_qr_id]);
  });
  return saved("บันทึกรูป QR แล้ว");
}

export async function removePayQr(): Promise<Result> {
  const { db } = await owner();
  await db.tx(async (t) => {
    const [old] = await t.query<{ pay_qr_id: string | null }>("select pay_qr_id from shop");
    await t.query("update shop set pay_qr_id = null");
    if (old.pay_qr_id) await t.query("delete from images where id = $1", [old.pay_qr_id]);
  });
  return saved("ลบรูป QR แล้ว");
}

export async function addStaff(data: FormData): Promise<Result> {
  const { db } = await owner();
  const name = text(data, "name");
  const username = text(data, "username").toLowerCase();
  const password = String(data.get("password") ?? "");
  if (!name || name.length > 40) return { error: "ใส่ชื่อพนักงาน ไม่เกิน 40 ตัวอักษร" };
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return { error: "ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 3-30 ตัว" };
  if (password.length < 8) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัว" };
  const rows = await db.query(
    `insert into users (username, name, role, password_hash) values ($1, $2, 'staff', $3)
     on conflict (username) do nothing returning id`,
    [username, name, await hashPassword(password)],
  );
  return rows.length > 0 ? saved("เพิ่มพนักงานแล้ว") : { error: "ชื่อผู้ใช้นี้มีแล้ว" };
}

/** พนักงานที่ถูกเปลี่ยนรหัสจะหลุดจากทุกเครื่อง */
export async function setPassword(data: FormData): Promise<Result> {
  const { db, user } = await owner();
  const password = String(data.get("password") ?? "");
  if (password.length < 8) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัว" };
  await db.query("update users set password_hash = $2 where id = $1", [id(data), await hashPassword(password)]);
  if (id(data) !== user.id) await db.query("delete from logins where user_id = $1", [id(data)]);
  return saved("เปลี่ยนรหัสแล้ว");
}

export async function removeStaff(data: FormData): Promise<Result> {
  const { db } = await owner();
  await db.query("delete from users where id = $1 and role = 'staff'", [id(data)]);
  return saved("ลบพนักงานแล้ว");
}
