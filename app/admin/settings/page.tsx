import type { Metadata } from "next";
import Image from "next/image";
import { toString } from "qrcode";
import { ActionForm } from "@/components/ActionForm";
import { ImageField } from "@/components/ImageField";
import { requireOwner, type User } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { formatPromptPay, promptPayPayload } from "@/lib/promptpay";
import { addStaff, removePayQr, removeStaff, renameShop, saveCover, savePayQr, savePromptPay, setPassword } from "../actions";

export const metadata: Metadata = { title: "ตั้งค่า" };

export default async function SettingsPage() {
  await requireOwner();
  const db = await getDb();
  const [shop] = await db.query<{ name: string; cover_id: string | null; promptpay: string | null; pay_qr_id: string | null }>(
    "select name, cover_id, promptpay, pay_qr_id from shop",
  );
  // QR ไม่มียอดเงิน ให้เจ้าของร้านสแกนดูชื่อบัญชีว่าเลขถูก
  const testQr = shop.promptpay && (await toString(promptPayPayload(shop.promptpay), { type: "svg", margin: 1 }));
  const users = await db.query<User>("select id, name, username, role from users order by id");
  return (
    <>
      <div className="page-head"><h1>ตั้งค่า</h1></div>
      <section className="panel">
        <h2>ร้าน</h2>
        <ActionForm action={renameShop} className="form-row">
          <label className="field grow"><span>ชื่อร้าน</span><input name="name" defaultValue={shop.name} required maxLength={60} /></label>
          <button className="btn primary">บันทึก</button>
        </ActionForm>
        {shop.cover_id && <Image className="cover-preview" src={`/img/${shop.cover_id}`} alt="ภาพปกปัจจุบัน" width={480} height={180} unoptimized />}
        <ActionForm action={saveCover} clear className="form-row">
          <ImageField label="ภาพปกบนหน้าเมนู (แนวนอน)" maxSize={1280} />
          <button className="btn primary">บันทึกภาพปก</button>
        </ActionForm>
      </section>
      <section className="panel">
        <h2>รับเงินโอน</h2>
        <p className="hint">QR ขึ้นในบิลของพนักงาน และในมือถือลูกค้าหลังกดเรียกเช็คบิล</p>
        <ActionForm action={savePromptPay} className="form-row">
          <label className="field grow">
            <span>เลขพร้อมเพย์ (เบอร์มือถือ หรือเลข 13 หลัก) ระบบสร้าง QR ที่มียอดเงินให้</span>
            <input name="promptpay" defaultValue={shop.promptpay ? formatPromptPay(shop.promptpay) : ""} inputMode="numeric" autoComplete="off" maxLength={24} placeholder="เช่น 081-234-5678" />
          </label>
          <button className="btn primary">บันทึก</button>
        </ActionForm>
        {testQr && (
          <div className="pay-check">
            <div className="qr" role="img" aria-label="QR ทดสอบเลขพร้อมเพย์" dangerouslySetInnerHTML={{ __html: testQr }} />
            <p><b>ตรวจก่อนใช้จริง:</b> สแกน QR นี้ด้วยแอปธนาคาร ไม่ต้องโอน ดูแค่ชื่อผู้รับว่าเป็นบัญชีของร้าน ถ้าชื่อไม่ตรง แก้เลขให้ถูก หรือลบเลขออกให้ช่องว่างแล้วกดบันทึก</p>
          </div>
        )}
        <h3>หรือใช้รูป QR ของร้าน</h3>
        <p className="hint">
          เช่น QR รับเงินจากแอปธนาคาร ลูกค้าต้องพิมพ์ยอดเอง
          {shop.promptpay && shop.pay_qr_id && " ตอนนี้ระบบใช้เลขพร้อมเพย์ด้านบน รูปนี้จะใช้เมื่อลบเลขพร้อมเพย์"}
        </p>
        {shop.pay_qr_id && (
          <div className="pay-check">
            <Image className="pay-qr-preview" src={`/img/${shop.pay_qr_id}`} alt="รูป QR ของร้าน" width={200} height={200} unoptimized />
            <ActionForm action={removePayQr} confirm="ลบรูป QR ของร้าน?">
              <button className="btn small">ลบรูป QR</button>
            </ActionForm>
          </div>
        )}
        <ActionForm action={savePayQr} clear className="form-row">
          <ImageField label={shop.pay_qr_id ? "เปลี่ยนรูป QR" : "รูป QR"} maxSize={1200} />
          <button className="btn primary">บันทึกรูป QR</button>
        </ActionForm>
      </section>
      <section className="panel">
        <h2>บัญชีผู้ใช้</h2>
        <p className="hint">พนักงานเห็นเฉพาะหน้าร้าน ไม่เห็นยอดสรุปและรายจ่าย</p>
        <ul className="item-list">
          {users.map((u) => (
            <li key={u.id}>
              <details>
                <summary>
                  <span className="grow">{u.name} <small>{u.username}</small></span>
                  <span>{u.role === "owner" ? "เจ้าของร้าน" : "พนักงาน"}</span>
                  <span className="edit">แก้ไข</span>
                </summary>
                <ActionForm action={setPassword} clear className="form-row">
                  <input type="hidden" name="id" value={u.id} />
                  <label className="field grow"><span>รหัสผ่านใหม่</span><input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
                  <button className="btn primary">เปลี่ยนรหัส</button>
                </ActionForm>
                {u.role === "staff" && (
                  <ActionForm action={removeStaff} confirm={`ลบบัญชีของ ${u.name}?`}>
                    <input type="hidden" name="id" value={u.id} /><button className="btn small">ลบบัญชีนี้</button>
                  </ActionForm>
                )}
              </details>
            </li>
          ))}
        </ul>
        <details className="adder">
          <summary>เพิ่มพนักงาน</summary>
          <ActionForm action={addStaff} clear className="form-row">
            <label className="field grow"><span>ชื่อ</span><input name="name" required maxLength={40} /></label>
            <label className="field"><span>ชื่อผู้ใช้</span><input name="username" required autoCapitalize="none" autoComplete="off" /></label>
            <label className="field"><span>รหัสผ่าน (อย่างน้อย 8 ตัว)</span><input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
            <button className="btn primary">เพิ่ม</button>
          </ActionForm>
        </details>
      </section>
    </>
  );
}
