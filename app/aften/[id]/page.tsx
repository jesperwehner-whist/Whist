import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { kraevSpiller } from "@/lib/spiller";
import { beskriv, fortegn, lægSammen, rundeFelter, spilNavn, spillere, SPILTYPER, visDato, type Runde } from "@/lib/runde";
import { knap, knapLys, Kort, Side } from "@/components/Side";
import { aftenensSæsonpoint } from "@/lib/stilling.mjs";
import { afslutAften, genaabnAften, sletAften, sletRunde } from "../../actions";
import { RundeForm } from "./RundeForm";

type Aften = {
  id: number;
  saeson: number | null;
  nr: number | null;
  dato: string | null;
  dato_tekst: string | null;
  vaert: string | null;
  afsluttet: boolean;
  importeret: boolean;
};

async function AftenIndhold({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const aftenId = Number(id);
  if (!Number.isInteger(aftenId)) notFound();
  const { supabase, mig } = await kraevSpiller();
  if (!mig) redirect("/");

  const [{ data: aften }, { data: runder }] = await Promise.all([
    supabase
      .from("aftener")
      .select("id, saeson, nr, dato, dato_tekst, vaert, afsluttet, importeret")
      .eq("id", aftenId)
      .maybeSingle<Aften>(),
    supabase.from("runder").select(rundeFelter).eq("aften_id", aftenId).order("nr").returns<Runde[]>(),
  ]);
  if (!aften) notFound();

  const alle = runder ?? [];
  const total = lægSammen(alle);
  const kanRette = !aften.afsluttet || mig.er_admin;
  const titel = aften.saeson ? `Sæson ${aften.saeson}, aften ${aften.nr}` : (aften.dato_tekst ?? "Kortaften");
  // Ved lige point afgør flest meldinger (melder; i sol-spil alle meldere)
  const meldinger = Object.fromEntries(
    spillere.map((s) => [s, alle.filter((r) => r.melder === s || r.meldere?.includes(s)).length]),
  );
  const sp = aftenensSæsonpoint(total, meldinger);
  const rangering = [...spillere].sort((a, b) => total[b] - total[a] || meldinger[b] - meldinger[a]);

  return (
    <Side titel={titel} tilbage={aften.afsluttet ? "/historik" : "/"}>
      <p className="-mt-4 mb-4 text-stone-500">
        {visDato(aften.dato, aften.saeson ? (aften.dato_tekst?.startsWith("Sæson") ? null : aften.dato_tekst) : null)}
        {aften.vaert && ` · hos ${aften.vaert}`}
        {aften.afsluttet && " · afsluttet"}
      </p>

      <div className="mb-4 grid grid-cols-4 gap-2">
        {rangering.map((s, i) => (
          <div
            key={s}
            className={`rounded-2xl p-3 text-center shadow-sm ${i === 0 && alle.length ? "bg-emerald-800 text-white" : "bg-white"}`}
          >
            <p className={`text-xs ${i === 0 && alle.length ? "text-emerald-100" : "text-stone-500"}`}>{s}</p>
            <p
              className={`text-xl font-semibold tabular-nums ${
                total[s] < 0 && !(i === 0 && alle.length) ? "text-red-700" : ""
              }`}
            >
              {fortegn(total[s])}
            </p>
            {alle.length > 0 && (
              <p className={`text-xs ${i === 0 ? "text-emerald-100" : "text-stone-400"}`}>{sp[s]} sp</p>
            )}
          </div>
        ))}
      </div>

      {!aften.afsluttet && (
        <Kort className="mb-4">
          <h2 className="mb-4 text-lg font-semibold">Runde {alle.length + 1}</h2>
          <RundeForm aftenId={aften.id} />
        </Kort>
      )}

      <Kort>
        <h2 className="mb-2 text-lg font-semibold">
          {alle.length} {alle.length === 1 ? "runde" : "runder"}
        </h2>
        {alle.length === 0 && <p className="text-stone-500">Ingen runder endnu.</p>}
        <ul className="divide-y divide-stone-100">
          {[...alle].reverse().map((r) => (
            <li key={r.id} className="py-3">
              <details className="group">
                <summary className="flex cursor-pointer list-none items-start gap-3">
                  <span className="w-6 shrink-0 pt-0.5 text-sm tabular-nums text-stone-400">{r.nr}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {SPILTYPER.find((t) => t.id === r.spiltype)?.tegn} {spilNavn(r.spiltype)}
                    </span>
                    <span className="block text-sm text-stone-500">{beskriv(r)}</span>
                    <span className="mt-1 flex flex-wrap gap-x-3 text-sm tabular-nums">
                      {spillere.map((s) => (
                        <span key={s} className={r.point[s] < 0 ? "text-red-700" : r.point[s] > 0 ? "text-emerald-800" : "text-stone-400"}>
                          {s.slice(0, 1)} {fortegn(r.point[s])}
                        </span>
                      ))}
                    </span>
                    {r.rettelse && <span className="mt-1 block text-xs text-amber-800">{r.rettelse}</span>}
                    {r.manuelt && <span className="mt-1 block text-xs text-amber-800">Point skrevet i hånden</span>}
                  </span>
                  {kanRette && !r.importeret && <span className="text-sm text-stone-400 group-open:hidden">Ret</span>}
                </summary>
                {kanRette && !r.importeret && (
                  <div className="mt-4 space-y-4 border-t border-stone-100 pt-4">
                    <RundeForm aftenId={aften.id} runde={r} />
                    <form action={sletRunde}>
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="aften_id" value={aften.id} />
                      <button className="w-full rounded-xl px-4 py-2 text-red-700">Slet runde {r.nr}</button>
                    </form>
                  </div>
                )}
              </details>
            </li>
          ))}
        </ul>
      </Kort>

      {!aften.afsluttet && alle.length > 0 && (
        <details className="mt-4">
          <summary className={`${knapLys} cursor-pointer list-none`}>Afslut aftenen …</summary>
          <form action={afslutAften} className="mt-3">
            <input type="hidden" name="id" value={aften.id} />
            <p className="mb-3 text-sm text-stone-600">
              Når aftenen er afsluttet, tæller den med i sæsonstillingen, og kun Jesper kan rette i den.
            </p>
            <button className={knap}>Ja, afslut aftenen</button>
          </form>
        </details>
      )}

      {mig.er_admin && (
        <Kort className="mt-6">
          <h2 className="mb-1 font-semibold">Administrator</h2>
          <p className="mb-3 text-sm text-stone-500">Kun du kan genåbne og slette aftener.</p>
          <div className="space-y-2">
            {aften.afsluttet && (
              <form action={genaabnAften}>
                <input type="hidden" name="id" value={aften.id} />
                <button className={knapLys}>Genåbn aftenen</button>
              </form>
            )}
            <details>
              <summary className="cursor-pointer list-none rounded-xl px-4 py-3 text-center text-red-700">
                Slet hele aftenen …
              </summary>
              <form action={sletAften} className="mt-2">
                <input type="hidden" name="id" value={aften.id} />
                <button className="w-full rounded-xl bg-red-700 px-4 py-3 font-medium text-white">
                  Ja, slet aftenen og alle {alle.length} runder
                </button>
              </form>
            </details>
          </div>
        </Kort>
      )}
    </Side>
  );
}

export default function AftenSide({ params }: PageProps<"/aften/[id]">) {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-400">Henter …</p>}>
      <AftenIndhold params={params} />
    </Suspense>
  );
}
