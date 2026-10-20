import { NextResponse, type NextRequest } from "next/server";
import { requireSesion } from "@/lib/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_BYTES = 4 * 1024 * 1024; // límite de subida de Vercel ≈ 4,5 MB

/** Extrae el texto de un PDF, Word (.docx) o archivo de texto para añadirlo al Conocimiento. */
export async function POST(request: NextRequest) {
  const s = await requireSesion();
  if ("response" in s) return s.response;

  const form = await request.formData().catch(() => null);
  const archivo = form?.get("archivo");
  if (!(archivo instanceof File)) return NextResponse.json({ error: "No se ha recibido ningún archivo" }, { status: 400 });
  if (archivo.size > MAX_BYTES) return NextResponse.json({ error: "El archivo pesa más de 4 MB" }, { status: 413 });

  const nombre = archivo.name.toLowerCase();
  const buf = new Uint8Array(await archivo.arrayBuffer());
  try {
    let texto: string;
    if (nombre.endsWith(".pdf")) {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(buf);
      texto = (await extractText(pdf, { mergePages: true })).text as string;
    } else if (nombre.endsWith(".docx")) {
      const mammoth = await import("mammoth");
      texto = (await mammoth.extractRawText({ buffer: Buffer.from(buf) })).value;
    } else if (/\.(txt|md|csv|json)$/.test(nombre)) {
      texto = new TextDecoder("utf-8").decode(buf);
    } else {
      return NextResponse.json({ error: "Formato no admitido. Usa PDF, Word (.docx), TXT o MD." }, { status: 415 });
    }
    texto = texto.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!texto) return NextResponse.json({ error: "No se ha encontrado texto (¿es un PDF escaneado como imagen?)" }, { status: 422 });
    return NextResponse.json({ texto, caracteres: texto.length });
  } catch (e) {
    console.error("extraer-texto:", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "No se ha podido leer el archivo" }, { status: 500 });
  }
}
