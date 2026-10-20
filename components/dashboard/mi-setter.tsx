"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { fmtDateTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { useNombres } from "./nombres";
import { ProbarSetter } from "./probar-setter";
import { createClient } from "@/lib/supabase/client";

type Campo = "prompt" | "conocimiento" | "demo_prompt";
type Pestana = Campo | "probar";
const CAMPOS: { key: Pestana; label: string }[] = [
  { key: "prompt", label: "Prompt" },
  { key: "conocimiento", label: "Conocimiento" },
  { key: "probar", label: "Probar setter" },
  { key: "demo_prompt", label: "Demo web" },
];

function DemoInfo() {
  const url = typeof window !== "undefined" ? `${window.location.origin}/demo` : "/demo";
  const html = `<iframe src="${url}" style="width:100%;height:680px;border:0;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.08)" loading="lazy" title="Prueba el setter IA"></iframe>`;
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="space-y-2 rounded-lg border px-3 py-3 text-sm">
      <p>
        Este es el prompt de la <strong>demo pública</strong>: <a href="/demo" target="_blank" className="underline underline-offset-4">{url}</a>. Límite de 20
        mensajes por persona, 40 por conexión al día y 400 en total al día.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{html}</code>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            navigator.clipboard.writeText(html).then(() => setCopiado(true));
          }}
        >
          {copiado ? "Copiado" : "Copiar HTML para la web"}
        </Button>
      </div>
    </div>
  );
}

function NombreSetter() {
  const { setter, recargar } = useNombres();
  const [valor, setValor] = useState(setter);
  const [estado, setEstado] = useState<"" | "guardando" | "ok" | "error">("");
  const [errNombre, setErrNombre] = useState("");
  useEffect(() => setValor(setter), [setter]);
  const guardar = async () => {
    setEstado("guardando");
    try {
      const r = await fetch("/api/setter-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campo: "nombre_setter", valor, base_updated_at: null }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      recargar();
      setEstado("ok");
    } catch (e) {
      setErrNombre(e instanceof Error ? e.message : "Error");
      setEstado("error");
    }
  };
  const cambiado = valor.trim() !== setter && valor.trim().length > 0;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label htmlFor="nombre-setter" className="text-sm text-muted-foreground">Nombre del setter</label>
      <Input
        id="nombre-setter"
        value={valor}
        maxLength={40}
        onChange={(e) => {
          setValor(e.target.value);
          setEstado("");
        }}
        className="h-8 w-48"
      />
      <Button size="sm" variant="outline" onClick={guardar} disabled={!cambiado || estado === "guardando"}>
        {estado === "guardando" ? <Loader2 className="animate-spin" /> : "Guardar nombre"}
      </Button>
      {estado === "ok" && <span className="text-sm text-emerald-400">Guardado</span>}
      {estado === "error" && <span className="text-sm text-destructive">No se ha podido guardar: {errNombre}</span>}
    </div>
  );
}

function Contrasena() {
  const [abierto, setAbierto] = useState(false);
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [estado, setEstado] = useState<"" | "guardando" | "ok">("");
  const [err, setErr] = useState("");
  const guardar = async () => {
    setErr("");
    if (p1.length < 8) return setErr("Mínimo 8 caracteres");
    if (p1 !== p2) return setErr("Las contraseñas no coinciden");
    setEstado("guardando");
    const { error } = await createClient().auth.updateUser({ password: p1 });
    if (error) {
      setErr(error.message);
      setEstado("");
    } else {
      setEstado("ok");
      setP1("");
      setP2("");
    }
  };
  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="self-start text-xs text-muted-foreground underline-offset-4 hover:underline">
        Crear o cambiar mi contraseña de acceso
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input type="password" autoComplete="new-password" placeholder="Nueva contraseña" value={p1} onChange={(e) => setP1(e.target.value)} className="h-8 w-44" />
      <Input type="password" autoComplete="new-password" placeholder="Repítela" value={p2} onChange={(e) => setP2(e.target.value)} className="h-8 w-44" />
      <Button size="sm" variant="outline" onClick={guardar} disabled={estado === "guardando"}>
        {estado === "guardando" ? <Loader2 className="animate-spin" /> : "Guardar contraseña"}
      </Button>
      {estado === "ok" && <span className="text-sm text-emerald-400">Contraseña guardada</span>}
      {err && <span className="text-sm text-destructive">{err}</span>}
    </div>
  );
}

