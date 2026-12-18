import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { ImageField } from "@/components/ImageField";
import { requireOwner } from "@/lib/auth";
import { baht } from "@/lib/format";
import { menu } from "@/lib/queries";
import type { Category, MenuItem } from "@/lib/types";
import { addCategory, removeItem, renameCategory, saveItem } from "../actions";

export const metadata: Metadata = { title: "เมนู" };

function ItemFields({ item, categories, category }: { item?: MenuItem; categories: Category[]; category: number }) {
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <label className="field grow"><span>ชื่อเมนู</span><input name="name" defaultValue={item?.name} required maxLength={80} /></label>
      <label className="field"><span>ราคา (บาท)</span><input name="price" inputMode="decimal" defaultValue={item ? item.price / 100 : undefined} required /></label>
      {item ? (
        <label className="field"><span>หมวด</span>
          <select name="category" defaultValue={category}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </label>
      ) : <input type="hidden" name="category" value={category} />}
      <label className="field grow"><span>คำอธิบาย (ไม่ใส่ก็ได้)</span><input name="description" defaultValue={item?.description} maxLength={200} /></label>
      <ImageField />
      <label className="check"><input type="checkbox" name="featured" defaultChecked={item?.featured} /> แสดงในเมนูแนะนำ</label>
      <button className="btn primary">{item ? "บันทึก" : "เพิ่มเมนู"}</button>
    </>
  );
}

export default async function MenuPage() {
  await requireOwner();
  const { categories, items, groups } = await menu();
  return (
    <>
      <div className="page-head"><h1>เมนู</h1><Link className="btn" href="/admin/options">ตัวเลือกของเมนู</Link></div>
      {categories.map((c) => (
        <section key={c.id} className="panel">
          <h2>{c.name}</h2>
          <ul className="item-list">
            {items.filter((i) => i.category_id === c.id).map((i) => (
              <li key={i.id}>
                <details>
                  <summary>
                    {i.image_id && <Image src={`/img/${i.image_id}`} alt="" width={44} height={44} unoptimized />}
                    <span className="grow">{i.name}{i.featured && <small> แนะนำ</small>}{!i.available && <small className="bad"> หมด</small>}</span>
                    <b>{baht(i.price)}</b>
                    <span className="edit">แก้ไข</span>
                  </summary>
                  <ActionForm action={saveItem} className="form-row"><ItemFields item={i} categories={categories} category={c.id} /></ActionForm>
                  <p className="hint">
                    ตัวเลือก: {groups.filter((g) => i.groups.includes(g.id)).map((g) => g.name).join(", ") || "ไม่มี"} · <Link href="/admin/options">แก้ตัวเลือก</Link>
                  </p>
                  <ActionForm action={removeItem} confirm={`ลบ "${i.name}" ออกจากเมนู? ยอดขายเก่ายังอยู่`}>
                    <input type="hidden" name="id" value={i.id} />
                    <button className="btn small">ลบเมนูนี้</button>
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
          <details className="adder">
            <summary>เพิ่มเมนูใน{c.name}</summary>
            <ActionForm action={saveItem} clear className="form-row"><ItemFields categories={categories} category={c.id} /></ActionForm>
          </details>
          <details className="adder">
            <summary>เปลี่ยนชื่อหมวด</summary>
            <ActionForm action={renameCategory} className="form-row">
              <input type="hidden" name="id" value={c.id} />
              <label className="field grow"><span>ชื่อหมวด</span><input name="name" defaultValue={c.name} required maxLength={40} /></label>
              <button className="btn primary">บันทึก</button>
            </ActionForm>
          </details>
        </section>
      ))}
      <section className="panel">
        <h2>เพิ่มหมวด</h2>
        <ActionForm action={addCategory} clear className="form-row">
          <label className="field grow"><span>ชื่อหมวด</span><input name="name" required maxLength={40} placeholder="เช่น ของหวาน" /></label>
          <button className="btn primary">เพิ่มหมวด</button>
        </ActionForm>
      </section>
    </>
  );
}
