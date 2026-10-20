"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Send } from "lucide-react";
import { CONFIG } from "@/lib/config";

interface Turno {
  role: "user" | "assistant";
  content: string;
}

const D = CONFIG.demo;
const CLAVE = "setter-demo:visitante";

/** Quita la línea interna FASE (también mientras se está escribiendo). */
function limpiar(texto: string) {
  const lineas = texto.split(/\r?\n/);
  const out = lineas.filter((l, i) => {
    const t = l.trim().toUpperCase();
    if (/^FASE\s*:/.test(t)) return false;
    if (i === lineas.length - 1 && t && "FASE:".startsWith(t)) return false; // a medio escribir
    return true;
  });
  return out.map((l) => l.trim()).filter(Boolean);
}

/** Convierte las URLs en enlaces. */
function ConEnlaces({ texto }: { texto: string }) {
  const partes = texto.split(/(https?:\/\/\S+)/g);
  return (
    <>
      {partes.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            {D.enlaceLlamada && p.startsWith(D.enlaceLlamada) ? "Agendar llamada →" : p}
          </a>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </>
  );
}

function nuevoId() {
  try {
    return crypto.randomUUID();
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
  }
}

export default function DemoPage() {
  if (!D.activa) {
    return (
      <main className="grid h-dvh place-items-center bg-white p-6 text-center text-sm text-neutral-500">La demo no está disponible.</main>
    );
  }
  return <Demo />;
}

function Demo() {
  const [visitante, setVisitante] = useState<string | null>(null);
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [restantes, setRestantes] = useState<number | null>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let id = "";
    try {
      id = localStorage.getItem(CLAVE) ?? "";
      if (!id) {
        id = nuevoId();
        localStorage.setItem(CLAVE, id);
      }
    } catch {
      id = nuevoId();
    }
    setVisitante(id);
    fetch(`/api/demo?visitante=${encodeURIComponent(id)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        setTurnos(j.mensajes ?? []);
        setRestantes(j.restantes ?? null);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turnos, enviando]);

  const agotado = restantes !== null && restantes <= 0;

  const enviar = async () => {
    const t = texto.trim();
    if (!t || enviando || !visitante || agotado) return;
    const base: Turno[] = [...turnos, { role: "user", content: t }];
    setTurnos(base);
    setTexto("");
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitante, mensaje: t }),
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        if (j.error === "limite") {
          setRestantes(0);
          setTurnos(turnos);
          return;
        }
        throw new Error(j.error ?? "No se pudo responder");
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let resp = "";
      let fallo: string | null = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i: number;
        while ((i = buf.indexOf("\n")) >= 0) {
          const linea = buf.slice(0, i);
          buf = buf.slice(i + 1);
          if (!linea.trim()) continue;
          const ev = JSON.parse(linea);
          if (ev.t === "meta") setRestantes(ev.restantes);
          else if (ev.t === "d") resp += ev.x;
          else if (ev.t === "err") fallo = ev.e;
        }
        if (resp) setTurnos([...base, { role: "assistant", content: resp }]);
      }
      if (fallo) throw new Error(fallo);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo responder");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <main className="flex h-dvh flex-col bg-white text-neutral-900" style={{ colorScheme: "light" }}>
      <header className="flex items-center gap-3 border-b border-neutral-200 px-4 py-3">
        <div className="relative">
          <div className="grid size-10 place-items-center rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 p-[2px]">
            <div className="grid size-full place-items-center rounded-full bg-white text-sm font-bold">{D.iniciales}</div>
          </div>
          <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-white bg-emerald-500" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">Setter IA · {D.negocio}</p>
          <p className="text-xs text-neutral-500">Demo en directo · responde como en Instagram</p>
        </div>
      </header>

      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
        Estás hablando con una IA. Demo limitada a {20} mensajes por persona.
        {restantes !== null && !agotado && <> Te quedan <strong>{restantes}</strong>.</>}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto flex max-w-2xl flex-col gap-1">
          {!turnos.length && (
            <div className="mx-auto my-10 max-w-sm text-center text-sm text-neutral-500">
              <p className="mb-2 text-base font-semibold text-neutral-800">Prueba el setter como si fueras un lead</p>
              Escríbele como le escribiría alguien a tu Instagram. Por ejemplo: <em>«hola, me interesa lo de captar clientes»</em>.
            </div>
          )}
          {turnos.map((t, i) => {
            const lineas = t.role === "assistant" ? limpiar(t.content) : [t.content];
            const yo = t.role === "user";
            return (
              <div key={i} className={`mt-2 flex flex-col gap-1 ${yo ? "items-end" : "items-start"}`}>
                {lineas.map((l, j) => (
                  <div
                    key={j}
                    className={`max-w-[80%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 text-[15px] leading-snug ${
                      yo ? "bg-[#3797f0] text-white" : "bg-neutral-100 text-neutral-900"
                    }`}
                  >
                    <ConEnlaces texto={l} />
                  </div>
                ))}
              </div>
            );
          })}
          {enviando && turnos[turnos.length - 1]?.role === "user" && (
            <div className="mt-2 flex items-center gap-1 self-start rounded-3xl bg-neutral-100 px-4 py-3" aria-label="Escribiendo">
              {[0, 1, 2].map((k) => (
                <span key={k} className="size-1.5 animate-bounce rounded-full bg-neutral-400" style={{ animationDelay: `${k * 150}ms` }} />
              ))}
            </div>
          )}
          {error && <p role="alert" className="mt-2 self-center text-xs text-red-600">{error}</p>}
          {agotado && (
            <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-neutral-200 p-4 text-center text-sm">
              <p className="font-semibold">Has llegado al límite de la demo</p>
              <p className="mt-1 text-neutral-500">Si quieres ver cómo quedaría un setter así en tu Instagram, con tu tono y tus mensajes:</p>
              {D.enlaceLlamada && (
                <a href={D.enlaceLlamada} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-full bg-neutral-900 px-4 py-2 font-medium text-white">
                  Agendar llamada con {D.persona}
                </a>
              )}
            </div>
          )}
          <div ref={fin} />
        </div>
      </div>

      <div className="border-t border-neutral-200 px-3 py-3">
        <div className="mx-auto flex max-w-2xl items-center gap-2 rounded-full border border-neutral-300 px-4 py-1.5">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && enviar()}
            maxLength={600}
            disabled={agotado || !visitante}
            placeholder={agotado ? "Demo terminada" : "Mensaje…"}
            aria-label="Mensaje"
            className="min-w-0 flex-1 bg-transparent py-1.5 text-[15px] outline-none placeholder:text-neutral-400"
          />
          <button
            type="button"
            onClick={enviar}
            disabled={enviando || !texto.trim() || agotado}
            className="font-semibold text-[#3797f0] disabled:opacity-40"
            aria-label="Enviar"
          >
            {enviando ? <Loader2 className="size-5 animate-spin" /> : <Send className="size-5" />}
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-neutral-400">
          Las conversaciones se guardan para mejorar el servicio. No compartas datos sensibles.
        </p>
      </div>
    </main>
  );
}
