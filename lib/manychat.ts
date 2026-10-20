import "server-only";

export class ManychatError extends Error {}

export const CAMPO_FASE = "AI > Fase";
export const CAMPO_PAUSADO = "AI > Pausado";
export const ETIQUETA_AGENDADO = "IA Agendado";

/** Escribe un custom field de un subscriber en ManyChat. `valor` vacío limpia el campo. */
export async function setCustomField(subscriberId: string, campo: string, valor: string): Promise<void> {
  const key = process.env.MANYCHAT_API_KEY?.trim();
  if (!key) throw new ManychatError("Falta la variable de entorno MANYCHAT_API_KEY");

  let res: Response;
  try {
    res = await fetch("https://api.manychat.com/fb/subscriber/setCustomFieldByName", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ subscriber_id: subscriberId, field_name: campo, field_value: valor }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new ManychatError(`No se pudo contactar con ManyChat (${e instanceof Error ? e.name : "error de red"})`);
  }
  const json = (await res.json().catch(() => null)) as { status?: string; message?: string } | null;
  if (!res.ok || json?.status !== "success") {
    throw new ManychatError(`ManyChat respondió ${res.status}: ${(json?.message ?? "error").toString().slice(0, 200)}`);
  }
}

/** Añade una etiqueta (ya creada en ManyChat) a un subscriber. */
export async function addTag(subscriberId: string, tag: string): Promise<void> {
  const key = process.env.MANYCHAT_API_KEY?.trim();
  if (!key) throw new ManychatError("Falta la variable de entorno MANYCHAT_API_KEY");
  const res = await fetch("https://api.manychat.com/fb/subscriber/addTagByName", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ subscriber_id: subscriberId, tag_name: tag }),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  }).catch((e) => {
    throw new ManychatError(`No se pudo contactar con ManyChat (${e instanceof Error ? e.name : "error de red"})`);
  });
  const json = (await res.json().catch(() => null)) as { status?: string; message?: string } | null;
  if (!res.ok || json?.status !== "success") {
    throw new ManychatError(`ManyChat respondió ${res.status}: ${(json?.message ?? "error").toString().slice(0, 200)}`);
  }
}

/**
 * Envía un mensaje de texto al lead por Instagram desde la cuenta de ManyChat. Fuera de la ventana de 24 h
 * se usa la etiqueta HUMAN_AGENT (Meta la permite hasta 7 días para respuestas escritas por una persona).
 */
export async function enviarTexto(subscriberId: string, texto: string, humanAgent: boolean, canal = "instagram"): Promise<void> {
  const key = process.env.MANYCHAT_API_KEY?.trim();
  if (!key) throw new ManychatError("Falta la variable de entorno MANYCHAT_API_KEY");
  const cuerpo: Record<string, unknown> = {
    subscriber_id: Number(subscriberId) || subscriberId,
    data: { version: "v2", content: { type: canal === "whatsapp" ? "whatsapp" : "instagram", messages: [{ type: "text", text: texto }] } },
  };
  if (humanAgent) cuerpo.message_tag = "HUMAN_AGENT";
  const res = await fetch("https://api.manychat.com/fb/sending/sendContent", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify(cuerpo),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  }).catch((e) => {
    throw new ManychatError(`No se pudo contactar con ManyChat (${e instanceof Error ? e.name : "error de red"})`);
  });
  const json = (await res.json().catch(() => null)) as { status?: string; message?: string; details?: unknown } | null;
  if (!res.ok || json?.status !== "success") {
    const extra = json?.details ? ` ${JSON.stringify(json.details).slice(0, 200)}` : "";
    throw new ManychatError(`ManyChat respondió ${res.status}: ${(json?.message ?? "error").toString().slice(0, 200)}${extra}`);
  }
}
