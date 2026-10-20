/**
 * Un query param cuenta como "no enviado" si está vacío, solo tiene espacios o llega como
 * `undefined`/`null` literal o como plantilla sin resolver (`{{desde}}`), p. ej. desde Relevance.
 */
export function parametroOpcional(raw: string | null): string | null {
  const v = raw?.trim() ?? "";
  if (!v || /^(undefined|null)$/i.test(v) || /^\{\{.*\}\}$/.test(v)) return null;
  return v;
}
