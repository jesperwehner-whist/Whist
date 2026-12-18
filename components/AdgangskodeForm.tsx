"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { felt } from "@/components/Side";

export function AdgangskodeForm() {
  const [kode, setKode] = useState("");
  const [besked, setBesked] = useState<{ ok: boolean; tekst: string } | null>(null);
  const [travl, setTravl] = useState(false);

  async function gem(e: React.FormEvent) {
    e.preventDefault();
    if (kode.length < 8) {
      setBesked({ ok: false, tekst: "Brug mindst 8 tegn." });
      return;
    }
    setTravl(true);
    const { error } = await createClient().auth.updateUser({ password: kode });
    setTravl(false);
    if (error) {
      setBesked({
        ok: false,
        tekst: error.message.toLowerCase().includes("reauthentication")
          ? "Supabase kræver, at du lige har logget ind med mail for at skifte kode. Log ud, få en login-mail, og prøv igen."
          : "Koden kunne ikke gemmes. Prøv en anden – den må ikke være for simpel.",
      });
      return;
    }
    setKode("");
    setBesked({ ok: true, tekst: "Gemt. Fremover kan du logge ind med e-mail og denne adgangskode." });
  }

  return (
    <form onSubmit={gem} className="space-y-2">
      <input
        type="password"
        autoComplete="new-password"
        placeholder="Ny adgangskode (mindst 8 tegn)"
        className={felt}
        value={kode}
        onChange={(e) => setKode(e.target.value)}
      />
      <button className="w-full rounded-xl bg-stone-100 px-4 py-3 font-medium" disabled={travl}>
        {travl ? "Gemmer …" : "Gem adgangskode"}
      </button>
      {besked && (
        <p className={`rounded-xl p-3 text-sm ${besked.ok ? "bg-emerald-50 text-emerald-900" : "bg-red-50 text-red-800"}`}>
          {besked.tekst}
        </p>
      )}
    </form>
  );
}
