"use client";

import { Bill } from "@/components/Bill";
import { PayQrCard } from "@/components/PayQrCard";
import { Sheet } from "@/components/Sheet";
import { billLines } from "@/lib/cart";
import { baht } from "@/lib/format";
import type { Order, OrderItem, TableState } from "@/lib/types";
import { DishPhoto } from "./DishPhoto";

type DishStatus = Order["status"];
const LABEL: Record<DishStatus, string> = {
  received: "รอคิวทำ",
  cooking: "กำลังทำ",
  served: "เสิร์ฟแล้ว",
  cancelled: "ยกเลิก",
};
const dishStatus = (order: Order, item: OrderItem): DishStatus =>
  item.cancelled ? "cancelled" : item.served ? "served" : order.status;

const clock = (at: number) =>
  new Date(at).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });

/** นับเป็นบรรทัดรายการ ไม่นับที่ยกเลิก */
export function progress(orders: Order[]) {
  const items = orders.flatMap((o) => o.items).filter((i) => !i.cancelled);
  return { total: items.length, served: items.filter((i) => i.served).length };
}

export function StatusSheet({ orders, onClose, onBill }: { orders: Order[]; onClose: () => void; onBill: () => void }) {
  const { total, served } = progress(orders);
  return (
    <Sheet title="สถานะอาหาร" onClose={onClose}>
      {total > 0 && (
        <div className="progress">
          <p>{served === total ? "เสิร์ฟครบทุกรายการแล้ว" : `เสิร์ฟแล้ว ${served} จาก ${total} รายการ`}</p>
          <progress value={served} max={total} aria-label="ความคืบหน้าการเสิร์ฟ" />
        </div>
      )}
      {orders.map((o, index) => (
        <section key={o.id} className="sent-order">
          <h3>สั่งรอบที่ {orders.length - index} <small>{clock(o.at)} น.</small></h3>
          <ul className="lines">
            {o.items.map((i) => {
              const status = dishStatus(o, i);
              return (
                <li key={i.id} className={i.cancelled ? "struck" : undefined}>
                  <DishPhoto id={i.image} size={56} />
                  <div className="grow">
                    <strong>{i.qty} × {i.name}</strong>
                    {i.options && <small>{i.options}</small>}
                    {i.note && <small>{i.note}</small>}
                  </div>
                  <span className={`status ${status}`}>{LABEL[status]}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {total > 0 && <button type="button" className="btn ink wide" onClick={onBill}>เช็คบิล</button>}
    </Sheet>
  );
}

export function BillSheet({ data, token, busy, error, onClose, onRequest }: {
  data: TableState;
  token: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onRequest: (wanted: boolean) => void;
}) {
  const lines = billLines([...data.orders].reverse().flatMap((o) => o.items));
  const { total, served } = progress(data.orders);
  const amount = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  return (
    <Sheet title={`เช็คบิล ${data.table}`} onClose={onClose}>
      <Bill lines={lines} />
      {served < total && <p className="notice">ยังมี {total - served} รายการที่ยังไม่เสิร์ฟ ยอดนี้รวมไว้แล้ว</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {data.billRequested ? (
        <>
          <p className="called" role="status"><b>แจ้งพนักงานแล้ว</b> กรุณารอที่โต๊ะสักครู่ ถ้าสั่งเพิ่ม ระบบจะยกเลิกการเรียกให้</p>
          {data.pay && amount > 0 && <PayQrCard pay={data.pay} token={token} total={amount} customer />}
          <button type="button" className="btn wide" disabled={busy} onClick={() => onRequest(false)}>ยังไม่เช็คบิล</button>
        </>
      ) : (
        <button type="button" className="btn primary wide" disabled={busy || lines.length === 0} onClick={() => onRequest(true)}>
          <span>เรียกพนักงานเช็คบิล</span>
          <b>{baht(amount)}</b>
        </button>
      )}
    </Sheet>
  );
}
