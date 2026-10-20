export type Fase = "inicio" | "diagnosticado" | "oferta" | "agendado";

export interface Cuenta {
  id: string;
  nombre: string;
  instagram: string | null;
}

/** Fila de la vista `leads`: primera fecha de cada fase por cuenta + subscriber. */
export interface Lead {
  cuenta_id: string;
  subscriber_id: string;
  inicio: string | null;
  diagnosticado: string | null;
  oferta: string | null;
  agendado: string | null;
  ultima_actividad: string | null;
}

export interface Evento {
  id: string | number;
  cuenta_id: string;
  subscriber_id: string;
  evento: Fase;
  detalle: string | null;
  fecha_hora: string;
}
