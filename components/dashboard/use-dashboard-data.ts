"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { resolveRange, type Preset, type Range } from "@/lib/dates";
import { fetchLeads, splitLeads } from "@/lib/leads-query";
import type { Lead } from "@/lib/types";

interface State {
  leads: Lead[];
  prevLeads: Lead[];
  range: Range;
  prev: Range | null;
  loading: boolean;
  error: string | null;
  live: boolean;
  tick: number;
}

const EMPTY: Range = { start: null, end: null };

export function useDashboardData(opts: {
  cuentaIds: string[];
  scope: string; // "all" o id de cuenta
  preset: Preset;
  custom: { from: string; to: string };
}) {
  const { cuentaIds, scope, preset, custom } = opts;
  const [state, setState] = useState<State>({
    leads: [],
    prevLeads: [],
    range: EMPTY,
    prev: null,
    loading: true,
    error: null,
    live: false,
    tick: 0,
  });
  const supabase = useMemo(() => createClient(), []);
  const reqId = useRef(0);

  const ids = useMemo(() => (scope === "all" ? cuentaIds : [scope]), [scope, cuentaIds]);
  const idsKey = ids.join(",");

  const load = useCallback(
    async (silent: boolean) => {
      const id = ++reqId.current;
      if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
      const { range, prev } = resolveRange(preset, custom);
      const from = prev?.start ?? range.start;

      try {
        const rows = await fetchLeads(supabase, idsKey ? idsKey.split(",") : [], from, range.end);
        if (id !== reqId.current) return;
        setState((s) => ({
          ...s,
          ...splitLeads(rows, range, prev),
          range,
          prev,
          loading: false,
          error: null,
          tick: s.tick + 1,
        }));
      } catch (e) {
        if (id !== reqId.current) return;
        console.error(e);
        setState((s) => ({ ...s, loading: false, error: "No se han podido cargar los datos." }));
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [supabase, idsKey, preset, custom.from, custom.to],
  );

  useEffect(() => {
    load(false);
  }, [load]);

  // Realtime sobre `eventos`: recarga (con debounce) cuando entra un evento nuevo.
  useEffect(() => {
    if (!idsKey) return;
    let timer: ReturnType<typeof setTimeout>;
    const channel = supabase
      .channel(`eventos-${scope}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "eventos",
          ...(scope !== "all" ? { filter: `cuenta_id=eq.${scope}` } : {}),
        },
        () => {
          clearTimeout(timer);
          timer = setTimeout(() => load(true), 400);
        },
      )
      .subscribe((status) => setState((s) => ({ ...s, live: status === "SUBSCRIBED" })));
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [supabase, scope, idsKey, load]);

  return { ...state, reload: () => load(false) };
}
