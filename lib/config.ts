/**
 * Configuración de cada instalación. Todo lo específico del cliente vive en variables de entorno
 * (Vercel → Settings → Environment Variables). Las NEXT_PUBLIC_ se ven en el navegador: nunca secretos ahí.
 */
export const CONFIG = {
  /** Nombre que aparece en el menú, el login y la pestaña del navegador. */
  nombrePanel: process.env.NEXT_PUBLIC_NOMBRE_PANEL?.trim() || "Panel del Setter",
  /** Zona horaria del negocio (fechas, días y meses del panel). */
  zonaHoraria: process.env.NEXT_PUBLIC_ZONA_HORARIA?.trim() || "Europe/Madrid",
  /** Fila de `setter_config` con el prompt del setter. La de la demo es siempre «demo». */
  configId: "principal",
  demo: {
    activa: process.env.NEXT_PUBLIC_DEMO_ACTIVA === "true",
    negocio: process.env.NEXT_PUBLIC_DEMO_NEGOCIO?.trim() || "Mi negocio",
    iniciales: process.env.NEXT_PUBLIC_DEMO_INICIALES?.trim() || "IA",
    persona: process.env.NEXT_PUBLIC_DEMO_PERSONA?.trim() || "el equipo",
    enlaceLlamada: process.env.NEXT_PUBLIC_DEMO_ENLACE_LLAMADA?.trim() || "",
  },
};
