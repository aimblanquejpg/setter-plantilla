const nf = new Intl.NumberFormat("es-ES");
const pf = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmtInt = (n: number) => nf.format(n);
export const fmtPct = (n: number | null) => (n === null ? "—" : `${pf.format(n)} %`);
