"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { supabaseKonfigureret } from "@/lib/supabase/env";
import { felt, knap, knapLys, Kort, Side } from "@/components/Side";

type Trin = "adgangskode" | "mail" | "kode";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [adgangskode, setAdgangskode] = useState("");
  const [kode, setKode] = useState("");
  const [trin, setTrin] = useState<Trin>("adgangskode");
  const [travl, setTravl] = useState(false);
  const [fejl, setFejl] = useState<string | null>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("fejl") === "link"
      ? "Linket virkede ikke. Det skal åbnes i samme browser, som du bad om det fra. Log ind med adgangskode i stedet, eller prøv igen."
      : null,
  );

  if (!supabaseKonfigureret) {
    return (
      <Side titel="Whist">
        <Kort>Appen er ikke forbundet til databasen endnu.</Kort>
        <p className="mt-6 text-xs text-stone-400">
          Version {process.env.NEXT_PUBLIC_BYGGE_ID} · adresse {process.env.NEXT_PUBLIC_SUPABASE_URL ? "fundet" : "mangler"} ·
          nøgle {process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ? "fundet" : "mangler"}
        </p>
      </Side>
    );
  }

  const mail = () => email.trim().toLowerCase();

  function videre() {
    router.replace("/");
    router.refresh();
  }

  async function logIndMedAdgangskode(e: React.FormEvent) {
    e.preventDefault();
    setTravl(true);
    setFejl(null);
    const { error } = await createClient().auth.signInWithPassword({ email: mail(), password: adgangskode });
    setTravl(false);
    if (error) {
      setFejl(
        "E-mail eller adgangskode passer ikke. Har du ikke lavet en adgangskode endnu, så log ind med en mail første gang og lav den under Spillere.",
      );
      return;
    }
    videre();
  }

  async function sendMail(e: React.FormEvent) {
    e.preventDefault();
    setTravl(true);
    setFejl(null);
    const { error } = await createClient().auth.signInWithOtp({
      email: mail(),
      options: { emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    setTravl(false);
    if (error) {
      setFejl(
        error.status === 429
          ? "Der er sendt for mange mails lige nu. Vent lidt, og prøv igen."
          : `Mailen kunne ikke sendes. Tjek adressen, og prøv igen. (Supabase: ${error.message})`,
      );
      return;
    }
    setTrin("kode");
  }

  async function tjekKode(e: React.FormEvent) {
    e.preventDefault();
    setTravl(true);
    setFejl(null);
    const { error } = await createClient().auth.verifyOtp({ email: mail(), token: kode.trim(), type: "email" });
    setTravl(false);
    if (error) {
      setFejl("Koden passer ikke eller er udløbet. Prøv igen, eller få en ny mail.");
      return;
    }
    videre();
  }

  const emailFelt = (
    <label className="block">
      <span className="mb-1 block text-stone-600">Din e-mail</span>
      <input
        className={felt}
        type="email"
        inputMode="email"
        autoComplete="username"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
    </label>
  );

  return (
    <Side titel="Log ind">
      <p className="mb-6 text-5xl" aria-hidden>
        ♠️
      </p>

      {trin === "adgangskode" && (
        <form onSubmit={logIndMedAdgangskode} className="space-y-4">
          {emailFelt}
          <label className="block">
            <span className="mb-1 block text-stone-600">Adgangskode</span>
            <input
              className={felt}
              type="password"
              autoComplete="current-password"
              required
              value={adgangskode}
              onChange={(e) => setAdgangskode(e.target.value)}
            />
          </label>
          <button className={knap} disabled={travl}>
            {travl ? "Logger ind …" : "Log ind"}
          </button>
          <button type="button" className={knapLys} onClick={() => setTrin("mail")}>
            Ingen adgangskode? Få en login-mail
          </button>
        </form>
      )}

      {trin === "mail" && (
        <form onSubmit={sendMail} className="space-y-4">
          {emailFelt}
          <button className={knap} disabled={travl}>
            {travl ? "Sender …" : "Send mig en login-mail"}
          </button>
          <p className="text-sm text-stone-500">
            Åbn mailen på samme enhed. Lav derefter en adgangskode under Spillere, så du ikke skal bruge mailen igen.
          </p>
          <button type="button" className={knapLys} onClick={() => setTrin("adgangskode")}>
            Tilbage til adgangskode
          </button>
        </form>
      )}

      {trin === "kode" && (
        <form onSubmit={tjekKode} className="space-y-4">
          <p className="text-stone-600">
            Vi har sendt en mail til <strong>{email}</strong>. Tryk på linket i mailen – eller skriv koden her, hvis der
            står en.
          </p>
          <input
            className={`${felt} text-center text-2xl tracking-[0.4em]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6,8}"
            maxLength={8}
            value={kode}
            onChange={(e) => setKode(e.target.value.replace(/\D/g, ""))}
          />
          <button className={knap} disabled={travl || kode.length < 6}>
            {travl ? "Tjekker …" : "Log ind med koden"}
          </button>
          <button type="button" className={knapLys} onClick={() => setTrin("adgangskode")}>
            Tilbage
          </button>
        </form>
      )}

      {fejl && <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-800">{fejl}</p>}
    </Side>
  );
}
