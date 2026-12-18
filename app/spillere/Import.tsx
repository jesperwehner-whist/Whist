"use client";

import { useState, useTransition } from "react";
import { importer } from "../actions";

/** Import af en JSON-backup fra den gamle app. Findes der allerede importerede aftener, erstattes de. */
export function Import({ importerede }: { importerede: number }) {
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [bekræftet, setBekræftet] = useState(false);
  const [travl, startTravl] = useTransition();
  const erstat = importerede > 0;

  function vælg(e: React.ChangeEvent<HTMLInputElement>) {
    const fil = e.target.files?.[0];
    if (!fil) return;
    startTravl(async () => {
      const svar = await importer(await fil.text(), erstat);
      setBesked(svar.fejl ? { ok: false, tekst: svar.fejl } : { ok: true, tekst: svar.ok ?? "Importeret" });
      setBekræftet(false);
      e.target.value = "";
    });
  }

  return (
    <div className="space-y-3">
      {erstat && (
        <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <input type="checkbox" className="mt-1" checked={bekræftet} onChange={(e) => setBekræftet(e.target.checked)} />
          <span>
            Erstat de {importerede} importerede aftener med indholdet af backuppen. Aftener spillet i den nye app
            bliver.
          </span>
        </label>
      )}
      <input
        type="file"
        accept=".json,application/json"
        onChange={vælg}
        disabled={travl || (erstat && !bekræftet)}
        className="block w-full text-sm disabled:opacity-40"
      />
      {travl && <p className="text-sm text-stone-500">Importerer …</p>}
      {besked && (
        <p className={`rounded-xl p-3 text-sm ${besked.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`}>
          {besked.tekst}
        </p>
      )}
    </div>
  );
}
