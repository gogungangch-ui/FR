"use client";

import Image from "next/image";
import { useState } from "react";
import { Sheet } from "@/components/Sheet";
import { Stepper } from "@/components/Stepper";
import { priceLine, type CartLine } from "@/lib/cart";
import { baht } from "@/lib/format";
import type { MenuItem, OptionGroup } from "@/lib/types";

export function ItemSheet({ item, groups, onClose, onAdd }: {
  item: MenuItem;
  groups: OptionGroup[];
  onClose: () => void;
  onAdd: (line: CartLine) => void;
}) {
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState("");
  const [choices, setChoices] = useState<number[]>([]);
  const { price, missing } = priceLine(item, groups, choices);

  function toggle(group: OptionGroup, id: number) {
    const others = group.multiple ? choices : choices.filter((c) => !group.choices.some((g) => g.id === c));
    setChoices(choices.includes(id) && group.multiple ? choices.filter((c) => c !== id) : [...others, id]);
  }

  return (
    <Sheet title={item.name} onClose={onClose}>
      {item.image_id && <Image className="sheet-photo" src={`/img/${item.image_id}`} alt="" width={600} height={360} unoptimized />}
      <p className="sheet-price"><b>{baht(item.price)}</b>{item.description && <span>{item.description}</span>}</p>
      {groups.filter((g) => item.groups.includes(g.id)).map((g) => (
        <fieldset key={g.id} className="options">
          <legend>{g.name} <small>{g.multiple ? "เลือกได้หลายอย่าง" : "เลือก 1 อย่าง"}</small></legend>
          {g.choices.map((c) => (
            <label key={c.id} data-off={!c.available || undefined}>
              <input type={g.multiple ? "checkbox" : "radio"} name={`group-${g.id}`} checked={choices.includes(c.id)} disabled={!c.available} onChange={() => toggle(g, c.id)} />
              <span className="grow">{c.name}</span>
              <span>{!c.available ? "หมด" : c.price > 0 ? `+${baht(c.price)}` : ""}</span>
            </label>
          ))}
        </fieldset>
      ))}
      <label className="field">
        <span>หมายเหตุถึงครัว</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="เช่น ไม่ใส่ผัก แพ้ถั่ว" />
      </label>
      <div className="add-row">
        <Stepper label={item.name} value={qty} onChange={setQty} />
        <button type="button" className="btn primary grow" disabled={missing.length > 0} onClick={() => onAdd({ id: item.id, qty, choices, note: note.trim() })}>
          {missing.length > 0 ? <span>เลือก{missing[0].name}ก่อน</span> : <><span>ใส่ตะกร้า</span><b>{baht(price * qty)}</b></>}
        </button>
      </div>
    </Sheet>
  );
}
