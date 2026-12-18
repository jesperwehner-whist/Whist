"use client";

import { useState, useTransition } from "react";
import { importer } from "../actions";

export function Import() {
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [travl, startTravl] = useTransition();

  function vælg(e: React.ChangeEvent<HTMLInputElement>) {
    const fil = e.target.files?.[0];
    if (!fil) return;
    startTravl(async () => {
      const svar = await importer(await fil.text());
      setBesked(svar.fejl ? { ok: false, tekst: svar.fejl } : { ok: true, tekst: svar.ok ?? "Importeret" });
    });
  }

  return (
    <div className="space-y-2">
      <input type="file" accept=".json,application/json" onChange={vælg} disabled={travl} className="block w-full text-sm" />
      {travl && <p className="text-sm text-stone-500">Importerer …</p>}
      {besked && (
        <p className={`rounded-xl p-3 text-sm ${besked.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`}>
          {besked.tekst}
        </p>
      )}
    </div>
  );
}
