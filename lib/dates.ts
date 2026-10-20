import { CONFIG } from "./config";

export const TZ = CONFIG.zonaHoraria;

export type Preset = "hoy" | "ayer" | "7d" | "30d" | "mes" | "mes_pasado" | "todo" | "custom";

export const PRESETS: { key: Preset; label: string }[] = [
  { key: "hoy", label: "Hoy" },
  { key: "ayer", label: "Ayer" },
  { key: "7d", label: "7 días" },
  { key: "30d", label: "30 días" },
  { key: "mes", label: "Este mes" },
  { key: "mes_pasado", label: "Mes pasado" },
  { key: "todo", label: "Todo" },
  { key: "custom", label: "Personalizado" },
];

/** Intervalo semiabierto [start, end). null = sin límite. */
export interface Range {
  start: Date | null;
  end: Date | null;
}

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function parts(d: Date) {
  const o: Record<string, number> = {};
  for (const p of fmt.formatToParts(d)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return { y: o.year, m: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second };
}

function offsetMs(utcMs: number) {
  const p = parts(new Date(utcMs));
  return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - Math.floor(utcMs / 1000) * 1000;
}

/** Medianoche (hora local del negocio) del día y/m/d. m = 1..12; admite desbordes (d=0, m=13…). */
export function madridStart(y: number, m: number, d: number): Date {
  const guess = Date.UTC(y, m - 1, d);
  let t = guess - offsetMs(guess);
  const off2 = offsetMs(t);
  t = guess - off2;
  return new Date(t);
}

/** "YYYY-MM-DD" del día en la zona horaria del negocio. */
export function dayKey(d: Date): string {
  const p = parts(d);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

export function addDaysKey(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}

/** Nº de días naturales entre dos claves YYYY-MM-DD (b - a). */
export function daysBetweenKeys(a: string, b: string): number {
  const t = (k: string) => {
    const [y, m, d] = k.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86_400_000);
}

/** ¿Es una fecha real con formato YYYY-MM-DD? */
export function isValidKey(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return addDaysKey(s, 0) === s;
}

export function keyToStart(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return madridStart(y, m, d);
}

const isKey = (s?: string) => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

export interface Resolved {
  range: Range;
  prev: Range | null;
}

export function resolveRange(preset: Preset, custom?: { from: string; to: string }, now = new Date()): Resolved {
  const t = parts(now);
  const ds = (n: number) => madridStart(t.y, t.m, t.d + n);
  const ms = (n: number) => madridStart(t.y, t.m + n, 1);

  switch (preset) {
    case "hoy":
      return { range: { start: ds(0), end: ds(1) }, prev: { start: ds(-1), end: ds(0) } };
    case "ayer":
      return { range: { start: ds(-1), end: ds(0) }, prev: { start: ds(-2), end: ds(-1) } };
    case "7d":
      return { range: { start: ds(-6), end: ds(1) }, prev: { start: ds(-13), end: ds(-6) } };
    case "30d":
      return { range: { start: ds(-29), end: ds(1) }, prev: { start: ds(-59), end: ds(-29) } };
    case "mes": {
      const start = ms(0);
      const prevStart = ms(-1);
      const prevEnd = new Date(Math.min(prevStart.getTime() + (now.getTime() - start.getTime()), start.getTime()));
      return { range: { start, end: ms(1) }, prev: { start: prevStart, end: prevEnd } };
    }
    case "mes_pasado":
      return { range: { start: ms(-1), end: ms(0) }, prev: { start: ms(-2), end: ms(-1) } };
    case "todo":
      return { range: { start: null, end: null }, prev: null };
    case "custom": {
      let from = isKey(custom?.from) ? custom!.from : dayKey(now);
      let to = isKey(custom?.to) ? custom!.to : from;
      if (from > to) [from, to] = [to, from];
      const start = keyToStart(from);
      const end = keyToStart(addDaysKey(to, 1));
      // Periodo anterior de igual nº de días naturales (no de ms: así no le afecta el cambio de hora).
      const n = daysBetweenKeys(from, to) + 1;
      return { range: { start, end }, prev: { start: keyToStart(addDaysKey(from, -n)), end: start } };
    }
  }
}

export const inRange = (iso: string | null, r: Range) => {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return (r.start === null || t >= r.start.getTime()) && (r.end === null || t < r.end.getTime());
};

const dtFull = new Intl.DateTimeFormat("es-ES", {
  timeZone: TZ,
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const dtDay = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, day: "2-digit", month: "short", year: "numeric" });
const dtShort = new Intl.DateTimeFormat("es-ES", { timeZone: TZ, day: "2-digit", month: "short" });

export const fmtDateTime = (iso: string | null) => (iso ? dtFull.format(new Date(iso)) : "—");
export const fmtDay = (iso: string | null) => (iso ? dtDay.format(new Date(iso)) : "—");
export const fmtDayKeyShort = (key: string) => dtShort.format(keyToStart(key));

/** "YYYY-MM-DD HH:mm" en la zona horaria del negocio, para el CSV. */
export function fmtIsoMadrid(iso: string | null): string {
  if (!iso) return "";
  const p = parts(new Date(iso));
  const z = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${z(p.m)}-${z(p.d)} ${z(p.h)}:${z(p.mi)}`;
}

export function fmtDuration(ms: number | null): string {
  if (ms === null || !isFinite(ms)) return "—";
  const min = ms / 60000;
  if (min < 1) return "< 1 min";
  if (min < 60) return `${Math.round(min)} min`;
  const h = min / 60;
  if (h < 24) {
    const hh = Math.floor(h);
    const mm = Math.round(min - hh * 60);
    return mm ? `${hh} h ${mm} min` : `${hh} h`;
  }
  const d = Math.floor(h / 24);
  const hh = Math.round(h - d * 24);
  return hh ? `${d} d ${hh} h` : `${d} d`;
}
