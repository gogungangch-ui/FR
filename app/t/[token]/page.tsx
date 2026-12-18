import type { Metadata } from "next";
import { tableState } from "@/lib/queries";
import { Menu } from "./Menu";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const state = await tableState((await params).token);
  return { title: state ? `${state.shop} · ${state.table}` : "ไม่พบโต๊ะ", robots: { index: false } };
}

export default async function TablePage({ params }: Props) {
  const { token } = await params;
  const state = await tableState(token);
  if (!state) {
    return (
      <main className="center-page">
        <h1>ไม่พบโต๊ะนี้</h1>
        <p>QR นี้อาจถูกเปลี่ยนแล้ว กรุณาแจ้งพนักงานเพื่อขอ QR ใหม่</p>
      </main>
    );
  }
  return <Menu token={token} initial={state} />;
}
