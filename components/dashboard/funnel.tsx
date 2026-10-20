import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FASES } from "@/lib/fases";
import type { Metrics } from "@/lib/metrics";
import { fmtInt } from "./format";

export function Funnel({ m }: { m: Metrics }) {
  const counts = [m.leads, m.diagnosticados, m.ofertas, m.agendados];
  const max = Math.max(...counts, 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Embudo</CardTitle>
        <CardDescription>Leads del periodo y % de caída entre fases</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="space-y-1">
          {FASES.map((f, i) => {
            const n = counts[i];
            const prev = i > 0 ? counts[i - 1] : null;
            const drop = prev && prev > 0 ? (1 - n / prev) * 100 : null;
            const ofLeads = m.leads > 0 ? (n / m.leads) * 100 : null;
            return (
              <li key={f.key}>
                {i > 0 && (
                  <div className="flex justify-center py-1 text-xs text-muted-foreground">
                    {drop === null ? (
                      "—"
                    ) : drop >= 0 ? (
                      <span>
                        ↓ <span className="font-medium text-rose-300">−{drop.toFixed(1).replace(".", ",")} %</span> de caída
                      </span>
                    ) : (
                      <span>
                        ↑ <span className="font-medium text-amber-300">+{Math.abs(drop).toFixed(1).replace(".", ",")} %</span> (más que la fase anterior)
                      </span>
                    )}
                  </div>
                )}
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: f.color }} aria-hidden />
                    {f.label}
                  </span>
                  <span className="tabular-nums">
                    <strong>{fmtInt(n)}</strong>
                    {ofLeads !== null && i > 0 && (
                      <span className="ml-2 text-xs text-muted-foreground">{ofLeads.toFixed(1).replace(".", ",")} % de leads</span>
                    )}
                  </span>
                </div>
                <div className="h-9 rounded-md bg-muted/40">
                  <div
                    className="mx-auto h-full rounded-md transition-[width] duration-500"
                    style={{ width: `${Math.max((n / max) * 100, n > 0 ? 3 : 0)}%`, background: f.color }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}
