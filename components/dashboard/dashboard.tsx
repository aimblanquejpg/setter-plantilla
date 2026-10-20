"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Coins, FileText, Flame, LayoutDashboard, LogOut, Menu, MessageSquare, RefreshCw, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { dayKey, PRESETS, type Preset } from "@/lib/dates";
import { downloadCsv, leadsToCsv } from "@/lib/csv";
import { computeMetrics, dailySeries } from "@/lib/metrics";
import type { Cuenta, Lead } from "@/lib/types";
import { DailyChart, TimingChart } from "./charts";
import { Funnel } from "./funnel";
import { KpiCards } from "./kpi-cards";
import { Bandeja } from "./bandeja";
import { Calientes } from "./calientes";
import { Informes } from "./informes";
import { Asistente, GenerarInforme } from "./informes-ia";
import { MiSetter } from "./mi-setter";
import { NombresProvider } from "./nombres";
import { CONFIG } from "@/lib/config";
import { CosteIA, CosteMes } from "./coste";
import { Avisos } from "./avisos";
import { LeadSheet } from "./lead-sheet";
import { filterLeads, LeadsTable } from "./leads-table";
import { useDashboardData } from "./use-dashboard-data";

type Tab = "resumen" | "calientes" | "leads" | "conversaciones" | "informes" | "coste" | "setter";
const SECCIONES: { key: Tab; label: string; icon: typeof Flame }[] = [
  { key: "resumen", label: "Resumen", icon: LayoutDashboard },
  { key: "calientes", label: "Leads calientes", icon: Flame },
  { key: "leads", label: "Leads", icon: Users },
  { key: "conversaciones", label: "Conversaciones", icon: MessageSquare },
  { key: "informes", label: "Informes", icon: FileText },
  { key: "coste", label: "Coste IA", icon: Coins },
  { key: "setter", label: "Mi setter", icon: Bot },
];
const STORE = "setter-dashboard:v1";

