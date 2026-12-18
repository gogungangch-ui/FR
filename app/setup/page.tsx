import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { shopName } from "@/lib/queries";
import { setup } from "./actions";

export const metadata: Metadata = { title: "ตั้งค่าร้าน" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await shopName()) redirect("/login");
  return (
    <main className="gate">
      <Image src="/logo.png" alt="FoodRunner" width={148} height={116} priority />
      <h1>ตั้งค่าร้านครั้งแรก</h1>
      <ActionForm action={setup} className="stack">
        <label className="field"><span>ชื่อร้าน</span><input name="shop" required maxLength={60} /></label>
        <label className="field"><span>จำนวนโต๊ะ</span><input name="tables" type="number" min={1} max={100} defaultValue={10} required /></label>
        <label className="field"><span>ชื่อผู้ใช้ของเจ้าของร้าน</span><input name="username" required autoComplete="username" autoCapitalize="none" placeholder="ภาษาอังกฤษ เช่น owner" /></label>
        <label className="field"><span>รหัสผ่าน (อย่างน้อย 8 ตัว)</span><input name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
        <label className="check"><input type="checkbox" name="sample" defaultChecked /> ใส่เมนูและรูปตัวอย่าง 18 รายการให้ก่อน</label>
        <button className="btn primary wide">เริ่มใช้งาน</button>
      </ActionForm>
    </main>
  );
}
