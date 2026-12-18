import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "@/components/ActionForm";
import { requireOwner } from "@/lib/auth";
import { baht } from "@/lib/format";
import { menu } from "@/lib/queries";
import type { Category, MenuItem, OptionGroup } from "@/lib/types";
import { removeGroup, saveGroup } from "../actions";
import { ChoiceRows } from "./ChoiceRows";

export const metadata: Metadata = { title: "ตัวเลือกของเมนู" };

function GroupFields({ group, categories, items }: { group?: OptionGroup; categories: Category[]; items: MenuItem[] }) {
  return (
    <div className="group-form">
      {group && <input type="hidden" name="id" value={group.id} />}
      <div className="row">
        <label className="field grow"><span>ชื่อกลุ่ม</span><input name="name" defaultValue={group?.name} required maxLength={40} placeholder="เช่น ระดับความเผ็ด" /></label>
        <label className="field"><span>ลูกค้าเลือกแบบไหน</span>
          <select name="multiple" defaultValue={group?.multiple ? "many" : "one"}>
            <option value="one">ต้องเลือก 1 อย่าง</option>
            <option value="many">เลือกได้หลายอย่าง หรือไม่เลือก</option>
          </select>
        </label>
      </div>
      <ChoiceRows key={group?.choices.map((c) => c.id).join()} choices={group?.choices} />
      <div className="use-in">
        <h3>ใช้กับเมนูไหน</h3>
        {categories.map((c) => (
          <div key={c.id}>
            <p>{c.name}</p>
            {items.filter((i) => i.category_id === c.id).map((i) => (
              <label key={i.id} className="check"><input type="checkbox" name="item" value={i.id} defaultChecked={group ? i.groups.includes(group.id) : false} /> {i.name}</label>
            ))}
          </div>
        ))}
      </div>
      <button className="btn primary">{group ? "บันทึก" : "เพิ่มกลุ่มตัวเลือก"}</button>
    </div>
  );
}

export default async function OptionsPage() {
  await requireOwner();
  const { categories, items, groups } = await menu();
  return (
    <>
      <div className="page-head"><h1>ตัวเลือกของเมนู</h1><Link className="btn" href="/admin/menu">กลับไปหน้าเมนู</Link></div>
      <p className="hint">หนึ่งกลุ่มใช้ร่วมกันได้หลายเมนู เช่น ระดับความเผ็ด แก้ที่เดียวเปลี่ยนทุกจาน</p>
      {groups.length > 0 && (
        <section className="panel">
          <ul className="item-list">
            {groups.map((g) => (
              <li key={g.id}>
                <details>
                  <summary>
                    <span className="grow">
                      {g.name} <small>{g.multiple ? "เลือกได้หลายอย่าง" : "ต้องเลือก 1 อย่าง"} · ใช้กับ {items.filter((i) => i.groups.includes(g.id)).length} เมนู</small>
                      <small className="choice-list">{g.choices.map((c) => (c.price > 0 ? `${c.name} +${baht(c.price)}` : c.name)).join(", ")}</small>
                    </span>
                    <span className="edit">แก้ไข</span>
                  </summary>
                  <ActionForm action={saveGroup}><GroupFields group={g} categories={categories} items={items} /></ActionForm>
                  <ActionForm action={removeGroup} confirm={`ลบตัวเลือก "${g.name}" ออกจากทุกเมนู?`}>
                    <input type="hidden" name="id" value={g.id} /><button className="btn small">ลบกลุ่มนี้</button>
                  </ActionForm>
                </details>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="panel">
        <h2>เพิ่มกลุ่มตัวเลือก</h2>
        <ActionForm action={saveGroup} clear><GroupFields categories={categories} items={items} /></ActionForm>
      </section>
    </>
  );
}
