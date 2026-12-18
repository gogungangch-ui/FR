import { tableState } from "@/lib/queries";

export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const state = await tableState((await params).token);
  return state ? Response.json(state) : Response.json({ error: "not found" }, { status: 404 });
}
