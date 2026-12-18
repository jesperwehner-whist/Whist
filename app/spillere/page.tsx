import { Suspense } from "react";
import { redirect } from "next/navigation";
import { kraevSpiller } from "@/lib/spiller";
import { felt, Kort, Side } from "@/components/Side";
import { AdgangskodeForm } from "@/components/AdgangskodeForm";
import { saetEmail } from "../actions";
import { Import } from "./Import";

type Spiller = { navn: string; email: string | null; user_id: string | null; er_admin: boolean };

async function SpillereIndhold() {
  const { supabase, mig } = await kraevSpiller();
  if (!mig) redirect("/");

  const [{ data: liste }, { count: importerede }] = await Promise.all([
    supabase.from("spillere").select("navn, email, user_id, er_admin").order("raekkefoelge").returns<Spiller[]>(),
    supabase.from("aftener").select("id", { count: "exact", head: true }).eq("importeret", true),
  ]);

  return (
    <Side titel="Spillere" tilbage="/">
      <div className="space-y-4">
        <Kort>
          <ul className="divide-y divide-stone-100">
            {liste?.map((s) => (
              <li key={s.navn} className="py-3">
                <p className="font-medium">
                  {s.navn} {s.navn === mig.navn && <span className="text-stone-400">(dig)</span>}
                  {s.er_admin && <span className="ml-2 text-sm text-emerald-700">administrator</span>}
                </p>
                <p className="text-sm text-stone-500">
                  {s.email ?? "Ingen e-mail endnu"} · {s.user_id ? "har logget ind" : "har ikke logget ind"}
                </p>
                {mig.er_admin && !s.er_admin && (
                  <form action={saetEmail} className="mt-2 flex gap-2">
                    <input type="hidden" name="navn" value={s.navn} />
                    <input
                      name="email"
                      type="email"
                      inputMode="email"
                      placeholder={`${s.navn}s e-mail`}
                      defaultValue={s.email ?? ""}
                      className={felt}
                    />
                    <button className="rounded-xl bg-stone-100 px-4 font-medium">Gem</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
          {mig.er_admin && (
            <p className="mt-3 text-sm text-stone-500">
              Når en spiller logger ind med den e-mail, du har skrevet, bliver vedkommende knyttet til sit navn.
            </p>
          )}
        </Kort>

        <Kort>
          <h2 className="mb-1 font-semibold">Din adgangskode</h2>
          <p className="mb-3 text-sm text-stone-500">
            Med en adgangskode kan du logge ind direkte i appen på hjemmeskærmen og bliver ved med at være logget ind.
          </p>
          <AdgangskodeForm />
        </Kort>

        {mig.er_admin && (
          <Kort>
            <h2 className="mb-1 font-semibold">Importér historikken</h2>
            <p className="mb-3 text-sm text-stone-500">
              {importerede
                ? `Der er ${importerede} importerede aftener. Har den gamle app nyere aftener, kan du importere en ny backup, som erstatter dem.`
                : "Vælg JSON-backuppen fra den gamle app."}{" "}
              Backuppen hentes med knappen “Download backup” under Historik i den gamle app. Pointene bevares, som de står.
            </p>
            <Import importerede={importerede ?? 0} />
          </Kort>
        )}
      </div>
    </Side>
  );
}

export default function Spillere() {
  return (
    <Suspense fallback={<p className="p-8 text-center text-stone-400">Henter …</p>}>
      <SpillereIndhold />
    </Suspense>
  );
}
