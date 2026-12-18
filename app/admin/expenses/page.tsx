import type { Metadata } from "next";
import { ActionForm } from "@/components/ActionForm";
import { MonthNav } from "@/components/MonthNav";
import { requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { EXPENSE_CATEGORIES } from "@/lib/expense-categories";
import { baht, isMonth, thaiDate, today } from "@/lib/format";
import { addExpense, removeExpense } from "../actions";

export const metadata: Metadata = { title: "รายจ่าย" };

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const { m } = await searchParams;
  const month = isMonth(m) ? m : today().slice(0, 7);
  const rows = await (await getDb()).query<{ id: number; date: string; category: string; description: string; amount: number }>(
    `select id, to_char(spent_on, 'YYYY-MM-DD') as date, category, description, amount_satang as amount
     from expenses where spent_on >= $1::date and spent_on < $1::date + interval '1 month'
     order by spent_on desc, id desc`,
    [`${month}-01`],
  );
  return (
    <>
      <div className="page-head">
        <h1>รายจ่าย</h1>
        <MonthNav month={month} path="/admin/expenses" />
      </div>
      <section className="panel">
        <h2>บันทึกรายจ่าย</h2>
        <ActionForm action={addExpense} clear className="form-row">
          <label className="field"><span>วันที่</span><input type="date" name="date" defaultValue={today()} required /></label>
          <label className="field"><span>หมวด</span><select name="category">{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="field grow"><span>รายละเอียด</span><input name="description" maxLength={200} placeholder="เช่น หมูสับ 5 กก." /></label>
          <label className="field"><span>จำนวนเงิน (บาท)</span><input name="amount" inputMode="decimal" required /></label>
          <button className="btn primary">บันทึก</button>
        </ActionForm>
      </section>
      <section className="panel">
        <h2>รวม {baht(rows.reduce((n, r) => n + r.amount, 0))}</h2>
        {rows.length === 0 ? <p className="empty">เดือนนี้ยังไม่มีรายจ่าย</p> : (
          <div className="scroll-x">
            <table>
              <thead><tr><th>วันที่</th><th>หมวด</th><th>รายละเอียด</th><th className="num">จำนวนเงิน</th><th><span className="sr-only">ลบ</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{thaiDate(r.date)}</td><td>{r.category}</td><td>{r.description}</td><td className="num">{baht(r.amount)}</td>
                    <td className="num">
                      <ActionForm action={removeExpense} confirm={`ลบรายจ่าย ${r.category} ${baht(r.amount)}?`}>
                        <input type="hidden" name="id" value={r.id} />
                        <button className="btn small">ลบ</button>
                      </ActionForm>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
