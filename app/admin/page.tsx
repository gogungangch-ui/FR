import type { Metadata } from "next";
import { MonthNav } from "@/components/MonthNav";
import { requireOwner } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { baht, daysInMonth, isMonth, thaiDate, today } from "@/lib/format";
import { DailyChart, type Day } from "./DailyChart";

export const metadata: Metadata = { title: "สรุปยอด" };

const CLOSED_ON = `(s.closed_at at time zone 'Asia/Bangkok')::date`;
const PAID_IN_MONTH = `s.payment_method is not null and ${CLOSED_ON} >= $1::date and ${CLOSED_ON} < $1::date + interval '1 month'`;
const SPENT_IN_MONTH = `spent_on >= $1::date and spent_on < $1::date + interval '1 month'`;

async function daily(month: string): Promise<Day[]> {
  const db = await getDb();
  const income = await db.query<{ day: number; amount: number; bills: number }>(
    `select extract(day from ${CLOSED_ON})::int as day, sum(s.total_satang)::float8 as amount, count(*)::int as bills
     from table_sessions s where ${PAID_IN_MONTH} group by 1`,
    [`${month}-01`],
  );
  const expense = await db.query<{ day: number; amount: number }>(
    `select extract(day from spent_on)::int as day, sum(amount_satang)::float8 as amount
     from expenses where ${SPENT_IN_MONTH} group by 1`,
    [`${month}-01`],
  );
  return Array.from({ length: daysInMonth(month) }, (_, i) => {
    const earned = income.find((r) => r.day === i + 1);
    return {
      day: i + 1,
      income: earned?.amount ?? 0,
      bills: earned?.bills ?? 0,
      expense: expense.find((r) => r.day === i + 1)?.amount ?? 0,
    };
  });
}

export default async function SummaryPage({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  await requireOwner();
  const { m } = await searchParams;
  const now = today();
  const month = isMonth(m) ? m : now.slice(0, 7);
  const days = await daily(month);
  const sum = (key: "income" | "expense" | "bills") => days.reduce((n, d) => n + d[key], 0);
  const income = sum("income");
  const expense = sum("expense");
  const bills = sum("bills");
  const todayRow = now.startsWith(month) ? days[Number(now.slice(8)) - 1] : null;
  const active = days.filter((d) => d.income > 0 || d.expense > 0).reverse();

  const db = await getDb();
  const top = await db.query<{ name: string; qty: number; amount: number }>(
    `select i.name, sum(i.qty)::int as qty, sum(i.qty * i.price_satang)::float8 as amount
     from order_items i join orders o on o.id = i.order_id join table_sessions s on s.id = o.session_id
     where ${PAID_IN_MONTH} and not i.is_cancelled
     group by i.name order by qty desc, amount desc limit 8`,
    [`${month}-01`],
  );
  const byCategory = await db.query<{ category: string; amount: number }>(
    `select category, sum(amount_satang)::float8 as amount from expenses
     where ${SPENT_IN_MONTH} group by 1 order by 2 desc`,
    [`${month}-01`],
  );

  return (
    <>
      <div className="page-head">
        <h1>สรุปยอด</h1>
        <MonthNav month={month} path="/admin" />
      </div>

      {todayRow && (
        <p>
          <strong>วันนี้</strong> รายรับ {baht(todayRow.income)} จาก {todayRow.bills} บิล · รายจ่าย {baht(todayRow.expense)} · กำไร {baht(todayRow.income - todayRow.expense)}
        </p>
      )}

      <dl className="tiles">
        <div className="lead"><dt>กำไรทั้งเดือน</dt><dd>{baht(income - expense)}</dd></div>
        <div><dt>รายรับ</dt><dd>{baht(income)}</dd></div>
        <div><dt>รายจ่าย</dt><dd>{baht(expense)}</dd></div>
        <div><dt>เฉลี่ยต่อบิล ({bills} บิล)</dt><dd>{bills > 0 ? baht(Math.round(income / bills / 100) * 100) : "–"}</dd></div>
      </dl>

      <section className="panel">
        <h2>รายรับและรายจ่ายรายวัน</h2>
        {active.length > 0
          ? <DailyChart days={days} month={month} />
          : <p className="empty">เดือนนี้ยังไม่มีรายการ ยอดจะขึ้นเองเมื่อปิดบิลหรือบันทึกรายจ่าย</p>}
      </section>

      {active.length > 0 && (
        <div className="split">
          <section className="panel">
            <h2>เมนูขายดี</h2>
            {top.length === 0 ? <p className="empty">ยังไม่มีบิลที่ปิดในเดือนนี้</p> : (
              <table>
                <thead><tr><th>เมนู</th><th className="num">จำนวน</th><th className="num">ยอดขาย</th></tr></thead>
                <tbody>{top.map((r) => <tr key={r.name}><td>{r.name}</td><td className="num">{r.qty}</td><td className="num">{baht(r.amount)}</td></tr>)}</tbody>
              </table>
            )}
          </section>
          <section className="panel">
            <h2>รายจ่ายตามหมวด</h2>
            {byCategory.length === 0 ? <p className="empty">ยังไม่ได้บันทึกรายจ่าย</p> : (
              <table>
                <thead><tr><th>หมวด</th><th className="num">จำนวนเงิน</th></tr></thead>
                <tbody>{byCategory.map((r) => <tr key={r.category}><td>{r.category}</td><td className="num">{baht(r.amount)}</td></tr>)}</tbody>
              </table>
            )}
          </section>
          <section className="panel full">
            <h2>สรุปรายวัน</h2>
            <div className="scroll-x">
              <table>
                <thead><tr><th>วันที่</th><th className="num">บิล</th><th className="num">รายรับ</th><th className="num">รายจ่าย</th><th className="num">กำไร</th></tr></thead>
                <tbody>
                  {active.map((d) => (
                    <tr key={d.day}>
                      <td>{thaiDate(`${month}-${String(d.day).padStart(2, "0")}`)}</td>
                      <td className="num">{d.bills}</td>
                      <td className="num">{baht(d.income)}</td>
                      <td className="num">{baht(d.expense)}</td>
                      <td className="num">{baht(d.income - d.expense)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
