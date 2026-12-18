import type { ReactNode } from "react";
import { TopBar } from "@/components/TopBar";
import { requireOwner } from "@/lib/auth";
import { tablesState } from "@/lib/queries";
import { BillWatch } from "./BillWatch";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireOwner();
  return (
    <>
      <TopBar role={user.role} name={user.name} />
      <main className="admin">{children}</main>
      <BillWatch initial={await tablesState()} />
    </>
  );
}