export function Dashboard({ email, cuentas, isAdmin }: { email: string; cuentas: Cuenta[]; isAdmin: boolean }) {
  const cuentaIds = useMemo(() => cuentas.map((c) => c.id), [cuentas]);
  const nombres = useMemo(() => new Map(cuentas.map((c) => [c.id, c.nombre])), [cuentas]);
  const nombre = useCallback((id: string) => nombres.get(id) ?? id, [nombres]);

  const [scope, setScope] = useState<string>(isAdmin && cuentas.length !== 1 ? "all" : (cuentas[0]?.id ?? ""));
  const [preset, setPreset] = useState<Preset>("7d");
  const today = dayKey(new Date());
  const [custom, setCustom] = useState({ from: today, to: today });
  const [search, setSearch] = useState("");
  const [fase, setFase] = useState("todas");
  const [selected, setSelected] = useState<Lead | null>(null);
  const [tab, setTab] = useState<Tab>("resumen");
  const [menu, setMenu] = useState(false);
  const [bump, setBump] = useState(0);
  const [bumpInformes, setBumpInformes] = useState(0);
  const [subInformes, setSubInformes] = useState<"informes" | "asistente">("informes");
  const [informesVisto, setInformesVisto] = useState(false);
  useEffect(() => {
    if (tab === "informes") setInformesVisto(true);
  }, [tab]);
  const [pausados, setPausados] = useState<Set<string>>(new Set());

  const [leadAbrir, setLeadAbrir] = useState<string | null>(null);
  useEffect(() => {
    const h = location.hash.slice(1);
    if (SECCIONES.some((x) => x.key === h)) setTab(h as Tab);
    // Enlaces de los avisos de Slack: ?lead=ID#conversaciones
    const lead = new URLSearchParams(location.search).get("lead");
    if (lead) {
      setLeadAbrir(lead);
      setTab("conversaciones");
    }
  }, []);
  useEffect(() => {
    fetch("/api/pausas", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setPausados(new Set<string>(j.pausados)))
      .catch(() => {});
  }, [bump]);

  // Recuerda la última selección (solo preferencia de cada navegador).
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      if (s.scope && (cuentaIds.includes(s.scope) || (s.scope === "all" && isAdmin))) setScope(s.scope);
      if (PRESETS.some((p) => p.key === s.preset)) setPreset(s.preset);
    } catch {}
  }, [cuentaIds, isAdmin]);
  useEffect(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ scope, preset }));
    } catch {}
  }, [scope, preset]);

  const data = useDashboardData({ cuentaIds, scope, preset, custom });
  const cur = useMemo(() => computeMetrics(data.leads), [data.leads]);
  const prev = useMemo(() => computeMetrics(data.prevLeads), [data.prevLeads]);
  const series = useMemo(() => dailySeries(data.leads, data.range), [data.leads, data.range]);

  const exportCsv = () => {
    const rows = filterLeads(data.leads, search, fase, nombre);
    downloadCsv(leadsToCsv(rows, nombre), `leads-${dayKey(new Date())}.csv`);
  };

  if (!cuentas.length) {
    return (
      <main className="mx-auto grid min-h-dvh max-w-md place-items-center px-4 text-center">
        <div className="space-y-4">
          <h1 className="text-xl font-semibold">Sin cuentas asignadas</h1>
          <p className="text-sm text-muted-foreground">
            {email} todavía no es miembro de ninguna cuenta. Pide acceso a quien gestiona el panel.
          </p>
          <SignOut />
        </div>
      </main>
    );
  }

  const showCuenta = scope === "all";
  const cuentaLabel = showCuenta ? "Todas las cuentas" : nombre(scope);
  const conPeriodo = tab === "resumen" || tab === "leads";
  const conCuenta = tab !== "conversaciones" && tab !== "setter" && tab !== "coste";
  const seccion = SECCIONES.find((x) => x.key === tab)!;

  const ir = (t: Tab) => {
    setTab(t);
    setMenu(false);
    try {
      history.replaceState(null, "", `#${t}`);
    } catch {}
  };

  const onAgendado = () => {
    setSelected((l) => (l ? { ...l, agendado: l.agendado ?? new Date().toISOString() } : l));
    setBump((n) => n + 1);
    data.reload();
  };
  const onPausa = (id: string, p: boolean) =>
    setPausados((prev) => {
      const n = new Set(prev);
      if (p) n.add(id);
      else n.delete(id);
      return n;
    });

  const nav = (
    <nav aria-label="Secciones" className="space-y-1">
      {SECCIONES.map(({ key, label, icon: Icon }) => (
        <button
          key={key}
          type="button"
          aria-current={tab === key ? "page" : undefined}
          onClick={() => ir(key)}
          className={cn(
            "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
            tab === key ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
          )}
        >
          <Icon className="size-4" /> {label}
        </button>
      ))}
    </nav>
  );

  return (
    <NombresProvider>
    <div className="min-h-dvh lg:pl-60">
      {/* Menú lateral fijo (escritorio) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 border-r bg-card p-4 lg:flex">
        <h1 className="px-3 pt-1 text-lg font-semibold tracking-tight">{CONFIG.nombrePanel}</h1>
        {nav}
        <div className="mt-auto space-y-1 border-t pt-3">
          <p className="truncate px-3 text-xs text-muted-foreground" title={email}>{email}</p>
          <SignOut />
        </div>
      </aside>

      {/* Menú desplegable (móvil) */}
      <div className="sticky top-0 z-30 border-b bg-card lg:hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-2">
          <button
            type="button"
            onClick={() => setMenu((m) => !m)}
            aria-expanded={menu}
            aria-label="Menú"
            className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            {menu ? <X className="size-4" /> : <Menu className="size-4" />}
            <seccion.icon className="size-4 text-muted-foreground" /> {seccion.label}
          </button>
          <SignOut />
        </div>
        {menu && <div className="border-t p-2">{nav}</div>}
      </div>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:py-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold tracking-tight">{seccion.label}</h2>
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs",
                data.live ? "text-emerald-400" : "text-muted-foreground",
              )}
              title={data.live ? "Recibiendo eventos en tiempo real" : "Conectando con tiempo real…"}
            >
              <span className={cn("size-1.5 rounded-full", data.live ? "animate-pulse bg-emerald-400" : "bg-muted-foreground")} />
              {data.live ? "En vivo" : "Conectando"}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Avisos
              onAbrir={(id) => {
                setLeadAbrir(id);
                ir("conversaciones");
              }}
            />
            <Button variant="ghost" size="icon" onClick={() => { data.reload(); setBump((n) => n + 1); }} aria-label="Actualizar datos" title="Actualizar">
              <RefreshCw className={cn(data.loading && "animate-spin")} />
            </Button>
          </div>
        </header>

        {conCuenta && (
          <section aria-label="Filtros" className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger className="sm:w-64" aria-label="Cuenta">
                  <SelectValue placeholder="Elige una cuenta" />
                </SelectTrigger>
                <SelectContent>
                  {isAdmin && <SelectItem value="all">Todas las cuentas</SelectItem>}
                  {cuentas.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nombre}
                      {c.instagram ? ` · @${c.instagram.replace(/^@/, "")}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {conPeriodo && (
                <div role="group" aria-label="Periodo" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0">
                  {PRESETS.map((p) => (
                    <Button key={p.key} aria-pressed={preset === p.key} size="sm" variant={preset === p.key ? "default" : "outline"} onClick={() => setPreset(p.key)}>
                      {p.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            {conPeriodo && preset === "custom" && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Input type="date" className="w-40" value={custom.from} max={custom.to} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="Desde" />
                <span className="text-muted-foreground">→</span>
                <Input type="date" className="w-40" value={custom.to} min={custom.from} onChange={(e) => e.target.value && setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="Hasta" />
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {conPeriodo ? <>{cuentaLabel} · Los leads se asignan al periodo por la fecha de su evento «inicio» · Zona horaria {CONFIG.zonaHoraria}</> : cuentaLabel}
            </p>
          </section>
        )}

        {conPeriodo && data.error && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
            {data.error}
            <Button size="sm" variant="outline" onClick={data.reload}>Reintentar</Button>
          </div>
        )}

        {tab === "resumen" && (
          <div className={cn("space-y-5 transition-opacity", data.loading && "opacity-60")}>
            <CosteMes />
            <KpiCards cur={cur} prev={prev} compare={data.prev !== null} />
            <div className="grid gap-5 lg:grid-cols-2">
              <Funnel m={cur} />
              <div className="space-y-5">
                <TimingChart m={cur} />
              </div>
            </div>
            <DailyChart data={series} />
          </div>
        )}

        {tab === "calientes" && (
          <Calientes
            nombre={nombre}
            showCuenta={showCuenta}
            scope={scope}
            refreshKey={bump}
            pausados={pausados}
            onOpen={setSelected}
            onAgendado={onAgendado}
            onPausa={onPausa}
          />
        )}

        {tab === "leads" && (
          <div className={cn("transition-opacity", data.loading && "opacity-60")}>
            <LeadsTable
              leads={data.leads}
              showCuenta={showCuenta}
              nombre={nombre}
              pausados={pausados}
              onSelect={setSelected}
              onExport={exportCsv}
              search={search}
              setSearch={setSearch}
              fase={fase}
              setFase={setFase}
            />
          </div>
        )}

        {tab === "conversaciones" && <Bandeja key={leadAbrir ?? ""} inicial={leadAbrir} />}

        {(informesVisto || tab === "informes") && (
          <div className={cn("space-y-5", tab !== "informes" && "hidden")}>
            <div role="tablist" aria-label="Informes" className="flex gap-1 border-b">
              {(["informes", "asistente"] as const).map((v) => (
                <button
                  key={v}
                  role="tab"
                  type="button"
                  aria-selected={subInformes === v}
                  onClick={() => setSubInformes(v)}
                  className={cn(
                    "-mb-px border-b-2 px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                    subInformes === v ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {v === "informes" ? "Informes" : "Asistente"}
                </button>
              ))}
            </div>
            {/* Ambas vistas siguen montadas al cambiar de pestaña: un informe o respuesta en curso no se pierde. */}
            <div className={cn("space-y-5", subInformes !== "informes" && "hidden")}>
              <GenerarInforme cuentas={cuentas} scope={scope} onGenerado={() => setBumpInformes((n) => n + 1)} />
              <Informes cuentaIds={cuentaIds} scope={scope} nombre={nombre} refreshKey={bumpInformes} />
            </div>
            <div className={cn(subInformes !== "asistente" && "hidden")}>
              <Asistente cuentas={cuentas} scope={scope} />
            </div>
          </div>
        )}

        {tab === "coste" && <CosteIA />}

        {tab === "setter" && <MiSetter />}

        <LeadSheet
          lead={selected}
          cuentaNombre={selected ? nombre(selected.cuenta_id) : ""}
          refreshKey={data.tick}
          pausado={selected ? pausados.has(selected.subscriber_id) : false}
          onAgendado={onAgendado}
          onPausa={(p) => selected && onPausa(selected.subscriber_id, p)}
          onClose={() => setSelected(null)}
        />
      </main>
    </div>
    </NombresProvider>
  );
}

function SignOut() {
  return (
    <form action="/auth/signout" method="post">
      <Button type="submit" variant="ghost" size="sm">
        <LogOut /> <span className="hidden sm:inline">Salir</span>
      </Button>
    </form>
  );
}
