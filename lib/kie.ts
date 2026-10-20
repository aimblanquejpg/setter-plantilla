import "server-only";

export class KieError extends Error {}

export interface MensajeClaude {
  role: "user" | "assistant";
  content: string;
}

const URL_KIE = "https://api.kie.ai/anthropic/v1/messages";
const MODELO = "claude-sonnet-5-5";

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** Kie puede devolver la respuesta de Anthropic tal cual, o como JSON (objeto o texto) dentro de `data`. */
function extraerTexto(cuerpo: unknown): string | null {
  let o: unknown = cuerpo;
  for (let i = 0; i < 3 && esObj(o) && !Array.isArray(o.content) && o.data !== undefined; i++) {
    o = o.data;
    if (typeof o === "string") {
      try {
        o = JSON.parse(o);
      } catch {
        return null;
      }
    }
  }
  if (!esObj(o) || !Array.isArray(o.content)) return null;
  const texto = o.content
    .filter((b): b is Obj => esObj(b) && b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("");
  return texto.trim() ? texto : null;
}

type Args = { system: string | { type: "text"; text: string; cache_control?: { type: "ephemeral" } }[]; mensajes: MensajeClaude[]; maxTokens: number; modelo?: string };

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Llama a Claude: primero Kie (2 intentos); si falla y existe ANTHROPIC_API_KEY, usa Anthropic directo
 * como respaldo (igual que el setter en n8n).
 */
export async function llamarClaude(args: Args): Promise<string> {
  let ultimo: unknown;
  for (let intento = 0; intento < 2; intento++) {
    try {
      return await llamarKie(args);
    } catch (e) {
      ultimo = e;
      if (e instanceof KieError && e.message.startsWith("Falta")) break;
      if (intento === 0) await espera(3000);
    }
  }
  const claveAnthropic = process.env.ANTHROPIC_API_KEY?.trim();
  if (!claveAnthropic) throw ultimo;
  console.warn("kie: falló, usando Anthropic de respaldo:", ultimo instanceof Error ? ultimo.message : ultimo);
  return llamarAnthropic(args, claveAnthropic);
}

async function llamarAnthropic(args: Args, key: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: args.modelo ?? MODELO, max_tokens: args.maxTokens, system: args.system, messages: args.mensajes }),
      cache: "no-store",
      signal: AbortSignal.timeout(110_000),
    });
  } catch (e) {
    throw new KieError(`Kie falló y tampoco se pudo contactar con Anthropic (${e instanceof Error ? e.name : "error de red"})`);
  }
  const json = (await res.json().catch(() => null)) as unknown;
  const texto = extraerTexto(json);
  if (res.ok && texto) return texto;
  const o = esObj(json) && esObj(json.error) ? json.error : {};
  throw new KieError(`Kie falló y Anthropic respondió ${res.status}: ${String(o.message ?? "error").slice(0, 300)}`);
}

async function llamarKie(args: Args): Promise<string> {
  const key = process.env.KIE_API_KEY?.trim();
  if (!key) throw new KieError("Falta la variable de entorno KIE_API_KEY");

  let res: Response;
  try {
    res = await fetch(URL_KIE, {
      method: "POST",
      headers: {
        "x-api-key": `Bearer ${key}`,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ model: args.modelo ?? MODELO, max_tokens: args.maxTokens, system: args.system, messages: args.mensajes }),
      cache: "no-store",
      signal: AbortSignal.timeout(90_000),
    });
  } catch (e) {
    throw new KieError(`No se pudo contactar con Kie (${e instanceof Error ? e.name : "error de red"})`);
  }

  const bruto = await res.text();
  let json: unknown = null;
  try {
    json = bruto ? JSON.parse(bruto) : null;
  } catch {
    /* no JSON */
  }
  const texto = extraerTexto(json);
  if (res.ok && texto) return texto;

  const o = esObj(json) ? json : {};
  const err = esObj(o.error) ? o.error.message : o.error;
  const msg = [err, o.msg, o.message].find((x) => typeof x === "string") as string | undefined;
  throw new KieError(`Kie respondió ${res.status}: ${(msg ?? (res.ok ? "respuesta sin texto" : bruto)).slice(0, 300)}`);
}

/** Lee un cuerpo SSE de la API de mensajes y llama a `onTexto` con cada trozo de texto. Devuelve el total. */
async function leerSSE(res: Response, onTexto: (t: string) => void): Promise<string> {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let total = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const linea = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!linea.startsWith("data:")) continue;
      let ev: unknown;
      try {
        ev = JSON.parse(linea.slice(5).trim());
      } catch {
        continue;
      }
      if (!esObj(ev)) continue;
      if (ev.type === "error") {
        const e = esObj(ev.error) ? ev.error.message : "error";
        throw new KieError(`Error en la respuesta: ${String(e).slice(0, 200)}`);
      }
      if (ev.type === "content_block_delta" && esObj(ev.delta) && typeof ev.delta.text === "string") {
        total += ev.delta.text;
        onTexto(ev.delta.text);
      }
    }
  }
  if (!total.trim()) throw new KieError("Respuesta vacía");
  return total;
}

async function streamProveedor(
  url: string,
  headers: Record<string, string>,
  args: Args,
  onTexto: (t: string) => void,
  nombre: string,
): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { ...headers, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: args.modelo ?? MODELO, max_tokens: args.maxTokens, system: args.system, messages: args.mensajes, stream: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
  } catch (e) {
    throw new KieError(`No se pudo contactar con ${nombre} (${e instanceof Error ? e.name : "error de red"})`);
  }
  const tipo = res.headers.get("content-type") ?? "";
  if (res.ok && tipo.includes("text/event-stream")) return leerSSE(res, onTexto);
  // Sin streaming (o error): se interpreta la respuesta entera.
  const bruto = await res.text();
  let json: unknown = null;
  try {
    json = bruto ? JSON.parse(bruto) : null;
  } catch {
    /* no JSON */
  }
  const texto = extraerTexto(json);
  if (res.ok && texto) {
    onTexto(texto);
    return texto;
  }
  const o = esObj(json) ? json : {};
  const err = esObj(o.error) ? o.error.message : o.error;
  const msg = [err, o.msg, o.message].find((x) => typeof x === "string") as string | undefined;
  throw new KieError(`${nombre} respondió ${res.status}: ${(msg ?? bruto).slice(0, 300)}`);
}

/**
 * Como `llamarClaude`, pero va entregando el texto según se genera. Solo cambia de proveedor si el fallo
 * ocurre antes de haber enviado texto (para no duplicar lo ya mostrado).
 */
export async function streamClaude(args: Args, onTexto: (t: string) => void): Promise<string> {
  let enviado = false;
  const emitir = (t: string) => {
    enviado = true;
    onTexto(t);
  };
  const kie = process.env.KIE_API_KEY?.trim();
  let ultimo: unknown = new KieError("Falta la variable de entorno KIE_API_KEY");
  if (kie) {
    for (let intento = 0; intento < 2; intento++) {
      try {
        return await streamProveedor(URL_KIE, { "x-api-key": `Bearer ${kie}` }, args, emitir, "Kie");
      } catch (e) {
        ultimo = e;
        if (enviado) throw e;
        if (intento === 0) await espera(3000);
      }
    }
  }
  const anth = process.env.ANTHROPIC_API_KEY?.trim();
  if (!anth) throw ultimo;
  console.warn("kie (stream): falló, usando Anthropic:", ultimo instanceof Error ? ultimo.message : ultimo);
  return streamProveedor("https://api.anthropic.com/v1/messages", { "x-api-key": anth }, args, emitir, "Anthropic");
}
