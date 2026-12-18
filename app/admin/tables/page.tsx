import type { Metadata } from "next";
import { toString } from "qrcode";
import { ActionForm } from "@/components/ActionForm";
import { PrintButton } from "@/components/PrintButton";
import { requireOwner } from "@/lib/auth";
import { baseUrl } from "@/lib/base-url";
import { getDb } from "@/lib/db";
import { shopName } from "@/lib/queries";
import { addTable, removeTable, resetQr } from "../actions";

export const metadata: Metadata = { title: "โต๊ะและ QR" };

export default async function TablesPage() {
  await requireOwner();
  const base = await baseUrl();
  const shop = await shopName();
  const rows = await (await getDb()).query<{ id: number; name: string; token: string }>(
    "select id, name, qr_token as token from dining_tables where is_active order by id",
  );
  const tables = await Promise.all(
    rows.map(async (t) => ({ ...t, svg: await toString(`${base}/t/${t.token}`, { type: "svg", margin: 1 }) })),
  );
  return (
    <>
      <div className="page-head no-print"><h1>โต๊ะและ QR</h1><PrintButton /></div>
      {base.startsWith("http://") && (
        <p className="notice no-print">
          QR ชุดนี้ชี้ไปที่ {base} ใช้ทดสอบได้กับมือถือที่ต่อ Wi-Fi เดียวกับคอมเครื่องนี้ ก่อนใช้จริงต้องพิมพ์ใหม่หลังได้ที่อยู่เว็บจริง
        </p>
      )}
      <ul className="qr-grid">
        {tables.map((t) => (
          <li key={t.id}>
            <p className="qr-shop">{shop}</p>
            <div className="qr" role="img" aria-label={`QR ${t.name}`} dangerouslySetInnerHTML={{ __html: t.svg }} />
            <h2 className="table-tag"><b>{t.name}</b></h2>
            <p className="qr-hint">สแกนเพื่อดูเมนูและสั่งอาหาร</p>
            <div className="row no-print">
              <a className="btn small" href={`/t/${t.token}`} target="_blank" rel="noreferrer">เปิดดู</a>
              <ActionForm action={resetQr} confirm={`เปลี่ยน QR ของ${t.name}? ใบเก่าจะใช้ไม่ได้`}>
                <input type="hidden" name="id" value={t.id} /><button className="btn small">เปลี่ยน QR</button>
              </ActionForm>
              <ActionForm action={removeTable} confirm={`ลบ${t.name}?`}>
                <input type="hidden" name="id" value={t.id} /><button className="btn small">ลบ</button>
              </ActionForm>
            </div>
          </li>
        ))}
      </ul>
      <section className="panel no-print">
        <h2>เพิ่มโต๊ะ</h2>
        <ActionForm action={addTable} clear className="form-row">
          <label className="field grow"><span>ชื่อโต๊ะ</span><input name="name" required maxLength={20} placeholder="เช่น โต๊ะ 11 หรือ ริมน้ำ 2" /></label>
          <button className="btn primary">เพิ่มโต๊ะ</button>
        </ActionForm>
      </section>
    </>
  );
}
