"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";
import { Sheet } from "@/components/Sheet";
import { Stepper } from "@/components/Stepper";
import { lineKey, priceLine, type CartLine } from "@/lib/cart";
import { baht } from "@/lib/format";
import type { MenuItem, TableState } from "@/lib/types";
import { usePoll } from "@/lib/use-poll";
import { placeOrder, requestBill } from "./actions";
import { DishPhoto } from "./DishPhoto";
import { ItemSheet } from "./ItemSheet";
import { BillSheet, progress, StatusSheet } from "./OrderSheets";

// crypto.randomUUID ใช้ได้เฉพาะ https แต่ตอนทดสอบในวงแลนเป็น http
function uuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x) => x.toString(16).padStart(2, "0")).join("")
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, "$1-$2-$3-$4-$5");
}

export function Menu({ token, initial }: { token: string; initial: TableState }) {
  const { data, offline, refresh } = usePoll(`/api/t/${token}`, 5000, initial);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [picked, setPicked] = useState<MenuItem | null>(null);
  const [view, setView] = useState<"cart" | "status" | "bill" | null>(null);
  const [active, setActive] = useState(initial.categories[0]?.id);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sending, startSending] = useTransition();
  const clientKey = useRef("");
  const open = data.sessionId !== null;
  const { total: orderedCount, served } = progress(data.orders);

  // โต๊ะที่เคยสั่งแล้วถูกปิด = จ่ายเงินเรียบร้อย
  const [paid, setPaid] = useState(false);
  const hadOrders = useRef(false);
  useEffect(() => {
    if (open) {
      hadOrders.current = orderedCount > 0;
      setPaid(false);
    } else if (hadOrders.current) {
      hadOrders.current = false;
      setPaid(true);
      setView(null);
      setPicked(null);
    }
  }, [open, orderedCount]);

  const storageKey = `cart:${token}:${data.sessionId}`;

  // ตะกร้าผูกกับรอบของโต๊ะ ลูกค้ารอบใหม่จะไม่เห็นของรอบก่อน
  useEffect(() => {
    const saved: CartLine[] = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    setCart(saved.map((l) => ({ ...l, choices: l.choices ?? [] })));
  }, [storageKey]);

  function saveCart(next: CartLine[]) {
    setCart(next);
    clientKey.current = "";
    setError("");
    localStorage.setItem(storageKey, JSON.stringify(next));
  }

  useEffect(() => {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number(e.target.id.slice(4)));
      },
      { rootMargin: "-80px 0px -70% 0px" },
    );
    document.querySelectorAll(".menu-section").forEach((s) => seen.observe(s));
    return () => seen.disconnect();
  }, [data.categories.length, search]);

  useEffect(() => {
    // เลื่อนเฉพาะแถบหมวดแนวนอน ห้ามใช้ scrollIntoView เพราะจะดึงทั้งหน้าไปด้วย
    const chip = document.getElementById(`chip-${active}`);
    const bar = chip?.parentElement;
    if (chip && bar) bar.scrollTo({ left: chip.offsetLeft - (bar.clientWidth - chip.clientWidth) / 2 });
  }, [active]);

  const byId = new Map(data.items.map((i) => [i.id, i]));
  const lines = cart.flatMap((line) => {
    const item = byId.get(line.id);
    return item ? [{ ...line, item, key: lineKey(line), ...priceLine(item, data.groups, line.choices) }] : [];
  });
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const total = lines.reduce((n, l) => n + l.qty * l.price, 0);
  const inCart = (id: number) => lines.reduce((n, l) => (l.id === id ? n + l.qty : n), 0);
  const words = search.trim().toLowerCase();
  const found = words ? data.items.filter((i) => `${i.name} ${i.description}`.toLowerCase().includes(words)) : null;
  const featured = data.items.filter((i) => i.featured && i.available);

  const dish = (item: MenuItem) => (
    <li key={item.id}>
      <button type="button" className="dish" disabled={!item.available || !open} data-soldout={!item.available || undefined} onClick={() => setPicked(item)}>
        <DishPhoto id={item.image_id} size={104} />
        <span className="dish-text">
          <span className="dish-name">{item.name}</span>
          {item.description && <span className="dish-desc">{item.description}</span>}
          <span className="dish-foot">
            <span className="dish-price">{baht(item.price)}</span>
            {!item.available ? <span className="soldout">หมด</span> : open && <Plus count={inCart(item.id)} />}
          </span>
        </span>
      </button>
    </li>
  );

  function add(line: CartLine) {
    const key = lineKey(line);
    saveCart(
      cart.some((l) => lineKey(l) === key)
        ? cart.map((l) => (lineKey(l) === key ? { ...l, qty: Math.min(50, l.qty + line.qty) } : l))
        : [...cart, line],
    );
    setPicked(null);
  }

  function bill(wanted: boolean) {
    startSending(async () => {
      try {
        setError((await requestBill(token, data.sessionId!, wanted)).error ?? "");
      } catch {
        setError("แจ้งพนักงานไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วลองใหม่");
      }
      await refresh();
    });
  }

  function show(next: "cart" | "status" | "bill") {
    setError("");
    setView(next);
  }

  function send() {
    clientKey.current ||= uuid();
    startSending(async () => {
      try {
        const result = await placeOrder(
          token,
          data.sessionId!,
          clientKey.current,
          lines.map((l) => ({ id: l.id, price: l.price, qty: l.qty, choices: l.choices, note: l.note })),
        );
        if (result.error) setError(result.error);
        else {
          saveCart([]);
          setView("status");
        }
      } catch {
        setError("ส่งไม่สำเร็จ เช็กอินเทอร์เน็ตแล้วกดสั่งอีกครั้ง ระบบจะไม่ส่งซ้ำ");
      }
      await refresh();
    });
  }

  return (
    <div className="customer">
      <header className="hero" data-cover={data.cover !== null || undefined}>
        {data.cover && <Image src={`/img/${data.cover}`} alt="" fill priority unoptimized sizes="600px" />}
      </header>
      <div className="shop-card">
        <div>
          <h1>{data.shop}</h1>
          <p>
            {open ? "สั่งได้เลย อาหารเสิร์ฟถึงโต๊ะ"
              : paid ? "ชำระเงินเรียบร้อย ขอบคุณที่มาอุดหนุน"
              : "โต๊ะนี้ยังไม่เปิด ดูเมนูได้ก่อน พร้อมสั่งแล้วแจ้งพนักงาน"}
          </p>
        </div>
        <span className="table-tag"><b>{data.table}</b></span>
      </div>
      {data.billRequested && (
        <button type="button" className="called" onClick={() => show("bill")}><b>เรียกเช็คบิลแล้ว</b> พนักงานกำลังมาที่โต๊ะ แตะเพื่อดูบิล{data.pay && "และ QR จ่ายเงิน"}</button>
      )}
      {offline && <p className="notice warn" role="status">อินเทอร์เน็ตหลุด กำลังลองเชื่อมต่อใหม่</p>}

      <label className="search">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
        <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ค้นหาเมนู" aria-label="ค้นหาเมนู" />
      </label>

      {found ? (
        <main className="menu-section">
          <h2>พบ {found.length} เมนู</h2>
          {found.length === 0 && <p className="empty">ไม่มีเมนูที่ตรงกับ “{search.trim()}” ลองคำที่สั้นลง</p>}
          <ul>{found.map(dish)}</ul>
        </main>
      ) : (
        <>
          {featured.length > 0 && (
            <section className="featured" aria-labelledby="featured-title">
              <h2 id="featured-title">เมนูแนะนำ</h2>
              <ul>
                {featured.map((item) => (
                  <li key={item.id}>
                    <button type="button" disabled={!open} onClick={() => setPicked(item)}>
                      <span className="featured-photo">
                        <DishPhoto id={item.image_id} size={148} />
                        {open && <Plus count={inCart(item.id)} />}
                      </span>
                      <span className="dish-name">{item.name}</span>
                      <span className="dish-price">{baht(item.price)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <nav className="chips" aria-label="หมวดเมนู">
            {data.categories.map((c) => (
              <a key={c.id} id={`chip-${c.id}`} href={`#cat-${c.id}`} className="chip" aria-current={c.id === active || undefined}>
                <span>{c.name}</span>
              </a>
            ))}
          </nav>

          <main>
            {data.categories.length === 0 && <p className="empty">ร้านยังไม่ได้ใส่เมนู</p>}
            {data.categories.map((c) => (
              <section key={c.id} id={`cat-${c.id}`} className="menu-section">
                <h2>{c.name}</h2>
                <ul>{data.items.filter((i) => i.category_id === c.id).map(dish)}</ul>
              </section>
            ))}
          </main>
        </>
      )}

      <footer className="powered">Powered by FoodRunner</footer>

      {open && (count > 0 || data.orders.length > 0) && (
        <div className="bottom-bar">
          {data.orders.length > 0 && (
            <button type="button" className={count > 0 ? "btn" : "btn grow"} onClick={() => show("status")}>
              สถานะอาหาร{served < orderedCount && <span className="count" aria-label={`รออีก ${orderedCount - served} รายการ`}>{orderedCount - served}</span>}
            </button>
          )}
          {count > 0 ? (
            <button type="button" className="btn primary grow" onClick={() => show("cart")}>
              <span>ตะกร้า {count}</span>
              <b>{baht(total)}</b>
            </button>
          ) : orderedCount > 0 && (
            <button type="button" className="btn ink grow" onClick={() => show("bill")}>เช็คบิล</button>
          )}
        </div>
      )}

      {open && picked && <ItemSheet item={picked} groups={data.groups} onClose={() => setPicked(null)} onAdd={add} />}

      {open && view === "cart" && (
        <Sheet title="ตะกร้า" onClose={() => setView(null)}>
          {lines.length === 0 && <p className="empty">ตะกร้าว่าง เลือกเมนูก่อนสั่ง</p>}
          <ul className="lines">
            {lines.map((l) => (
              <li key={l.key}>
                <DishPhoto id={l.item.image_id} size={56} />
                <div className="grow">
                  <strong>{l.item.name}</strong>
                  {l.options && <small>{l.options}</small>}
                  {l.note && <small>{l.note}</small>}
                  {l.soldOut ? <small className="bad">หมดแล้ว กรุณาเอาออก</small>
                    : (l.changed || l.missing.length > 0) && <small className="bad">ตัวเลือกเปลี่ยน กรุณาเอาออกแล้วเลือกใหม่</small>}
                  <small>{baht(l.price * l.qty)}</small>
                </div>
                <Stepper
                  label={l.item.name}
                  min={0}
                  value={l.qty}
                  onChange={(qty) => saveCart(cart.flatMap((x) => (lineKey(x) !== l.key ? [x] : qty > 0 ? [{ ...x, qty }] : [])))}
                />
              </li>
            ))}
          </ul>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="button" className="btn primary wide" onClick={send} disabled={sending || lines.length === 0}>
            <span>{sending ? "กำลังส่ง" : "สั่งเลย"}</span>
            <b>{baht(total)}</b>
          </button>
        </Sheet>
      )}

      {open && view === "status" && <StatusSheet orders={data.orders} onClose={() => setView(null)} onBill={() => show("bill")} />}
      {open && view === "bill" && <BillSheet data={data} token={token} busy={sending} error={error} onClose={() => setView(null)} onRequest={bill} />}
    </div>
  );
}

function Plus({ count }: { count: number }) {
  return count > 0 ? <span className="plus on" aria-label={`ในตะกร้า ${count}`}>{count}</span> : <span className="plus" aria-hidden>+</span>;
}
