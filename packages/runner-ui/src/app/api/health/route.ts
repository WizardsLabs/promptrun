import { connection } from "next/server";
import { probeEngine } from "@/lib/engine";

export async function GET() {
  await connection();
  const health = await probeEngine();
  return Response.json(health);
}