export function MiSetter() {
  const [guardado, setGuardado] = useState<Record<Campo, string>>({ prompt: "", conocimiento: "", demo_prompt: "" });
  const [texto, setTexto] = useState<Record<Campo, string>>({ prompt: "", conocimiento: "", demo_prompt: "" });
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [tab, setTab] = useState<Campo>("prompt");
  const [probar, setProbar] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  const subirArchivo = async (f: File) => {
    setSubiendo(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("archivo", f);
      const r = await fetch("/api/extraer-texto", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se ha podido leer el archivo.");
      const bloque = `=== DOCUMENTO: ${f.name} ===\n${j.texto}\n=== FIN DE ${f.name} ===`;
      setTexto((t) => ({ ...t, conocimiento: `${t.conocimiento.trimEnd()}\n\n${bloque}\n` }));
      setOk(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido leer el archivo.");
    }
    setSubiendo(false);
  };

  const cargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      const r = await fetch("/api/setter-config", { cache: "no-store" });
      if (!r.ok) throw new Error();
      const j = await r.json();
      const v = { prompt: j.prompt as string, conocimiento: j.conocimiento as string, demo_prompt: (j.demo_prompt ?? "") as string };
      setGuardado(v);
      setTexto(v);
      setUpdatedAt(j.updated_at);
    } catch {
      setError("No se ha podido cargar la configuración.");
    }
    setCargando(false);
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const sucio = (c: Campo) => !cargando && texto[c] !== guardado[c];
  const sinGuardar = sucio("prompt") || sucio("conocimiento") || sucio("demo_prompt");

  // Avisa al cerrar o recargar la pestaña con cambios sin guardar.
  useEffect(() => {
    if (!sinGuardar) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", f);
    return () => window.removeEventListener("beforeunload", f);
  }, [sinGuardar]);

  const guardar = async () => {
    setGuardando(true);
    setError(null);
    setOk(false);
    try {
      const r = await fetch("/api/setter-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campo: tab, valor: texto[tab], base_updated_at: updatedAt }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se ha podido guardar.");
      setGuardado((g) => ({ ...g, [tab]: texto[tab] }));
      if (tab !== "demo_prompt") setUpdatedAt(j.updated_at);
      setOk(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido guardar.");
    }
    setGuardando(false);
  };

  return (
    <Card>
      <CardHeader className="gap-2">
        <CardTitle>Mi setter</CardTitle>
        <NombreSetter />
        <Contrasena />
        <p className="text-xs text-muted-foreground">
          {updatedAt ? `Última modificación: ${fmtDateTime(updatedAt)}` : "Sin guardar todavía"}
        </p>
        <div role="tablist" aria-label="Campo" className="flex gap-1 border-b">
          {CAMPOS.map((c) => (
            <button
              key={c.key}
              role="tab"
              type="button"
              aria-selected={c.key === "probar" ? probar : !probar && tab === c.key}
              onClick={() => {
                if (c.key === "probar") setProbar(true);
                else {
                  setProbar(false);
                  setTab(c.key);
                }
                setOk(false);
              }}
              className={cn(
                "-mb-px border-b-2 px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                (c.key === "probar" ? probar : !probar && tab === c.key)
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {c.label}
              {c.key !== "probar" && sucio(c.key) && <span className="ml-1.5 text-amber-400" title="Cambios sin guardar">●</span>}
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {probar && !cargando && <ProbarSetter prompt={texto.prompt} conocimiento={texto.conocimiento} />}
        <div className={cn("space-y-3", probar && "hidden")}>
        {tab === "prompt" && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-400/40 bg-amber-400/10 px-3 py-2 text-sm text-amber-300">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            No borres la PARTE 7 (línea FASE) ni el formato de salida: el registro de fases depende de ello.
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
            {error}
            {!guardando && !sinGuardar && <Button size="sm" variant="outline" onClick={cargar}>Reintentar</Button>}
          </div>
        )}
        {tab === "demo_prompt" && !cargando && <DemoInfo />}
        {tab === "conocimiento" && !cargando && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
              {subiendo ? <Loader2 className="size-4 animate-spin" /> : <FileUp className="size-4" />}
              {subiendo ? "Leyendo archivo…" : "Añadir archivo"}
              <input
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className="sr-only"
                disabled={subiendo}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) subirArchivo(f);
                }}
              />
            </label>
            PDF, Word o TXT. Su texto se añade al final; revísalo y dale a Guardar.
          </div>
        )}
        {cargando ? (
          <div className="flex justify-center py-16"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>
        ) : (
          <textarea
            value={texto[tab]}
            onChange={(e) => {
              setTexto((t) => ({ ...t, [tab]: e.target.value }));
              setOk(false);
            }}
            spellCheck={false}
            aria-label={tab === "prompt" ? "Prompt del setter" : tab === "conocimiento" ? "Conocimiento del setter" : "Prompt de la demo web"}
            className="min-h-[55dvh] w-full resize-y rounded-lg border bg-background p-3 font-mono text-sm leading-relaxed outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm" aria-live="polite">
            {sinGuardar ? (
              <span className="text-amber-400">
                Tienes cambios sin guardar{sucio(tab) ? "" : " en otra pestaña"}
              </span>
            ) : ok ? (
              <span className="text-emerald-400">Guardado</span>
            ) : null}
          </span>
          <div className="flex gap-2">
            {sucio(tab) && (
              <Button variant="ghost" onClick={() => setTexto((t) => ({ ...t, [tab]: guardado[tab] }))} disabled={guardando}>
                Descartar
              </Button>
            )}
            <Button onClick={guardar} disabled={!sucio(tab) || guardando}>
              {guardando && <Loader2 className="animate-spin" />} Guardar
            </Button>
          </div>
        </div>
        </div>
      </CardContent>
    </Card>
  );
}
