"use client";

import { useEffect, useRef, useState } from "react";
import type { OptionGroup } from "@/lib/types";

interface Row {
  key: number;
  id: number;
  name: string;
  price: string;
}
const blank = (key: number): Row => ({ key, id: 0, name: "", price: "" });

export function ChoiceRows({ choices = [] }: { choices?: OptionGroup["choices"] }) {
  const start = (): Row[] =>
    choices.length > 0
      ? choices.map((c) => ({ key: c.id, id: c.id, name: c.name, price: c.price > 0 ? String(c.price / 100) : "" }))
      : [blank(-1), blank(-2)];
  const [rows, setRows] = useState(start);
  const nextKey = useRef(-3);
  const box = useRef<HTMLDivElement>(null);

  // ฟอร์มเพิ่มกลุ่มจะถูกล้างหลังบันทึก ต้องคืนจำนวนแถวด้วย
  useEffect(() => {
    const form = box.current!.closest("form")!;
    const reset = () => setRows([blank(nextKey.current--), blank(nextKey.current--)]);
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, []);

  const change = (key: number, part: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...part } : r)));

  return (
    <div className="choice-rows" ref={box}>
      {rows.map((r, index) => (
        <div key={r.key} className="row">
          <input type="hidden" name="choice_id" value={r.id} />
          <label className="field grow"><span>ตัวเลือกที่ {index + 1}</span>
            <input name="choice_name" value={r.name} onChange={(e) => change(r.key, { name: e.target.value })} required maxLength={40} placeholder="เช่น เพิ่มไข่ดาว" />
          </label>
          <label className="field"><span>เพิ่มเงิน (บาท)</span>
            <input name="choice_price" value={r.price} onChange={(e) => change(r.key, { price: e.target.value })} inputMode="decimal" placeholder="0" />
          </label>
          <button type="button" className="icon-btn" aria-label={`ลบตัวเลือกที่ ${index + 1}`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((x) => x.key !== r.key))}>✕</button>
        </div>
      ))}
      <button type="button" className="btn small" disabled={rows.length >= 20} onClick={() => setRows([...rows, blank(nextKey.current--)])}>เพิ่มตัวเลือก</button>
    </div>
  );
}
