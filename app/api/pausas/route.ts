import { NextResponse } from "next/server";
import { requireSesion } from "@/lib/api-auth";
import { leerPausados } from "@/lib/pausas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** subscriber_id de los leads con el setter pausado. */
export async function GET() {
  const s = await requireSesion();
  if ("response" in s) return s.response;
  return NextResponse.json({ pausados: [...(await leerPausados(s.admin))] });
}
