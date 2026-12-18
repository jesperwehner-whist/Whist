"use client";

import { useRef, useState, useTransition } from "react";
import { erSol, fortegn, spillere, SPILTYPER, TRUMFER, udregn, type Runde, type Spiltype } from "@/lib/runde";
import { knap } from "@/components/Side";
import { gemRunde } from "../../actions";

const MELDINGER = [8, 9, 10, 11, 12, 13];
const STIK = Array.from({ length: 14 }, (_, i) => i);
// I sol-spil betyder kun hjem eller bet noget, så 6 dækker "6 eller flere"
const SOL_STIK = [0, 1, 2, 3, 4, 5, 6];

function Chip({
  valgt,
  onClick,
  children,
  className = "",
}: {
  valgt: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={valgt}
      className={`rounded-xl px-3 py-2.5 text-base font-medium ${
        valgt ? "bg-emerald-800 text-white" : "bg-stone-100 text-stone-800 active:bg-stone-200"
      } ${className}`}
    >
      {children}
    </button>
  );
}

function Trin({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 text-sm font-medium text-stone-600">{titel}</p>
      {children}
    </div>
  );
}

export function RundeForm({ aftenId, runde }: { aftenId: number; runde?: Runde }) {
  const start = () => ({
    spiltype: (runde?.spiltype ?? null) as Spiltype | null,
    melder: runde?.melder ?? null,
    makker: runde?.makker ?? null,
    trumf: runde?.trumf ?? null,
    meldt: runde?.meldt ?? null,
    stik: runde?.stik ?? null,
    meldere: runde?.meldere ?? (runde?.melder && erSol(runde.spiltype) ? [runde.melder] : []),
    stikTaget: Object.fromEntries(
      Object.entries(runde?.stik_taget ?? {}).map(([k, v]) => [k, Number(v)]),
    ) as Record<string, number>,
  });
  const [r, setR] = useState(start);
  const [fejl, setFejl] = useState<string | null>(null);
  const [travl, startTravl] = useTransition();
  const ref = useRef<HTMLDivElement>(null);
  const saet = (ændring: Partial<ReturnType<typeof start>>) => {
    setFejl(null);
    setR((f) => ({ ...f, ...ændring }));
  };

  const sol = erSol(r.spiltype);
  const type = SPILTYPER.find((t) => t.id === r.spiltype);
  const svar = r.spiltype
    ? udregn(
        sol
          ? { spiltype: r.spiltype, meldere: r.meldere, stikTaget: r.stikTaget }
          : { spiltype: r.spiltype, melder: r.melder, makker: r.makker, meldt: r.meldt, stik: r.stik, trumf: r.trumf },
      )
    : null;
  const point = svar?.point ?? null;

  function gem() {
    if (!r.spiltype || !point) return;
    startTravl(async () => {
      const svar = await gemRunde({
        aftenId,
        id: runde?.id,
        spiltype: r.spiltype as Spiltype,
        melder: r.melder,
        makker: r.makker,
        meldt: r.meldt,
        stik: r.stik,
        trumf: r.trumf,
        meldere: r.meldere,
        stikTaget: r.stikTaget,
      });
      if (svar.fejl) {
        setFejl(svar.fejl);
        return;
      }
      if (runde) {
        const details = ref.current?.closest("details");
        if (details) details.open = false;
      } else {
        setR({ ...start(), spiltype: null });
      }
    });
  }

  return (
    <div ref={ref} className="space-y-5">
      <Trin titel="Spil">
        <div className="grid grid-cols-3 gap-2">
          {SPILTYPER.map((t) => (
            <Chip
              key={t.id}
              valgt={r.spiltype === t.id}
              onClick={() =>
                saet({
                  spiltype: t.id,
                  trumf: t.id === "gode" ? "klør" : r.spiltype === "gode" ? null : r.trumf,
                  meldere: erSol(t.id) && !erSol(r.spiltype) ? [] : r.meldere,
                })
              }
              className="flex flex-col items-center gap-0.5 px-1 text-sm"
            >
              <span className="text-lg leading-none">{t.tegn}</span>
              {t.navn}
            </Chip>
          ))}
        </div>
        {type && <p className="mt-2 text-sm text-stone-500">{type.om}</p>}
      </Trin>

      {r.spiltype && !sol && (
        <>
          <Trin titel="Melder">
            <div className="grid grid-cols-4 gap-2">
              {spillere.map((s) => (
                <Chip
                  key={s}
                  valgt={r.melder === s}
                  onClick={() => saet({ melder: s, makker: r.makker === s ? null : r.makker })}
                  className="px-0.5 text-[15px]"
                >
                  {s}
                </Chip>
              ))}
            </div>
          </Trin>

          {r.melder && (
            <Trin titel="Makker">
              <div className="grid grid-cols-4 gap-2">
                {spillere
                  .filter((s) => s !== r.melder)
                  .map((s) => (
                    <Chip key={s} valgt={r.makker === s} onClick={() => saet({ makker: s })} className="px-0.5 text-[15px]">
                      {s}
                    </Chip>
                  ))}
                <Chip valgt={r.makker === "selv"} onClick={() => saet({ makker: "selv" })} className="px-1 text-sm">
                  Selv&shy;makker
                </Chip>
              </div>
            </Trin>
          )}

          {r.spiltype !== "gode" && (
            <Trin titel={r.spiltype === "halve" ? "Trumf (klør giver halve gode)" : "Trumf"}>
              <div className="grid grid-cols-4 gap-2">
                {TRUMFER.map((t) => (
                  <Chip
                    key={t.id}
                    valgt={r.trumf === t.id}
                    onClick={() => saet({ trumf: r.trumf === t.id ? null : t.id })}
                    className="px-1"
                  >
                    <span className={t.roed && r.trumf !== t.id ? "text-red-700" : ""}>{t.tegn}</span> {t.navn}
                  </Chip>
                ))}
              </div>
            </Trin>
          )}

          <Trin titel="Meldt">
            <div className="grid grid-cols-6 gap-2">
              {MELDINGER.map((m) => (
                <Chip key={m} valgt={r.meldt === m} onClick={() => saet({ meldt: m })} className="px-0">
                  {m}
                </Chip>
              ))}
            </div>
          </Trin>

          <Trin titel="Stik taget (melder og makker)">
            <div className="grid grid-cols-7 gap-1.5">
              {STIK.map((s) => (
                <Chip key={s} valgt={r.stik === s} onClick={() => saet({ stik: s })} className="px-0">
                  {s}
                </Chip>
              ))}
            </div>
            {r.meldt !== null && r.stik !== null && (
              <p className="mt-2 text-sm text-stone-500">
                {r.stik === r.meldt
                  ? "Præcis hjem ✓"
                  : r.stik > r.meldt
                    ? `${r.stik - r.meldt} overstik`
                    : `${r.meldt - r.stik} stik for lidt`}
              </p>
            )}
          </Trin>
        </>
      )}

      {sol && (
        <>
          <Trin titel="Hvem meldte? (vælg en eller flere)">
            <div className="grid grid-cols-4 gap-2">
              {spillere.map((s) => {
                const med = r.meldere.includes(s);
                return (
                  <Chip
                    key={s}
                    valgt={med}
                    onClick={() => saet({ meldere: med ? r.meldere.filter((m) => m !== s) : [...r.meldere, s] })}
                    className="px-0.5 text-[15px]"
                  >
                    {s}
                  </Chip>
                );
              })}
            </div>
          </Trin>
          {r.meldere.map((m) => (
            <Trin key={m} titel={`Stik taget af ${m}`}>
              <div className="grid grid-cols-7 gap-1.5">
                {SOL_STIK.map((s) => (
                  <Chip
                    key={s}
                    valgt={r.stikTaget[m] === s || (s === 6 && r.stikTaget[m] > 6)}
                    onClick={() => saet({ stikTaget: { ...r.stikTaget, [m]: s } })}
                    className="px-0"
                  >
                    {s === 6 ? "6+" : s}
                  </Chip>
                ))}
              </div>
            </Trin>
          ))}
        </>
      )}

      {point && (
        <div className="grid grid-cols-4 gap-2 rounded-2xl bg-emerald-50 p-3 text-center">
          {spillere.map((s) => (
            <div key={s}>
              <p className="text-xs text-stone-500">{s}</p>
              <p className={`text-lg font-semibold tabular-nums ${point[s] < 0 ? "text-red-700" : "text-emerald-900"}`}>
                {fortegn(point[s])}
              </p>
            </div>
          ))}
        </div>
      )}
      {svar?.fejl && <p className="text-sm text-stone-500">{svar.fejl}</p>}
      {fejl && <p className="rounded-xl bg-red-50 p-3 text-red-800">{fejl}</p>}

      <button type="button" className={knap} disabled={!point || travl} onClick={gem}>
        {travl ? "Gemmer …" : runde ? "Gem rettelse" : "Gem runde"}
      </button>
    </div>
  );
}
