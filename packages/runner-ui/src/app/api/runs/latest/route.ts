import { connection } from "next/server";
import { fetchLatestRun } from "@/lib/engine";

export async function GET() {
  await connection();
  const { run, demo, health } = await fetchLatestRun();
  return Response.json({ run, demo, health });
}
