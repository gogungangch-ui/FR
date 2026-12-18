"use server";

import { redirect } from "next/navigation";
import { checkPassword, endLogin, startLogin } from "@/lib/auth";
import { getDb } from "@/lib/db";
import type { Result } from "@/lib/types";

// ผิด 5 ครั้งต้องรอ 1 นาที ป้องกันการเดารหัส
const fails = new Map<string, { count: number; until: number }>();

export async function login(data: FormData): Promise<Result> {
  const username = String(data.get("username") ?? "").trim().toLowerCase();
  const password = String(data.get("password") ?? "");
  const record = fails.get(username);
  if (record && record.count >= 5 && record.until > Date.now()) {
    return { error: "ใส่รหัสผิดหลายครั้ง กรุณารอ 1 นาทีแล้วลองใหม่" };
  }
  const [user] = await (await getDb()).query<{ id: number; role: string; password_hash: string }>(
    "select id, role, password_hash from users where username = $1",
    [username],
  );
  if (!user || !(await checkPassword(password, user.password_hash))) {
    const count = record && record.until > Date.now() ? record.count + 1 : 1;
    if (fails.size > 1000) fails.clear();
    fails.set(username, { count, until: Date.now() + 60_000 });
    return { error: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" };
  }
  fails.delete(username);
  await startLogin(user.id);
  redirect(user.role === "owner" ? "/admin" : "/staff");
}

export async function logout(): Promise<void> {
  await endLogin();
  redirect("/login");
}
