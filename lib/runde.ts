import { beregnPoint, SPILLERE, type RundeInput } from "@/lib/point.mjs";

export type Spiltype = "almindelig" | "gode" | "halve" | "sol" | "rensol" | "bord";
export type Trumf = "klør" | "ruder" | "hjerter" | "spar";
export type Point = Record<string, number>;

export type Runde = {
  id: number;
  aften_id: number;
  nr: number;
  spiltype: Spiltype;
  melder: string | null;
  makker: string | null;
  meldere: string[] | null;
  trumf: Trumf | null;
  meldt: number | null;
  stik: number | null;
  stik_taget: Record<string, number | string> | null;
  point: Point;
  manuelt: boolean;
  importeret: boolean;
  rettelse: string | null;
};

export const rundeFelter =
  "id, aften_id, nr, spiltype, melder, makker, meldere, trumf, meldt, stik, stik_taget, point, manuelt, importeret, rettelse";

export const SPILTYPER: { id: Spiltype; navn: string; tegn: string; om: string }[] = [
  { id: "almindelig", navn: "Almindelig", tegn: "🃏", om: "Melder vælger trumf og makker" },
  { id: "gode", navn: "Gode", tegn: "♣", om: "Klør er trumf" },
  { id: "halve", navn: "Halve", tegn: "½", om: "Makker vælger trumf. Klør = halve gode" },
  { id: "sol", navn: "Sol", tegn: "🌤", om: "Højst ét stik" },
  { id: "rensol", navn: "Ren sol", tegn: "☀️", om: "Ingen stik" },
  { id: "bord", navn: "Bordlægger", tegn: "📋", om: "Ingen stik, kortene på bordet" },
];

export const TRUMFER: { id: Trumf; tegn: string; navn: string; roed: boolean }[] = [
  { id: "klør", tegn: "♣", navn: "Klør", roed: false },
  { id: "ruder", tegn: "♦", navn: "Ruder", roed: true },
  { id: "hjerter", tegn: "♥", navn: "Hjerter", roed: true },
  { id: "spar", tegn: "♠", navn: "Spar", roed: false },
];

export const erSol = (t: Spiltype | null | undefined) => t === "sol" || t === "rensol" || t === "bord";
export const spilNavn = (t: Spiltype) => SPILTYPER.find((s) => s.id === t)?.navn ?? t;
export const spillere = SPILLERE as string[];

/** Kort beskrivelse af en runde, fx "Peter & Bjørn · 9 meldt · 10 stik". */
export function beskriv(r: Pick<Runde, "spiltype" | "melder" | "makker" | "meldere" | "meldt" | "stik" | "stik_taget" | "trumf">) {
  if (erSol(r.spiltype)) {
    const meldere = r.meldere?.length ? r.meldere : r.melder ? [r.melder] : [];
    return meldere
      .map((m) => {
        const s = r.stik_taget?.[m];
        return s === undefined || s === null || s === "" ? m : `${m} (${s} stik)`;
      })
      .join(" & ");
  }
  const hvem = r.makker === "selv" ? `${r.melder ?? "?"} selvmakker` : r.makker ? `${r.melder ?? "?"} & ${r.makker}` : (r.melder ?? "?");
  const dele = [hvem];
  if (r.meldt) dele.push(`${r.meldt} meldt`);
  if (r.stik !== null && r.stik !== undefined) dele.push(`${r.stik} stik`);
  if (r.spiltype === "halve" && r.trumf === "klør") dele.push("halve gode");
  return dele.join(" · ");
}

export function lægSammen(runder: { point: Point }[]) {
  const sum: Point = Object.fromEntries(spillere.map((s) => [s, 0]));
  for (const r of runder) for (const s of spillere) sum[s] += r.point?.[s] ?? 0;
  return sum;
}

/** Heltal med punktum som tusindtalsseparator: 1234 → "1.234". */
export const tal = (n: number) => {
  const t = String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return n < 0 ? `-${t}` : t;
};

/** Som tal(), men med + foran positive tal. */
export const fortegn = (n: number) => (n > 0 ? `+${tal(n)}` : tal(n));

export function visDato(dato: string | null, tekst?: string | null) {
  if (!dato) return tekst ?? "";
  return new Date(`${dato}T12:00:00`).toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });
}

/** Regn en rundes point ud med de godkendte regler (lib/point.mjs). */
export function udregn(input: RundeInput): { fejl: string; point: null } | { fejl: null; point: Point } {
  const svar = beregnPoint(input);
  if (typeof svar.fejl === "string") return { fejl: svar.fejl, point: null };
  return { fejl: null, point: Object.fromEntries(SPILLERE.map((s) => [s, Number(svar[s])])) };
}
