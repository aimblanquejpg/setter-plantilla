"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { FileText, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { fmtDateTime, fmtDay } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";

const PAGE = 50;

interface InformeFila {
  id: string | number;
  cuenta_id: string;
  titulo: string;
  periodo_desde: string | null;
  periodo_hasta: string | null;
  created_at: string;
}

function periodoTexto(i: Pick<InformeFila, "periodo_desde" | "periodo_hasta">) {
  const { periodo_desde: d, periodo_hasta: h } = i;
  if (d && h) return d === h ? fmtDay(d) : `${fmtDay(d)} – ${fmtDay(h)}`;
  if (d) return `Desde ${fmtDay(d)}`;
  if (h) return `Hasta ${fmtDay(h)}`;
  return "Sin periodo";
}

export function Informes({
  cuentaIds,
  scope,
  nombre,
  refreshKey = 0,
}: {
  cuentaIds: string[];
  scope: string;
  nombre: (id: string) => string;
  refreshKey?: number;
}) {
  const supabase = useMemo(() => createClient(), []);
  const ids = useMemo(() => (scope === "all" ? cuentaIds : [scope]), [scope, cuentaIds]);
  const idsKey = ids.join(",");
  const showCuenta = scope === "all";

  const [items, setItems] = useState<InformeFila[]>([]);
  const [loading, setLoading] = useState(true);
  const [hayMas, setHayMas] = useState(false);
  const [error, setError] = useState(false);
  const [abierto, setAbierto] = useState<InformeFila | null>(null);

  const cargar = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(false);
      const { data, error } = await supabase
        .from("informes")
        // Sin `contenido`: solo se descarga al abrir el informe.
        .select("id, cuenta_id, titulo, periodo_desde, periodo_hasta, created_at")
        .in("cuenta_id", idsKey ? idsKey.split(",") : [])
        .order("created_at", { ascending: false })
        .range(offset, offset + PAGE - 1);
      if (error) {
        console.error(error);
        setError(true);
      } else {
        const rows = (data ?? []) as InformeFila[];
        setItems((prev) => (offset === 0 ? rows : [...prev, ...rows]));
        setHayMas(rows.length === PAGE);
      }
      setLoading(false);
    },
    [supabase, idsKey],
  );

  useEffect(() => {
    setItems([]);
    cargar(0);
  }, [cargar, refreshKey]);

  return (
    <section aria-label="Informes" className="space-y-3">
      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          No se han podido cargar los informes.
          <Button size="sm" variant="outline" onClick={() => cargar(0)}>Reintentar</Button>
        </div>
      )}

      {!error && !loading && !items.length && (
        <Card className="items-center gap-2 py-12 text-center text-sm text-muted-foreground">
          <FileText className="size-8 opacity-50" />
          Todavía no hay informes para {showCuenta ? "ninguna cuenta" : "esta cuenta"}.
        </Card>
      )}

      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              onClick={() => setAbierto(i)}
              className="w-full rounded-xl border bg-card p-4 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                <span className="font-medium">{i.titulo}</span>
                <time className="shrink-0 text-xs text-muted-foreground">{fmtDateTime(i.created_at)}</time>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>Periodo: {periodoTexto(i)}</span>
                {showCuenta && <Badge className="border-transparent bg-muted/60 text-foreground">{nombre(i.cuenta_id)}</Badge>}
              </div>
            </button>
          </li>
        ))}
      </ul>

      {loading && (
        <div className="flex justify-center py-6">
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        </div>
      )}
      {hayMas && !loading && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" onClick={() => cargar(items.length)}>
            Ver más
          </Button>
        </div>
      )}

      <InformeSheet informe={abierto} cuentaNombre={abierto ? nombre(abierto.cuenta_id) : ""} onClose={() => setAbierto(null)} />
    </section>
  );
}

function InformeSheet({ informe, cuentaNombre, onClose }: { informe: InformeFila | null; cuentaNombre: string; onClose: () => void }) {
  const supabase = useMemo(() => createClient(), []);
  const [contenido, setContenido] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const id = informe?.id;
  const cuentaId = informe?.cuenta_id;

  useEffect(() => {
    if (id === undefined || !cuentaId) return;
    let cancelled = false;
    setContenido(null);
    setError(false);
    supabase
      .from("informes")
      .select("contenido")
      .eq("id", id)
      .eq("cuenta_id", cuentaId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error || !data) setError(true);
        else setContenido((data as { contenido: string }).contenido ?? "");
      });
    return () => {
      cancelled = true;
    };
  }, [supabase, id, cuentaId]);

  return (
    <Sheet open={!!informe} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-2xl">
        {informe && (
          <>
            <div className="space-y-1.5 pr-8">
              <SheetTitle className="text-lg leading-snug">{informe.titulo}</SheetTitle>
              <SheetDescription>
                {cuentaNombre} · Periodo: {periodoTexto(informe)} · {fmtDateTime(informe.created_at)}
              </SheetDescription>
            </div>
            <div className="-mr-2 flex-1 overflow-y-auto pr-2">
              {error ? (
                <p className="text-sm text-destructive">No se ha podido cargar el informe.</p>
              ) : contenido === null ? (
                <div className="flex justify-center py-10">
                  <Loader2 className="size-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <article className="prose prose-invert prose-sm max-w-none break-words prose-headings:scroll-mt-4 prose-table:block prose-table:overflow-x-auto">
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      a: ({ node: _n, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
                    }}
                  >
                    {contenido}
                  </ReactMarkdown>
                </article>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
