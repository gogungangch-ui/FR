import type { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { ActionForm } from "@/components/ActionForm";
import { shopName } from "@/lib/queries";
import { login } from "./actions";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const shop = await shopName();
  if (!shop) redirect("/setup");
  return (
    <main className="gate">
      <Image src="/logo.png" alt="FoodRunner" width={148} height={116} priority />
      <h1>{shop}</h1>
      <ActionForm action={login} className="stack">
        <label className="field"><span>ชื่อผู้ใช้</span><input name="username" required autoComplete="username" autoCapitalize="none" /></label>
        <label className="field"><span>รหัสผ่าน</span><input name="password" type="password" required autoComplete="current-password" /></label>
        <button className="btn primary wide">เข้าสู่ระบบ</button>
      </ActionForm>
    </main>
  );
}
