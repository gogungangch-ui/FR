"use client";

import { useState } from "react";
import { baht, thaiDate } from "@/lib/format";

export interface Day {
  day: number;
  income: number;
  expense: number;
  bills: number;
}

/** ระยะเส้นแกนที่อ่านง่าย (1, 2, 5 × 10ⁿ) ให้ได้ไม่เกิน 4 ช่อง */
function tickStep(max: number): number {
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
}

export function DailyChart({ days, month }: { days: Day[]; month: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...days.flatMap((d) => [d.income, d.expense])) / 100;
  const step = tickStep(max);
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const tickText = (value: number) => (top >= 10_000 && value > 0 ? `${value / 1000}K` : value.toLocaleString("en-US"));
  const height = (satang: number) => `${(satang / 100 / top) * 100}%`;
  const shown = days.find((d) => d.day === hover);

  return (
    <figure className="chart">
      <figcaption>
        <span className="key income">รายรับ</span>
        <span className="key expense">รายจ่าย</span>
        <span>หน่วยเป็นบาท</span>
      </figcaption>
      <div className="plot" onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <div key={t} className="grid-line" style={{ bottom: `${(t / top) * 100}%` }}><span>{tickText(t)}</span></div>
        ))}
        <div className="bars" style={{ gridTemplateColumns: `repeat(${days.length}, 1fr)` }}>
          {days.map((d) => {
            const filled = d.income > 0 || d.expense > 0;
            return (
              <div
                key={d.day}
                className="slot"
                data-on={hover === d.day || undefined}
                tabIndex={filled ? 0 : undefined}
                role={filled ? "img" : undefined}
                aria-label={filled ? `วันที่ ${d.day} รายรับ ${baht(d.income)} รายจ่าย ${baht(d.expense)}` : undefined}
                onPointerEnter={() => setHover(d.day)}
                onPointerDown={() => setHover(d.day)}
                onFocus={() => setHover(d.day)}
                onBlur={() => setHover(null)}
              >
                <i className="income" style={{ height: height(d.income) }} />
                <i className="expense" style={{ height: height(d.expense) }} />
                {(d.day === 1 || d.day % 5 === 0) && <span className="day">{d.day}</span>}
              </div>
            );
          })}
        </div>
        {shown && (
          <div className="tip" style={{ left: `${Math.min(82, Math.max(18, ((shown.day - 0.5) / days.length) * 100))}%` }}>
            <p>{thaiDate(`${month}-${String(shown.day).padStart(2, "0")}`)}</p>
            <p className="key income"><b>{baht(shown.income)}</b> รายรับ</p>
            <p className="key expense"><b>{baht(shown.expense)}</b> รายจ่าย</p>
          </div>
        )}
      </div>
    </figure>
  );
}
