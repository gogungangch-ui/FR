"use client";

import { useEffect, useRef, useState } from "react";
import { TableBills } from "@/components/TableBills";
import { chime } from "@/lib/alerts";
import { baht, minutesSince } from "@/lib/format";
import type { StaffOrder, StaffState } from "@/lib/types";
import { usePoll } from "@/lib/use-poll";
import { useRun } from "@/lib/use-run";
import { cancelItem, openTable, serveItem, setAvailable, setChoiceAvailable, setOrderStatus } from "./actions";

const COLUMNS = [
  { status: "received", title: "รับแล้ว", next: "cooking", action: "เริ่มทำ", back: null },
  { status: "cooking", title: "กำลังทำ", next: "served", action: "เสิร์ฟครบแล้ว", back: "received" },
  { status: "served", title: "เสิร์ฟแล้ว", next: null, action: "", back: "cooking" },
] as const;

const TABS = { orders: "ออเดอร์", tables: "โต๊ะ", stock: "ของหมด" };

export function Board({ initial }: { initial: StaffState }) {
  const { data, offline, refresh } = usePoll("/api/staff", 3000, initial, true);
  const [tab, setTab] = useState<keyof typeof TABS>("orders");
  const [billId, setBillId] = useState<number | null>(null);
  const { error, busy, run } = useRun(refresh);

  const newest = Math.max(0, ...data.orders.map((o) => o.id));
  const heard = useRef(newest);
  useEffect(() => {
    if (newest > heard.current) chime("order");
    heard.current = Math.max(heard.current, newest);
  }, [newest]);

  const waiting = data.orders.filter((o) => o.status === "received").length;
  const calling = data.tables.filter((t) => t.bill_at !== null).length;

  return (
    <main className="board">
      <div className="board-bar">
        <div className="tabs" role="group" aria-label="มุมมอง">
          {Object.entries(TABS).map(([key, label]) => (
            <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key as keyof typeof TABS)}>
              <span>{label}{key === "orders" && waiting > 0 ? ` (${waiting})` : key === "tables" && calling > 0 ? ` (${calling})` : ""}</span>
            </button>
          ))}
        </div>
      </div>
      {offline && <p className="notice warn" role="status">เชื่อมต่อไม่ได้ ออเดอร์ใหม่จะยังไม่ขึ้นจนกว่าอินเทอร์เน็ตจะกลับมา</p>}
      {error && <p className="notice warn" role="alert">{error}</p>}

      <TableBills data={data} refresh={refresh} openId={billId} onOpen={setBillId} />

      {tab === "orders" && (
        <div className="columns">
          {COLUMNS.map((column) => {
            const orders = data.orders.filter((o) => o.status === column.status);
            if (column.status === "served") orders.reverse();
            return (
              <section key={column.status} aria-label={column.title}>
                <h2>{column.title} <small>{orders.length}</small></h2>
                {orders.length === 0 && <p className="empty">{column.status === "received" ? "ยังไม่มีออเดอร์ใหม่" : "ไม่มีรายการ"}</p>}
                {orders.map((order) => (
                  <Ticket key={order.id} order={order} now={data.now} busy={busy}
                    onServe={(id, served) => run(() => serveItem(id, served))}
                    onCancel={(id, name) => window.confirm(`ยกเลิก "${name}" ของ${order.table}?`) && run(() => cancelItem(id))}>
                    {column.back && (
                      <button type="button" className="btn small" disabled={busy} onClick={() => run(() => setOrderStatus(order.id, column.back))}>ย้อนกลับ</button>
                    )}
                    {column.next && (
                      <button type="button" className="btn primary grow" disabled={busy} onClick={() => run(() => setOrderStatus(order.id, column.next))}>{column.action}</button>
                    )}
                  </Ticket>
                ))}
              </section>
            );
          })}
        </div>
      )}

      {tab === "tables" && (
        <ul className="table-grid">
          {data.tables.length === 0 && <li className="empty">ยังไม่มีโต๊ะ เพิ่มได้ที่หน้าโต๊ะและ QR</li>}
          {data.tables.map((t) => (
            <li key={t.id} data-open={t.session_id !== null || undefined} data-calling={t.bill_at !== null || undefined}>
              <h3>{t.name}</h3>
              {t.session_id === null ? (
                <>
                  <p>ว่าง</p>
                  <button type="button" className="btn wide" disabled={busy} onClick={() => run(() => openTable(t.id))}>เปิดโต๊ะ</button>
                </>
              ) : (
                <>
                  <p>{t.bill_at !== null && <b>เรียกเช็คบิล </b>}{baht(t.total)} · {minutesSince(t.opened_at!, data.now)}</p>
                  <div className="row">
                    <a className="btn small" href={`/t/${t.token}`} target="_blank" rel="noreferrer">สั่งแทน</a>
                    <button type="button" className="btn primary grow" onClick={() => setBillId(t.session_id)}>ดูบิล</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {tab === "stock" && (
        <div className="stock">
          {data.categories.map((c) => (
            <section key={c.id}>
              <h2>{c.name}</h2>
              {data.items.filter((i) => i.category_id === c.id).map((i) => (
                <label key={i.id} className="toggle">
                  <span>{i.name}</span>
                  <input type="checkbox" role="switch" checked={i.available} disabled={busy} onChange={(e) => {
                    const on = e.target.checked;
                    run(() => setAvailable(i.id, on));
                  }} />
                  <span className="toggle-text">{i.available ? "มีขาย" : "หมด"}</span>
                </label>
              ))}
            </section>
          ))}
          {data.groups.map((g) => (
            <section key={`group-${g.id}`}>
              <h2>ตัวเลือก: {g.name}</h2>
              {g.choices.map((c) => (
                <label key={c.id} className="toggle">
                  <span>{c.name}</span>
                  <input type="checkbox" role="switch" checked={c.available} disabled={busy} onChange={(e) => {
                    const on = e.target.checked;
                    run(() => setChoiceAvailable(c.id, on));
                  }} />
                  <span className="toggle-text">{c.available ? "มีขาย" : "หมด"}</span>
                </label>
              ))}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

function Ticket({ order, now, busy, onServe, onCancel, children }: {
  order: StaffOrder;
  now: number;
  busy: boolean;
  onServe: (id: number, served: boolean) => void;
  onCancel: (id: number, name: string) => void;
  children: React.ReactNode;
}) {
  return (
    <article className="ticket">
      <header>
        <h3>{order.table}</h3>
        <span>{minutesSince(order.at, now)}</span>
      </header>
      <ul>
        {order.items.map((i) => (
          <li key={i.id} className={i.cancelled ? "struck" : i.served ? "done" : undefined}>
            <b>{i.qty}</b>
            <div>
              {i.name}
              {i.options && <span className="picked">{i.options}</span>}
              {i.note && <em>{i.note}</em>}
            </div>
            {!i.cancelled && order.status === "cooking" && (
              <button type="button" className="btn small" aria-pressed={i.served} disabled={busy} aria-label={`${i.served ? "ยกเลิกเสิร์ฟ" : "เสิร์ฟ"} ${i.name}`} onClick={() => onServe(i.id, !i.served)}>
                {i.served ? "✓ เสิร์ฟแล้ว" : "เสิร์ฟ"}
              </button>
            )}
            {!i.cancelled && !i.served && (
              <button type="button" className="icon-btn" disabled={busy} aria-label={`ยกเลิก ${i.name}`} title="ยกเลิกรายการนี้" onClick={() => onCancel(i.id, i.name)}>✕</button>
            )}
          </li>
        ))}
      </ul>
      <footer>{children}</footer>
    </article>
  );
}
