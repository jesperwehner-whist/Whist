import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { kraevSpiller } from "@/lib/spiller";
import { fortegn, spillere, visDato } from "@/lib/runde";
import { sæsonstilling, type StillingRaekke } from "@/lib/stilling.mjs";
import { Kort, Side } from "@/components/Side";

type Aften = { id: number; saeson: number | null; nr: number | null; dato: string | null; dato_tekst: string | null; vaert: string | null; afsluttet: boolean };
type AftenPoint = { aften_id: number; navn: string; point: number; runder: number; meldinger: number };

async function HistorikIndhold() {
  const { supabase, mig } = await kraevSpiller();
  if (!mig) redirect("/");

  const [{ data: aftener }, { data: point }] = await Promise.all([
    supabase
      .from("aftener")
      .select("id, saeson, nr, dato, dato_tekst, vaert, afsluttet")
      .order("saeson", { ascending: false, nullsFirst: false })
      .order("nr", { ascending: false })
      .returns<Aften[]>(),
    supabase.from("aften_point").select("aften_id, navn, point, runder, meldinger").returns<AftenPoint[]>(),
  ]);

  const pr = new Map<number, Record<string, number>>();
  const runder = new Map<number, number>();
  const md = new Map<number, Record<string, number>>();
  for (const p of point ?? []) {
    pr.set(p.aften_id, { ...(pr.get(p.aften_id) ?? {}), [p.navn]: p.point });
    md.set(p.aften_id, { ...(md.get(p.aften_id) ?? {}), [p.navn]: p.meldinger });
    runder.set(p.aften_id, p.runder);
  }
  const saesoner = [...new Set((aftener ?? []).map((a) => a.saeson))];
  // Sæsonstilling pr. sæson (4-3-2-1 sæsonpoint pr. afsluttet aften, lige = flest sejre)
  const stillinger = new Map<number | null, StillingRaekke[]>();
  for (const saeson of saesoner) {
    const afsluttede = (aftener ?? []).filter((a) => a.saeson === saeson && a.afsluttet);
    if (afsluttede.length) stillinger.set(saeson, sæsonstilling(afsluttede.map((a) => ({ point: pr.get(a.id) ?? {}, meldinger: md.get(a.id) ?? {} })), spillere));
  }
  // Alle tider: point lagt sammen, sejre og vundne sæsoner (en igangværende sæson tæller ikke som vundet)
  const nyeste = saesoner.find((x) => x !== null) ?? null;
  const altid = Object.fromEntries(spillere.map((n) => [n, { point: 0, sejre: 0, saesoner: 0 }]));
  for (const [saeson, st] of stillinger) {
    for (const r of st) {
      altid[r.navn].point += r.point;
      altid[r.navn].sejre += r.sejre;
    }
    if (saeson !== nyeste && st[0]) for (const r of st.filter((x) => x.plads === 1)) altid[r.navn].saesoner += 1;
  }

  return (
    <Side titel="Historik" tilbage="/">
      <div className="space-y-4">
        <Kort>
          <h2 className="mb-2 text-lg font-semibold">Alle tider</h2>
          <ol className="divide-y divide-stone-100">
            {[...spillere]
              .sort((a, b) => altid[b].point - altid[a].point)
              .map((n, i) => (
                <li key={n} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block">
                      {i + 1}. {n}
                    </span>
                    <span className="block text-xs text-stone-500">
                      {altid[n].saesoner} {altid[n].saesoner === 1 ? "sæson" : "sæsoner"} vundet · {altid[n].sejre} aftener vundet
                    </span>
                  </span>
                  <span className={`font-semibold tabular-nums ${altid[n].point < 0 ? "text-red-700" : ""}`}>
                    {fortegn(altid[n].point)}
                  </span>
                </li>
              ))}
          </ol>
        </Kort>

        {saesoner.map((saeson) => {
          const st = stillinger.get(saeson) ?? [];
          const liste = (aftener ?? []).filter((a) => a.saeson === saeson);
          return (
            <Kort key={saeson ?? "uden"}>
              <h2 className="text-lg font-semibold">{saeson ? `Sæson ${saeson}` : "Uden sæson"}</h2>
              {st.length > 0 && (
                <p className="mt-1 text-sm text-stone-600">
                  {st.map((s) => (
                    <span key={s.navn} className="mr-3 inline-block">
                      {s.plads === 1 && "🏆 "}
                      {s.navn} <strong className="tabular-nums">{s.saesonpoint}</strong>
                      <span className="text-stone-400"> sp · {s.sejre}v · </span>
                      <span className={`tabular-nums ${s.point < 0 ? "text-red-700" : ""}`}>{fortegn(s.point)}</span>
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
