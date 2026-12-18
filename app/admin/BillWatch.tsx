"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { TableBills } from "@/components/TableBills";
import type { TablesState } from "@/lib/types";
import { usePoll } from "@/lib/use-poll";

/** เฝ้าโต๊ะที่เรียกเช็คบิลในทุกหน้าของหลังบ้าน */
export function BillWatch({ initial }: { initial: TablesState }) {
  const { data, offline, refresh } = usePoll("/api/staff/tables", 3000, initial, true);
  const [openId, setOpenId] = useState<number | null>(null);
  const router = useRouter();
  useEffect(() => {
    void refresh(); // initial อาจค้างมาจากตอนที่เปิดหลังบ้านครั้งก่อน
  }, [refresh]);
  return (
    <div className="call-bar no-print">
      {offline && <p className="notice warn" role="status">เชื่อมต่อไม่ได้ แจ้งเตือนเช็คบิลจะยังไม่ขึ้นจนกว่าอินเทอร์เน็ตจะกลับมา</p>}
      <TableBills data={data} refresh={refresh} openId={openId} onOpen={setOpenId} onPaid={() => router.refresh()} />
    </div>
  );
}
