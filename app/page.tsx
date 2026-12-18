import { Suspense } from "react";
import Link from "next/link";
import { kraevSpiller } from "@/lib/spiller";
import { supabaseKonfigureret } from "@/lib/supabase/env";
import { felt, knap, knapLys, Kort, Side } from "@/components/Side";
import { fortegn, spillere, visDato } from "@/lib/runde";
import { logUd, startAften } from "./actions";

type Aften = { id: number; saeson: number | null; nr: number | null; dato: string | null; dato_tekst: string | null; vaert: string | null };
type Stilling = { saeson: number; navn: string; point: number; aftener: number };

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
  const { data: stilling } = await supabase
    .from("saeson_stilling")
    .select("saeson, navn, point, aftener")
    .eq("saeson", saeson)
    .order("point", { ascending: false })
    .returns<Stilling[]>();
  const aftenerISaeson = Math.max(0, ...(stilling ?? []).map((s) => s.aftener));
  const iDag = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Copenhagen" });

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-5">
        <p className="text-sm text-stone-500">♠ ♥ ♣ ♦</p>
        <h1 className="text-2xl font-semibold">Hej {mig.navn}</h1>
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
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm text-stone-600">Dato</span>
                <input name="dato" type="date" defaultValue={iDag} className={felt} />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm text-stone-600">Vært</span>
                <select name="vaert" defaultValue="" className={felt}>
                  <option value="">–</option>
                  {spillere.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
            </div>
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
        {stilling && stilling.length > 0 ? (
          <ol className="divide-y divide-stone-100">
            {stilling.map((s, i) => (
              <li key={s.navn} className="flex items-center gap-3 py-2.5">
                <span className="w-7 text-center text-lg">{medalje[i] || `${i + 1}.`}</span>
                <span className={`flex-1 font-medium ${s.navn === mig.navn ? "text-emerald-800" : ""}`}>{s.navn}</span>
                <span className={`tabular-nums font-semibold ${s.point < 0 ? "text-red-700" : ""}`}>{fortegn(s.point)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-stone-500">Ingen afsluttede aftener i sæsonen endnu.</p>
        )}
      </Kort>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Link href="/historik" className="block">
          <Kort className="h-full">
            <span className="block text-lg font-semibold">📜 Historik</span>
            <span className="text-sm text-stone-500">Alle sæsoner</span>
          </Kort>
        </Link>
        <Link href="/spillere" className="block">
          <Kort className="h-full">
            <span className="block text-lg font-semibold">👥 Spillere</span>
            <span className="text-sm text-stone-500">{spillere.length} spillere og login</span>
          </Kort>
        </Link>
      </div>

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
