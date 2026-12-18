import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { shopName } from "@/lib/queries";

// ผลขึ้นกับฐานข้อมูลและการล็อกอิน ห้ามสร้างไว้ตั้งแต่ตอน build
export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await shopName())) redirect("/setup");
  const user = await currentUser();
  redirect(!user ? "/login" : user.role === "owner" ? "/admin" : "/staff");
}
