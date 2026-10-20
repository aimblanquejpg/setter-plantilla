"use client";

import { useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

interface Coste {
  mes: string;
  respuestas: number;
  respaldo: number;
  creditos_kie: number;
  usd_lista: number;
}

const usd = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

/** Tarjeta con el gasto de IA del mes en curso. */
export function CosteMes() {
  const [c, setC] = useState<Coste | null>(null);
  useEffect(() => {
    fetch("/api/coste", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setC)
      .catch(() => {});
  }, []);
  if (!c) return null;
  const mes = new Date(`${c.mes}-15`).toLocaleDateString("es-ES", { month: "long" });
  const porRespuesta = c.respuestas ? c.usd_lista / c.respuestas : 0;
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-3 py-4">
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-lg bg-amber-400/15 text-amber-400"><Coins className="size-5" /></div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">IA en {mes}</p>
            <p className="text-lg font-semibold">{c.respuestas.toLocaleString("es-ES")} respuestas</p>
          </div>
        </div>
        <Dato titulo="Coste máximo estimado" valor={usd(c.usd_lista)} nota="a precio oficial de Anthropic" />
        <Dato titulo="Por respuesta" valor={usd(porRespuesta)} />
        <Dato titulo="Créditos de Kie" valor={c.creditos_kie.toLocaleString("es-ES", { maximumFractionDigits: 1 })} nota="lo que gastas de verdad en Kie" />
        <Dato titulo="Respuestas por respaldo" valor={`${c.respaldo}`} nota="Kie caído → Anthropic" />
      </CardContent>
    </Card>
  );
}

function Dato({ titulo, valor, nota }: { titulo: string; valor: string; nota?: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{titulo}</p>
      <p className="font-semibold tabular-nums">{valor}</p>
      {nota && <p className="text-[11px] text-muted-foreground">{nota}</p>}
    </div>
  );
}

interface MesHist extends Coste {
  tokens: number;
  input_tokens: number;
  output_tokens: number;
  cache_write_tokens: number;
  cache_read_tokens: number;
}

const num = (n: number) => n.toLocaleString("es-ES");

/** Sección «Coste IA»: gasto y tokens por mes. */
export function CosteIA() {
  const [meses, setMeses] = useState<MesHist[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch("/api/coste?historico=1", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((j) => setMeses(j.meses))
      .catch(() => setError(true));
  }, []);
  if (error) return <p className="text-sm text-destructive">No se ha podido cargar el coste.</p>;
  if (!meses) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  if (!meses.length) return <p className="text-sm text-muted-foreground">Todavía no hay uso registrado.</p>;
  const total = meses.reduce((a, m) => a + m.usd_lista, 0);
  return (
    <div className="space-y-4">
      <CosteMes />
      <Card>
        <CardContent className="overflow-x-auto py-4">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="py-2 pr-4 font-medium">Mes</th>
                <th className="py-2 pr-4 text-right font-medium">Respuestas</th>
                <th className="py-2 pr-4 text-right font-medium">Tokens totales</th>
                <th className="py-2 pr-4 text-right font-medium" title="Entrada nueva + escrita en caché">Entrada</th>
                <th className="py-2 pr-4 text-right font-medium" title="Prompt reutilizado de la caché (10% del precio)">Desde caché</th>
                <th className="py-2 pr-4 text-right font-medium">Salida</th>
                <th className="py-2 pr-4 text-right font-medium">Créditos Kie</th>
                <th className="py-2 pr-4 text-right font-medium">Respaldo</th>
                <th className="py-2 text-right font-medium">Coste máx.</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {meses.map((m) => (
                <tr key={m.mes} className="border-b last:border-0">
                  <td className="py-2 pr-4 capitalize">{new Date(`${m.mes}-15`).toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</td>
                  <td className="py-2 pr-4 text-right">{num(m.respuestas)}</td>
                  <td className="py-2 pr-4 text-right">{num(m.tokens)}</td>
                  <td className="py-2 pr-4 text-right">{num(m.input_tokens + m.cache_write_tokens)}</td>
                  <td className="py-2 pr-4 text-right">{num(m.cache_read_tokens)}</td>
                  <td className="py-2 pr-4 text-right">{num(m.output_tokens)}</td>
                  <td className="py-2 pr-4 text-right">{m.creditos_kie.toLocaleString("es-ES", { maximumFractionDigits: 1 })}</td>
                  <td className="py-2 pr-4 text-right">{num(m.respaldo)}</td>
                  <td className="py-2 text-right font-medium">{usd(m.usd_lista)}</td>
                </tr>
              ))}
            </tbody>
            {meses.length > 1 && (
              <tfoot>
                <tr className="border-t text-xs text-muted-foreground">
                  <td className="pt-2" colSpan={8}>Total</td>
                  <td className="pt-2 text-right font-medium text-foreground">{usd(total)}</td>
                </tr>
              </tfoot>
            )}
          </table>
          <p className="mt-3 text-xs text-muted-foreground">
            «Coste máx.» está calculado a precio oficial de Anthropic: con Kie pagas menos (lo real son los créditos de Kie). «Respaldo» son las respuestas que
            se dieron por Anthropic porque Kie falló. Solo cuenta las respuestas del setter (no la descripción de imágenes ni la transcripción de audios).
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
