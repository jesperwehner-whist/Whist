"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { kraevSpiller } from "@/lib/spiller";
import { erSol, tal, udregn, type Spiltype } from "@/lib/runde";
import { SPILLERE as spillere } from "@/lib/point.mjs";
import { læsExcel } from "@/lib/excel.mjs";

type Svar = { fejl?: string; ok?: string };

/** Alle handlinger kræver, at man er logget ind som en af spillerne. Adgangen tjekkes også i databasen. */
async function spiller() {
  const s = await kraevSpiller();
  if (!s.mig) throw new Error("Du er ikke spiller i whist-regnskabet.");
  return s;
}

function opdater(aftenId?: number | string) {
  revalidatePath("/");
  revalidatePath("/historik");
  if (aftenId) revalidatePath(`/aften/${aftenId}`);
}

export async function logUd() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function startAften(formData: FormData) {
  const { supabase } = await spiller();
  const saeson = Number(formData.get("saeson"));
  const nr = Number(formData.get("nr"));
  const dato = String(formData.get("dato") ?? "");
  const vaert = String(formData.get("vaert") ?? "");
  if (!Number.isInteger(saeson) || saeson < 1 || !Number.isInteger(nr) || nr < 1) redirect("/");
  const { data, error } = await supabase
    .from("aftener")
    .insert({
      saeson,
      nr,
      dato: /^\d{4}-\d{2}-\d{2}$/.test(dato) ? dato : null,
      vaert: spillere.includes(vaert) ? vaert : null,
    })
    .select("id")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Aftenen kunne ikke oprettes");
  opdater();
  redirect(`/aften/${data.id}`);
}

export type RundeData = {
  aftenId: number;
  id?: number;
  spiltype: Spiltype;
  melder: string | null;
  makker: string | null;
  meldt: number | null;
  stik: number | null;
  trumf: string | null;
  meldere: string[];
  stikTaget: Record<string, number>;
};

export async function gemRunde(d: RundeData): Promise<Svar> {
  const { supabase } = await spiller();
  const sol = erSol(d.spiltype);
  const { fejl, point } = udregn(
    sol
      ? { spiltype: d.spiltype, meldere: d.meldere, stikTaget: d.stikTaget }
      : { spiltype: d.spiltype, melder: d.melder, makker: d.makker, meldt: d.meldt, stik: d.stik, trumf: d.trumf },
  );
  if (fejl !== null) return { fejl };

  // Kun de felter, der hører til spiltypen, gemmes. Databasen regner selv pointene ud igen.
  const felter = {
    spiltype: d.spiltype,
    melder: sol ? d.meldere[0] : d.melder,
    makker: sol ? null : d.makker,
    meldt: sol ? null : d.meldt,
    stik: sol ? null : d.stik,
    trumf: d.spiltype === "gode" ? "klør" : sol ? null : d.trumf,
    meldere: sol ? d.meldere : null,
    stik_taget: sol ? Object.fromEntries(d.meldere.map((m) => [m, d.stikTaget[m]])) : null,
    point,
  };

  if (d.id) {
    const { error, count } = await supabase
      .from("runder")
      .update(felter, { count: "exact" })
      .eq("id", d.id)
      .eq("aften_id", d.aftenId);
    if (error) return { fejl: error.message };
    if (!count) return { fejl: "Runden kunne ikke rettes. Er aftenen afsluttet?" };
  } else {
    const { data: sidste } = await supabase
      .from("runder")
      .select("nr")
      .eq("aften_id", d.aftenId)
      .order("nr", { ascending: false })
      .limit(1)
      .maybeSingle();
    const { error } = await supabase.from("runder").insert({ aften_id: d.aftenId, nr: (sidste?.nr ?? 0) + 1, ...felter });
    if (error) return { fejl: error.message.includes("row-level security") ? "Aftenen er afsluttet." : error.message };
  }
  opdater(d.aftenId);
  return { ok: "Gemt" };
}

export async function sletRunde(formData: FormData) {
  const { supabase } = await spiller();
  const id = Number(formData.get("id"));
  const aftenId = Number(formData.get("aften_id"));
  await supabase.from("runder").delete().eq("id", id).eq("aften_id", aftenId);
  opdater(aftenId);
}

export async function afslutAften(formData: FormData) {
  const { supabase } = await spiller();
  const id = Number(formData.get("id"));
  await supabase.from("aftener").update({ afsluttet: true }).eq("id", id);
  opdater(id);
  redirect("/");
}

export async function genaabnAften(formData: FormData) {
  const { supabase, mig } = await spiller();
  if (!mig?.er_admin) return;
  const id = Number(formData.get("id"));
  await supabase.from("aftener").update({ afsluttet: false }).eq("id", id);
  opdater(id);
}

export async function sletAften(formData: FormData) {
  const { supabase, mig } = await spiller();
  if (!mig?.er_admin) return;
  const id = Number(formData.get("id"));
  await supabase.from("aftener").delete().eq("id", id);
  opdater();
  redirect("/historik");
}

export async function saetEmail(formData: FormData) {
  const { supabase, mig } = await spiller();
  if (!mig?.er_admin) return;
  const navn = String(formData.get("navn") ?? "");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!spillere.includes(navn)) return;
  await supabase
    .from("spillere")
    .update({ email: email.includes("@") ? email : null })
    .eq("navn", navn);
  revalidatePath("/spillere");
}

/** Importér historikken fra Jespers Excel-ark (.xlsx) eller den gamle apps JSON-backup. */
export async function importerFil(formData: FormData): Promise<Svar> {
  const { supabase, mig } = await spiller();
  if (!mig?.er_admin) return { fejl: "Kun administrator kan importere." };
  const fil = formData.get("fil");
  const erstat = formData.get("erstat") === "ja";
  if (!(fil instanceof File) || fil.size === 0) return { fejl: "Vælg en fil." };

  let data: unknown;
  let advarsler: string[] = [];
  if (fil.name.toLowerCase().endsWith(".xlsx")) {
    try {
      const læst = await læsExcel(await fil.arrayBuffer());
      data = læst.aftener;
      advarsler = læst.advarsler;
    } catch (e) {
      return { fejl: e instanceof Error ? e.message : "Arket kunne ikke læses." };
    }
  } else {
    try {
      data = JSON.parse((await fil.text()).replace(/^\uFEFF/, ""));
    } catch {
      return { fejl: "Filen er hverken et Excel-ark (.xlsx) eller en JSON-backup fra den gamle app." };
    }
  }
  if (!Array.isArray(data) || data.length === 0) return { fejl: "Der blev ikke fundet nogen kortaftener i filen." };

  const { data: svar, error } = await supabase.rpc("importer_historik", { data, erstat });
  if (error) return { fejl: error.message };
  const r = svar as { aftener: number; runder: number; regnet_ud: number; sprunget_over: number; ikke_nul: number };
  opdater();
  const dele = [`Importeret: ${tal(r.aftener)} aftener og ${tal(r.runder)} runder.`];
  if (r.regnet_ud) dele.push(`${tal(r.regnet_ud)} runder fik point regnet ud.`);
  if (r.sprunget_over) dele.push(`${tal(r.sprunget_over)} runder uden spiltype blev sprunget over.`);
  if (r.ikke_nul) dele.push(`${tal(r.ikke_nul)} runder giver ikke 0 i sum.`);
  if (advarsler.length) dele.push(`Bemærk: ${advarsler.slice(0, 5).join(" ")}${advarsler.length > 5 ? ` (og ${advarsler.length - 5} mere)` : ""}`);
  return { ok: dele.join(" ") };
}
