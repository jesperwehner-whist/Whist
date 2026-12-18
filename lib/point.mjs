// Pointregler for whist-kortaften.
// Ét sted i koden, som både appen og testene bruger.
//
// Grundprincip: hver runde giver 0 i sum blandt de fire spillere.

export const SPILLERE = ["Peter", "Bjørn", "Kirk", "Wehner"];

// Grundpoint for at gå præcis hjem, pr. meldt antal stik.
export const GRUNDPOINT = {
  almindelig: { 8: 40, 9: 60, 10: 80, 11: 120, 12: 180, 13: 240 },
  gode:       { 8: 60, 9: 80, 10: 120, 11: 180, 12: 240, 13: 360 },
  halve:      { 8: 60, 9: 80, 10: 120, 11: 180, 12: 240, 13: 360 },
  halveGode:  { 8: 80, 9: 120, 10: 180, 11: 240, 12: 360, 13: 420 },
};

// Tillæg pr. overstik og fradrag pr. manglende stik.
export const OVERSTIK = { almindelig: 5, gode: 10, halve: 10, halveGode: 20 };
export const UNDERSTIK = { almindelig: 10, gode: 20, halve: 20, halveGode: 40 };

// Sol-spil: hvad hver anden spiller betaler en melder, der går hjem,
// og hvor mange stik melderen højst må tage.
export const SOL = {
  sol:    { enhed: 60,  maksStik: 1 },
  rensol: { enhed: 80,  maksStik: 0 },
  bord:   { enhed: 120, maksStik: 0 },
};

export const SPILTYPER = ["almindelig", "gode", "halve", "sol", "rensol", "bord"];

// Halve med klør som trumf tæller som halve gode.
export function pointType(runde) {
  if (runde.spiltype === "halve" && runde.trumf === "klør") return "halveGode";
  return runde.spiltype;
}

// Afrunding af overstikstillæg. "op10" = op til nærmeste 10 (som appen gør i dag).
// "ingen" = tillægget bruges som det er (fx 15).
function afrund(tillæg, afrunding) {
  if (afrunding === "ingen") return tillæg;
  return Math.ceil(tillæg / 10) * 10;
}

function nul() {
  return Object.fromEntries(SPILLERE.map((s) => [s, 0]));
}

function fejl(besked) {
  return { fejl: besked };
}

// Et tomt felt er ikke det samme som 0.
function tal(v) {
  if (v === "" || v === null || v === undefined) return NaN;
  return Number(v);
}

// Resultatet for melderside i et almindeligt, gode- eller halve-spil.
export function melderResultat(type, meldt, stik, afrunding = "op10") {
  const grund = GRUNDPOINT[type][meldt];
  const forskel = stik - meldt;
  if (forskel >= 0) {
    return grund + (forskel > 0 ? afrund(forskel * OVERSTIK[type], afrunding) : 0);
  }
  return -grund - -forskel * UNDERSTIK[type];
}

// Beregn point for én runde.
// Returnerer { Peter, Bjørn, Kirk, Wehner } eller { fejl: "..." }.
//
// Almindelig/gode/halve:
//   { spiltype, melder, makker: navn | "selv", meldt, stik, trumf? }
// Sol/ren sol/bordlægger:
//   { spiltype, meldere: [navn, ...], stikTaget: { navn: antal } }
export function beregnPoint(runde, { afrunding = "op10" } = {}) {
  const { spiltype } = runde;
  if (!SPILTYPER.includes(spiltype)) return fejl("Ukendt spiltype");

  if (SOL[spiltype]) return beregnSol(runde);

  const { melder, makker } = runde;
  const meldt = tal(runde.meldt);
  const stik = tal(runde.stik);
  if (!SPILLERE.includes(melder)) return fejl("Vælg melder");
  if (!Number.isInteger(meldt) || meldt < 8 || meldt > 13) return fejl("Meldingen skal være 8–13");
  if (!Number.isInteger(stik) || stik < 0 || stik > 13) return fejl("Stik skal være 0–13");
  if (makker !== "selv" && (!SPILLERE.includes(makker) || makker === melder)) {
    return fejl("Vælg makker eller selvmakker");
  }

  const r = melderResultat(pointType(runde), meldt, stik, afrunding);
  const point = nul();
  if (makker === "selv") {
    // Selvmakker: melder får 3 gange, de tre andre hver det modsatte.
    for (const s of SPILLERE) point[s] = s === melder ? 3 * r : -r;
  } else {
    for (const s of SPILLERE) point[s] = s === melder || s === makker ? r : -r;
  }
  return point;
}

// Sol, ren sol og bordlægger.
// Der afregnes mellem hvert par af spillere:
//  - melder mod en, der ikke melder: melderen får enheden, hvis han går hjem, ellers betaler han den.
//  - to meldere mod hinanden: går begge hjem eller går begge bet, går det lige op (0).
//    Går den ene hjem og den anden bet, betaler taberen enheden til vinderen.
// Det giver fx for sol (enhed 60):
//   én melder hjem +180 / -60 -60 -60, bet -180 / +60 +60 +60
//   to meldere begge hjem +120 +120 / -120 -120, begge bet -120 -120 / +120 +120
//   to meldere, én hjem og én bet +180 -180 / 0 0
function beregnSol(runde) {
  const { enhed, maksStik } = SOL[runde.spiltype];
  const meldere = runde.meldere || [];
  if (meldere.length === 0) return fejl("Vælg melder");
  if (new Set(meldere).size !== meldere.length || !meldere.every((m) => SPILLERE.includes(m))) {
    return fejl("Ugyldige meldere");
  }
  if (meldere.length === SPILLERE.length) return fejl("Mindst én spiller skal spille imod");

  const hjem = {};
  for (const m of meldere) {
    const stik = tal((runde.stikTaget || {})[m]);
    if (!Number.isInteger(stik) || stik < 0 || stik > 13) return fejl(`Angiv stik for ${m}`);
    hjem[m] = stik <= maksStik;
  }

  const point = nul();
  for (let i = 0; i < SPILLERE.length; i++) {
    for (let j = i + 1; j < SPILLERE.length; j++) {
      const a = SPILLERE[i];
      const b = SPILLERE[j];
      const aMelder = a in hjem;
      const bMelder = b in hjem;
      let tilA = 0; // hvad a får fra b
      if (aMelder && bMelder) {
        if (hjem[a] !== hjem[b]) tilA = hjem[a] ? enhed : -enhed;
      } else if (aMelder) {
        tilA = hjem[a] ? enhed : -enhed;
      } else if (bMelder) {
        tilA = hjem[b] ? -enhed : enhed;
      }
      point[a] += tilA;
      point[b] -= tilA;
    }
  }
  return point;
}

export function sum(point) {
  return SPILLERE.reduce((t, s) => t + point[s], 0);
}
