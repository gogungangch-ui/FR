import type { Metadata } from "next";
import { TopBar } from "@/components/TopBar";
import { requireUser } from "@/lib/auth";
import { staffState } from "@/lib/queries";
import { Board } from "./Board";

export const metadata: Metadata = { title: "หน้าร้าน" };

export default async function StaffPage() {
  const user = await requireUser();
  return (
    <>
      <TopBar role={user.role} name={user.name} />
      <Board initial={await staffState()} />
    </>
  );
}
