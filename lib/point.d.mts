// Typer til point.mjs (reglerne er skrevet i almindelig JavaScript, så testene kan køre dem direkte).
export const SPILLERE: string[];
export const SPILTYPER: string[];
export type RundeInput = {
  spiltype: string;
  melder?: string | null;
  makker?: string | null;
  meldt?: number | string | null;
  stik?: number | string | null;
  trumf?: string | null;
  meldere?: string[] | null;
  stikTaget?: Record<string, number | string> | null;
};
export function beregnPoint(
  runde: RundeInput,
  valg?: { afrunding?: "op10" | "ingen" },
): Record<string, number | string>;
export function sum(point: Record<string, number>): number;
