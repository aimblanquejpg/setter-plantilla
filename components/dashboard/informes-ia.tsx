"use client";

import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Loader2, Send, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { dayKey } from "@/lib/dates";
import type { Cuenta } from "@/lib/types";

const PERIODOS = [
  { key: "hoy", label: "Hoy" },
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
  { key: "mes", label: "Este mes" },
  { key: "custom", label: "Personalizado" },
] as const;

type Periodo = (typeof PERIODOS)[number]["key"];

function useCuenta(cuentas: Cuenta[], scope: string) {
  const [cuentaId, setCuentaId] = useState(scope !== "all" ? scope : (cuentas[0]?.id ?? ""));
  useEffect(() => {
    if (scope !== "all") setCuentaId(scope);
  }, [scope]);
  return [cuentaId, setCuentaId] as const;
}

function SelectorCuenta({ cuentas, scope, value, onChange }: { cuentas: Cuenta[]; scope: string; value: string; onChange: (v: string) => void }) {
  if (scope !== "all" || cuentas.length < 2) return null;
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="sm:w-56" aria-label="Cuenta del informe"><SelectValue /></SelectTrigger>
      <SelectContent>
        {cuentas.map((c) => <SelectItem key={c.id} value={c.id}>{c.nombre}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function Fechas({ custom, setCustom }: { custom: { from: string; to: string }; setCustom: (c: { from: string; to: string }) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Input type="date" className="w-40" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom({ ...custom, from: e.target.value })} aria-label="Desde" />
      <span className="text-muted-foreground">→</span>
      <Input type="date" className="w-40" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom({ ...custom, to: e.target.value })} aria-label="Hasta" />
    </div>
  );
}

export function GenerarInforme({ cuentas, scope, onGenerado }: { cuentas: Cuenta[]; scope: string; onGenerado: () => void }) {
  const [cuentaId, setCuentaId] = useCuenta(cuentas, scope);
  const [preset, setPreset] = useState<Periodo>("7d");
  const hoy = dayKey(new Date());
  const [custom, setCustom] = useState({ from: hoy, to: hoy });
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const generar = async () => {
    setGenerando(true);
    setError(null);
    setOk(null);
    try {
      const r = await fetch("/api/informes/generar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cuenta_id: cuentaId, preset, ...(preset === "custom" && { desde: custom.from, hasta: custom.to }) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se pudo generar el informe");
      setOk(j.titulo);
      onGenerado();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el informe");
    }
    setGenerando(false);
  };

  return (
    <Card>
      <CardHeader><CardTitle>Generar informe</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SelectorCuenta cuentas={cuentas} scope={scope} value={cuentaId} onChange={setCuentaId} />
          <div role="group" aria-label="Periodo del informe" className="flex flex-wrap gap-1.5">
            {PERIODOS.map((p) => (
              <Button key={p.key} size="sm" aria-pressed={preset === p.key} variant={preset === p.key ? "default" : "outline"} onClick={() => setPreset(p.key)}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>
        {preset === "custom" && <Fechas custom={custom} setCustom={setCustom} />}
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={generar} disabled={generando || !cuentaId}>
            {generando ? <Loader2 className="animate-spin" /> : <Sparkles />} {generando ? "Generando…" : "Generar"}
          </Button>
          {generando && <span className="text-xs text-muted-foreground">Puede tardar un par de minutos.</span>}
          {ok && <span className="text-sm text-emerald-400">Informe guardado: {ok}</span>}
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  );
}

interface Msg {
  role: "user" | "assistant";
  content: string;
  periodo?: { desde: string; hasta: string };
}

const HIST = "setter-dashboard:asistente:v1";

export function Asistente({ cuentas, scope }: { cuentas: Cuenta[]; scope: string }) {
  const [cuentaId, setCuentaId] = useCuenta(cuentas, scope);
  const [preset, setPreset] = useState<Periodo | "auto">("auto");
  const hoy = dayKey(new Date());
  const [custom, setCustom] = useState({ from: hoy, to: hoy });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fin = useRef<HTMLDivElement>(null);

  // El historial dura lo que dure la sesión de la pestaña.
  useEffect(() => {
    try {
      const h = JSON.parse(sessionStorage.getItem(HIST) ?? "[]");
      if (Array.isArray(h)) setMsgs(h);
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(HIST, JSON.stringify(msgs));
    } catch {}
    fin.current?.scrollIntoView({ block: "end" });
  }, [msgs]);

  const enviar = async () => {
    const pregunta = texto.trim();
    if (!pregunta || enviando) return;
    const siguiente: Msg[] = [...msgs, { role: "user", content: pregunta }];
    setMsgs(siguiente);
    setTexto("");
    setEnviando(true);
    setError(null);
    try {
      const r = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cuenta_id: cuentaId,
          preset,
          ...(preset === "custom" && { desde: custom.from, hasta: custom.to }),
          mensajes: siguiente.slice(-20).map(({ role, content }) => ({ role, content })),
        }),
      });
      if (!r.ok || !r.body) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error ?? "No se pudo responder");
      }
      // Va pintando la respuesta según llega.
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let texto = "";
      let per: { desde: string; hasta: string } | undefined;
      let fallo: string | null = null;
      const pintar = () => setMsgs([...siguiente, { role: "assistant", content: texto || "…", periodo: per }]);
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
          if (ev.t === "meta") per = ev.periodo;
          else if (ev.t === "d") texto += ev.x;
          else if (ev.t === "err") fallo = ev.e;
        }
        if (texto) pintar();
      }
      if (fallo) {
        if (!texto) setMsgs(siguiente);
        throw new Error(fallo);
      }
      if (!texto) throw new Error("No se pudo responder");
      pintar();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo responder");
    }
    setEnviando(false);
  };

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex items-center justify-between">
          <CardTitle>Asistente</CardTitle>
          {msgs.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => setMsgs([])}><Trash2 /> Borrar chat</Button>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SelectorCuenta cuentas={cuentas} scope={scope} value={cuentaId} onChange={setCuentaId} />
          <div role="group" aria-label="Periodo del asistente" className="flex flex-wrap gap-1.5">
            <Button size="sm" aria-pressed={preset === "auto"} variant={preset === "auto" ? "default" : "outline"} onClick={() => setPreset("auto")}>
              Automático
            </Button>
            {PERIODOS.map((p) => (
              <Button key={p.key} size="sm" aria-pressed={preset === p.key} variant={preset === p.key ? "default" : "outline"} onClick={() => setPreset(p.key)}>
                {p.label}
              </Button>
            ))}
          </div>
        </div>
        {preset === "custom" && <Fechas custom={custom} setCustom={setCustom} />}
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="max-h-[55dvh] min-h-40 space-y-3 overflow-y-auto pr-1">
          {!msgs.length && (
            <p className="text-sm text-muted-foreground">
              Pregunta lo que quieras: «cómo va la semana», «por qué no agendan», «qué objeciones se repiten este mes»…
              En modo automático el periodo se deduce de la pregunta.
            </p>
          )}
          {msgs.map((m, i) => (
            <div key={i} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[90%] rounded-2xl px-3.5 py-2 text-sm", m.role === "user" ? "bg-primary text-primary-foreground" : "bg-muted")}>
                {m.role === "user" ? (
                  <span className="whitespace-pre-wrap break-words">{m.content}</span>
                ) : (
                  <article className="prose prose-invert prose-sm max-w-none break-words prose-table:block prose-table:overflow-x-auto">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                  </article>
                )}
                {m.periodo && <p className="mt-1 text-[11px] text-muted-foreground">Periodo: {m.periodo.desde} → {m.periodo.hasta}</p>}
              </div>
            </div>
          ))}
          {enviando && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Analizando datos…</div>}
          <div ref={fin} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            enviar();
          }}
        >
          <Input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Escribe tu pregunta…" aria-label="Pregunta al asistente" disabled={enviando} />
          <Button type="submit" disabled={enviando || !texto.trim() || !cuentaId} aria-label="Enviar"><Send /></Button>
        </form>
      </CardContent>
    </Card>
  );
}
