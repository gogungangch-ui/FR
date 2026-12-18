import { currentUser } from "@/lib/auth";
import { staffState } from "@/lib/queries";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "login required" }, { status: 401 });
  return Response.json(await staffState());
}
