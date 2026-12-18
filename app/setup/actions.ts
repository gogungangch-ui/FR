"use server";

import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { redirect } from "next/navigation";
import { hashPassword, startLogin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { storeImage } from "@/lib/image";
import type { Result } from "@/lib/types";

// [ชื่อ, คำอธิบาย, ราคา, รูปใน assets/sample, แนะนำ]
const SAMPLE: [string, [string, string, number, string, boolean?][]][] = [
  ["จานเดียว", [
    ["ข้าวกะเพราหมูสับไข่ดาว", "ใบกะเพราสด ไข่ดาวกรอบ", 65, "kaprao", true],
    ["ข้าวผัดกุ้ง", "กุ้งสด 4 ตัว", 80, "friedrice"],
    ["ผัดไทยกุ้งสด", "เส้นจันท์ น้ำมะขาม", 85, "padthai", true],
    ["ข้าวหมูกระเทียม", "กระเทียมเจียวกรอบ แตงกวา", 65, "garlicpork"],
    ["ผัดซีอิ๊วหมู", "เส้นใหญ่ คะน้า ไข่", 70, "padseeew"],
  ]],
  ["กับข้าว", [
    ["ต้มยำกุ้งน้ำข้น", "หม้อเล็ก ทานได้ 2 คน", 180, "tomyum", true],
    ["ไข่เจียวหมูสับ", "ทอดฟู กรอบนอก", 70, "omelette"],
    ["ผัดผักบุ้งไฟแดง", "ผัดไฟแรง กระเทียมหอม", 60, "morningglory"],
    ["แกงเขียวหวานไก่", "มะเขือเปราะ ใบโหระพา", 120, "greencurry"],
    ["ปลากะพงทอดน้ำปลา", "ทั้งตัว เสิร์ฟพร้อมยำมะม่วง", 320, "seabass", true],
  ]],
  ["ของทานเล่น", [
    ["ปีกไก่ทอดน้ำปลา", "6 ชิ้น", 95, "wings", true],
    ["ส้มตำไทย", "มะละกอสับสด ถั่วลิสงคั่ว", 55, "somtam"],
    ["ทอดมันกุ้ง", "เสิร์ฟพร้อมน้ำจิ้มบ๊วย", 120, "shrimpcake"],
    ["ปอเปี๊ยะทอด", "เสิร์ฟพร้อมน้ำจิ้มไก่", 80, "springroll"],
  ]],
  ["ของหวาน", [
    ["ข้าวเหนียวมะม่วง", "มะม่วงสุก ราดกะทิ", 100, "mangorice", true],
  ]],
  ["เครื่องดื่ม", [
    ["ชาไทยเย็น", "หวานมันกำลังดี", 40, "thaitea", true],
    ["มะนาวโซดา", "มะนาวสด ใบมินต์", 45, "limesoda"],
    ["น้ำเปล่า", "", 15, "water"],
  ]],
];

// [ชื่อกลุ่ม, เลือกได้หลายอย่าง, [ตัวเลือก, เพิ่มเงิน], รูปของเมนูที่ใช้]
const SAMPLE_OPTIONS: [string, boolean, [string, number][], string[]][] = [
  ["ขนาด", false, [["ธรรมดา", 0], ["พิเศษ", 20]], ["kaprao", "friedrice", "padthai", "garlicpork", "padseeew"]],
  ["ระดับความเผ็ด", false, [["ไม่เผ็ด", 0], ["เผ็ดน้อย", 0], ["เผ็ดกลาง", 0], ["เผ็ดมาก", 0]], ["kaprao", "tomyum", "greencurry", "somtam"]],
  ["เพิ่มเติม", true, [["ไข่ดาว", 10], ["ไข่เจียว", 15], ["ข้าวเพิ่ม", 10]], ["kaprao", "friedrice", "garlicpork"]],
  ["ความหวาน", false, [["หวานน้อย", 0], ["หวานปกติ", 0], ["หวานมาก", 0]], ["thaitea", "limesoda"]],
];

const samplePhoto = (name: string) => readFile(path.join(process.cwd(), "assets", "sample", `${name}.jpg`));

export async function setup(data: FormData): Promise<Result> {
  const shop = String(data.get("shop") ?? "").trim();
  const username = String(data.get("username") ?? "").trim().toLowerCase();
  const password = String(data.get("password") ?? "");
  const tables = Number(data.get("tables"));
  if (!shop || shop.length > 60) return { error: "ใส่ชื่อร้าน ไม่เกิน 60 ตัวอักษร" };
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return { error: "ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 3-30 ตัว" };
  if (password.length < 8) return { error: "รหัสผ่านต้องยาวอย่างน้อย 8 ตัว" };
  if (!Number.isInteger(tables) || tables < 1 || tables > 100) return { error: "จำนวนโต๊ะต้องอยู่ระหว่าง 1-100" };

  const hash = await hashPassword(password);
  const userId = await (await getDb()).tx(async (t) => {
    // มีได้แถวเดียว ถ้าตั้งค่าไปแล้วจะไม่ได้แถวกลับมา
    const created = await t.query("insert into shop (name) values ($1) on conflict do nothing returning id", [shop]);
    if (created.length === 0) return null;
    const [user] = await t.query<{ id: number }>(
      "insert into users (username, name, role, password_hash) values ($1, 'เจ้าของร้าน', 'owner', $2) returning id",
      [username, hash],
    );
    for (let n = 1; n <= tables; n++) {
      await t.query("insert into dining_tables (name, qr_token) values ($1, $2)", [`โต๊ะ ${n}`, randomBytes(12).toString("base64url")]);
    }
    if (data.get("sample")) {
      await t.query("update shop set cover_id = $1", [await storeImage(t, await samplePhoto("cover"))]);
      const itemIds = new Map<string, number>();
      for (const [sort, [category, items]] of SAMPLE.entries()) {
        const [c] = await t.query<{ id: number }>("insert into categories (name, sort) values ($1, $2) returning id", [category, sort]);
        for (const [name, description, price, photo, featured = false] of items) {
          const [item] = await t.query<{ id: number }>(
            `insert into menu_items (category_id, name, description, price_satang, image_id, is_featured)
             values ($1, $2, $3, $4, $5, $6) returning id`,
            [c.id, name, description, price * 100, await storeImage(t, await samplePhoto(photo)), featured],
          );
          itemIds.set(photo, item.id);
        }
      }
      for (const [name, multiple, choices, photos] of SAMPLE_OPTIONS) {
        const [g] = await t.query<{ id: number }>("insert into option_groups (name, is_multiple) values ($1, $2) returning id", [name, multiple]);
        for (const [sort, [choice, price]] of choices.entries()) {
          await t.query("insert into option_choices (group_id, name, price_satang, sort) values ($1, $2, $3, $4)", [g.id, choice, price * 100, sort]);
        }
        for (const photo of photos) {
          await t.query("insert into menu_item_options (menu_item_id, group_id) values ($1, $2)", [itemIds.get(photo), g.id]);
        }
      }
    }
    return user.id;
  });
  if (userId === null) return { error: "ร้านนี้ตั้งค่าไปแล้ว ไปที่หน้าเข้าสู่ระบบได้เลย" };
  await startLogin(userId);
  redirect("/admin/tables");
}
