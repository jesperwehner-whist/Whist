import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { kraevSpiller } from "@/lib/spiller";
import { fortegn, spillere, visDato } from "@/lib/runde";
import { Kort, Side } from "@/components/Side";

type Aften = { id: number; saeson: number | null; nr: number | null; dato: string | null; dato_tekst: string | null; vaert: string | null; afsluttet: boolean };
type AftenPoint = { aften_id: number; navn: string; point: number; runder: number };
type Stilling = { saeson: number; navn: string; point: number; aftener: number };

async function HistorikIndhold() {
  const { supabase, mig } = await kraevSpiller();
  if (!mig) redirect("/");

  const [{ data: aftener }, { data: point }, { data: stilling }] = await Promise.all([
    supabase
      .from("aftener")
      .select("id, saeson, nr, dato, dato_tekst, vaert, afsluttet")
      .order("saeson", { ascending: false, nullsFirst: false })
      .order("nr", { ascending: false })
      .returns<Aften[]>(),
    supabase.from("aften_point").select("aften_id, navn, point, runder").returns<AftenPoint[]>(),
    supabase.from("saeson_stilling").select("saeson, navn, point, aftener").returns<Stilling[]>(),
  ]);

  const pr = new Map<number, Record<string, number>>();
  const runder = new Map<number, number>();
  for (const p of point ?? []) {
    pr.set(p.aften_id, { ...(pr.get(p.aften_id) ?? {}), [p.navn]: p.point });
    runder.set(p.aften_id, p.runder);
  }
  const saesoner = [...new Set((aftener ?? []).map((a) => a.saeson))];
  const altid = Object.fromEntries(spillere.map((s) => [s, 0]));
  for (const s of stilling ?? []) altid[s.navn] = (altid[s.navn] ?? 0) + s.point;

  return (
    <Side titel="Historik" tilbage="/">
      <div className="space-y-4">
        <Kort>
          <h2 className="mb-2 text-lg font-semibold">Alle tider</h2>
          <ol className="divide-y divide-stone-100">
            {[...spillere]
              .sort((a, b) => altid[b] - altid[a])
              .map((s, i) => (
                <li key={s} className="flex justify-between py-2">
                  <span>
                    {i + 1}. {s}
                  </span>
                  <span className={`font-semibold tabular-nums ${altid[s] < 0 ? "text-red-700" : ""}`}>{fortegn(altid[s])}</span>
                </li>
              ))}
          </ol>
        </Kort>

        {saesoner.map((saeson) => {
          const st = (stilling ?? []).filter((s) => s.saeson === saeson).sort((a, b) => b.point - a.point);
          const liste = (aftener ?? []).filter((a) => a.saeson === saeson);
          return (
            <Kort key={saeson ?? "uden"}>
              <h2 className="text-lg font-semibold">{saeson ? `Sæson ${saeson}` : "Uden sæson"}</h2>
              {st.length > 0 && (
                <p className="mt-1 text-sm text-stone-600">
                  {st.map((s, i) => (
                    <span key={s.navn} className="mr-3 inline-block">
                      {i === 0 && "🏆 "}
                      {s.navn} <span className={`tabular-nums ${s.point < 0 ? "text-red-700" : ""}`}>{fortegn(s.point)}</span>
                    </span>
                  ))}
                </p>
              )}
              <ul className="mt-3 divide-y divide-stone-100">
                {liste.map((a) => {
                  const p = pr.get(a.id) ?? {};
                  const vinder = [...spillere].sort((x, y) => (p[y] ?? 0) - (p[x] ?? 0))[0];
                  return (
                    <li key={a.id}>
                      <Link href={`/aften/${a.id}`} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block font-medium">
                            {a.nr ? `Aften ${a.nr}` : "Aften"}
                            {!a.afsluttet && <span className="ml-2 text-sm text-emerald-700">i gang</span>}
                          </span>
                          <span className="block truncate text-sm text-stone-500">
                            {visDato(a.dato, a.dato_tekst?.startsWith("Sæson") ? null : a.dato_tekst)}
                            {a.vaert ? ` · hos ${a.vaert}` : ""}
                            {runder.get(a.id) ? ` · ${runder.get(a.id)} runder` : ""}
                          </span>
                        </span>
                        {pr.has(a.id) && (
                          <span className="shrink-0 text-sm text-stone-600">
                            {vinder} {fortegn(p[vinder] ?? 0)} ›
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Kort>
          );
        })}
      </div>
    </Side>
  );
}

export default function Historik() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-400">Henter …</p>}>
      <HistorikIndhold />
    </Suspense>
  );
}
