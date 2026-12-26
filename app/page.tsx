import { Suspense } from "react";
import Link from "next/link";
import { kraevSpiller } from "@/lib/spiller";
import { supabaseKonfigureret } from "@/lib/supabase/env";
import { felt, knap, knapLys, Kort, Side } from "@/components/Side";
import { fortegn, spillere, visDato } from "@/lib/runde";
import { sæsonstilling } from "@/lib/stilling.mjs";
import { logUd, startAften } from "./actions";

type Aften = { id: number; saeson: number | null; nr: number | null; dato: string | null; dato_tekst: string | null; vaert: string | null };

const medalje = ["🥇", "🥈", "🥉", ""];

async function HjemIndhold() {
  if (!supabaseKonfigureret) {
    return (
      <Side titel="Whist">
        <Kort>Pointregnskabet er på vej.</Kort>
      </Side>
    );
  }

  const { supabase, user, mig } = await kraevSpiller();

  if (!mig) {
    return (
      <Side titel="Whist">
        <Kort>
          <p>
            Du er logget ind som <strong>{user.email}</strong>, men den e-mail er ikke knyttet til en spiller.
          </p>
          <p className="mt-3 text-stone-600">Bed Jesper om at skrive netop den e-mail ind under Spillere.</p>
        </Kort>
        <form action={logUd} className="mt-6">
          <button className={knapLys}>Log ud</button>
        </form>
      </Side>
    );
  }

  const [{ data: aaben }, { data: nyeste }] = await Promise.all([
    supabase
      .from("aftener")
      .select("id, saeson, nr, dato, dato_tekst, vaert")
      .eq("afsluttet", false)
      .order("oprettet", { ascending: false })
      .limit(1)
      .maybeSingle<Aften>(),
    supabase
      .from("aftener")
      .select("id, saeson, nr, dato, dato_tekst, vaert")
      .not("saeson", "is", null)
      .order("saeson", { ascending: false })
      .order("nr", { ascending: false })
      .limit(1)
      .maybeSingle<Aften>(),
  ]);

  const saeson = nyeste?.saeson ?? 1;
  // Sæsonstilling: 4-3-2-1 sæsonpoint pr. afsluttet aften, lige = flest sejre (som i Excel-arket)
  const { data: afsluttede } = await supabase
    .from("aftener")
    .select("id")
    .eq("saeson", saeson)
    .eq("afsluttet", true)
    .returns<{ id: number }[]>();
  const ids = (afsluttede ?? []).map((a) => a.id);
  const { data: ap } = ids.length
    ? await supabase
        .from("aften_point")
        .select("aften_id, navn, point, meldinger")
        .in("aften_id", ids)
        .returns<{ aften_id: number; navn: string; point: number; meldinger: number }[]>()
    : { data: [] };
  const pr = new Map<number, Record<string, number>>();
  const md = new Map<number, Record<string, number>>();
  for (const r of ap ?? []) {
    pr.set(r.aften_id, { ...(pr.get(r.aften_id) ?? {}), [r.navn]: r.point });
    md.set(r.aften_id, { ...(md.get(r.aften_id) ?? {}), [r.navn]: r.meldinger });
  }
  const stilling = ids.length
    ? sæsonstilling(ids.map((id) => ({ point: pr.get(id) ?? {}, meldinger: md.get(id) ?? {} })), spillere)
    : [];
  const aftenerISaeson = ids.length;

  // Samlet: point lagt sammen over alle afsluttede aftener i alle sæsoner
  const { data: alleSaesoner } = await supabase
    .from("saeson_stilling")
    .select("navn, point")
    .returns<{ navn: string; point: number }[]>();
  const sum = Object.fromEntries(spillere.map((n) => [n, 0]));
  for (const r of alleSaesoner ?? []) if (r.navn in sum) sum[r.navn] += r.point;
  const samlet = spillere.map((navn) => ({ navn, point: sum[navn] })).sort((a, b) => b.point - a.point);
  const iDag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-5 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">♠ ♥ ♣ ♦</p>
          <h1 className="text-2xl font-semibold">Hej {mig.navn}</h1>
        </div>
        <Link
          href="/spillere"
          aria-label="Spillere og indstillinger"
          title="Spillere og indstillinger"
          className="-mr-2 rounded-full p-2 text-stone-500 active:bg-stone-200"
        >
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {/* Tandhjul (Feather Icons, MIT) */}
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </Link>
      </header>

      {aaben ? (
        <Link href={`/aften/${aaben.id}`} className="block">
          <section className="rounded-3xl bg-emerald-800 p-6 text-white shadow-sm">
            <p className="text-sm font-medium uppercase tracking-wider text-emerald-100/80">I gang</p>
            <h2 className="mt-2 text-2xl font-semibold">
              Sæson {aaben.saeson}, aften {aaben.nr}
            </h2>
            <p className="mt-1 text-emerald-100/80">
              {visDato(aaben.dato, aaben.dato_tekst)}
              {aaben.vaert && ` · hos ${aaben.vaert}`}
            </p>
            <p className="mt-5 rounded-xl bg-white px-4 py-3 text-center font-semibold text-emerald-900">
              Fortsæt aftenen ›
            </p>
          </section>
        </Link>
      ) : (
        <Kort>
          <h2 className="mb-3 text-lg font-semibold">Ny kortaften</h2>
          <form action={startAften} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm text-stone-600">Sæson</span>
                <input name="saeson" type="number" inputMode="numeric" min={1} defaultValue={saeson} className={felt} required />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-stone-600">Aften</span>
                <input
                  name="nr"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  defaultValue={(nyeste?.nr ?? 0) + 1}
                  className={felt}
                  required
                />
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-sm text-stone-600">Dato</span>
              {/* iPhones datofelt er bredere end andre felter: appearance-none og min-w-0 holder det inden for kortet */}
              <input
                name="dato"
                type="date"
                defaultValue={iDag}
                className={`${felt} block min-w-0 appearance-none bg-white text-left`}
              />
            </label>
            <fieldset>
              <legend className="mb-1 block text-sm text-stone-600">Vært</legend>
              <div className="grid grid-cols-4 gap-2">
                {spillere.map((s) => (
                  <label key={s} className="block">
                    <input type="radio" name="vaert" value={s} className="peer sr-only" />
                    <span className="block cursor-pointer rounded-xl bg-stone-100 px-0.5 py-2.5 text-center text-[15px] font-medium text-stone-800 peer-checked:bg-emerald-800 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-emerald-700">
                      {s}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <button className={knap}>Start aftenen</button>
          </form>
        </Kort>
      )}

      <Kort className="mt-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Sæson {saeson}</h2>
          <span className="text-sm text-stone-500">
            {aftenerISaeson} {aftenerISaeson === 1 ? "aften" : "aftener"} spillet
          </span>
        </div>
        {stilling.length > 0 ? (
          <ol className="divide-y divide-stone-100">
            {stilling.map((s) => (
              <li key={s.navn} className="flex items-center gap-3 py-2.5">
                <span className="w-7 text-center text-lg">{medalje[s.plads - 1] || `${s.plads}.`}</span>
                <span className="min-w-0 flex-1">
                  <span className={`block font-medium ${s.navn === mig.navn ? "text-emerald-800" : ""}`}>{s.navn}</span>
                  <span className="block text-xs text-stone-500">
                    {s.sejre} {s.sejre === 1 ? "sejr" : "sejre"} ·{" "}
                    <span className={s.point < 0 ? "text-red-700" : ""}>{fortegn(s.point)} point</span>
                  </span>
                </span>
                <span className="text-right">
                  <span className="block text-xl font-semibold tabular-nums">{s.saesonpoint}</span>
                  <span className="block text-xs text-stone-400">sæsonpoint</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-stone-500">Ingen afsluttede aftener i sæsonen endnu.</p>
        )}
      </Kort>

      <Kort className="mt-4">
        <div className="mb-3 flex items-baseline justify-between">
          <h2 className="text-lg font-semibold">Samlet</h2>
          <span className="text-sm text-stone-500">point i alle sæsoner</span>
        </div>
        {samlet.some((s) => s.point !== 0) ? (
          <ol className="divide-y divide-stone-100">
            {samlet.map((s, i) => (
              <li key={s.navn} className="flex items-center gap-3 py-2.5">
                <span className="w-7 text-center text-sm text-stone-400">{i + 1}.</span>
                <span className={`flex-1 font-medium ${s.navn === mig.navn ? "text-emerald-800" : ""}`}>{s.navn}</span>
                <span className={`text-lg font-semibold tabular-nums ${s.point < 0 ? "text-red-700" : ""}`}>
                  {fortegn(s.point)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-stone-500">Ingen afsluttede aftener endnu.</p>
        )}
      </Kort>

      <Link href="/historik" className="mt-4 block">
        <Kort className="flex items-center justify-between">
          <span>
            <span className="block text-lg font-semibold">📜 Historik</span>
            <span className="text-sm text-stone-500">Alle sæsoner og aftener</span>
          </span>
          <span className="text-stone-400">›</span>
        </Kort>
      </Link>

      <form action={logUd} className="mt-8 text-center">
        <button className="text-sm text-stone-400 underline">Log ud</button>
      </form>
    </main>
  );
}

export default function Hjem() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-400">Henter …</p>}>
      <HjemIndhold />
    </Suspense>
  );
}
