// Læser Jespers Excel-ark (fanen "Historik") og laver det om til importformatet,
// som databasens importer_historik forstår (samme form som den gamle apps backup).
// Pointene i arket er facit og bruges uændret.
import readExcelFile from "read-excel-file/node";

const SPILLERE = ["Peter", "Bjørn", "Kirk", "Wehner"];

function værdi(v) {
  return v === undefined ? null : v;
}

function tekst(v) {
  const x = værdi(v);
  if (x === null) return "";
  if (x instanceof Date) return x.toISOString().slice(0, 10);
  return String(x).trim();
}

const MÅNEDER = ["januar", "februar", "marts", "april", "maj", "juni", "juli", "august", "september", "oktober", "november", "december"];

/** Dato fra en celle: en Excel-dato, "08.04.2026", "8/4-2026", "2026-04-08" eller "8. april 2026". */
export function læsDato(v) {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const t = String(v ?? "").trim().toLowerCase();
  const iso = (å, m, d) => {
    const dato = new Date(Date.UTC(Number(å), Number(m) - 1, Number(d)));
    return dato.getUTCMonth() === Number(m) - 1 && dato.getUTCDate() === Number(d) ? dato.toISOString().slice(0, 10) : "";
  };
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return iso(m[1], m[2], m[3]);
  m = t.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (m) return iso(m[3], m[2], m[1]);
  m = t.match(/^(\d{1,2})\.?\s*([a-zæøå]+)\.?\s+(\d{4})$/);
  if (m) {
    const nr = MÅNEDER.findIndex((n) => n.startsWith(m[2].slice(0, 3)));
    if (nr >= 0) return iso(m[3], nr + 1, m[1]);
  }
  return "";
}

/** "9 Halve Gode" → { spiltype: "halve", meldt: 9, trumf: "klør" }. "Sol" → { spiltype: "sol" }. */
export function læsMelding(melding) {
  const m = String(melding ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!m) return null;
  if (m === "sol") return { spiltype: "sol" };
  if (m === "ren sol" || m === "rensol") return { spiltype: "rensol" };
  if (m === "bord" || m.startsWith("oplæg") || m.startsWith("bordl")) return { spiltype: "bord" };
  const bud = m.match(/^(\d{1,2}) (.+)$/);
  if (!bud) return null;
  const meldt = Number(bud[1]);
  const navn = bud[2];
  if (navn === "alm" || navn.startsWith("almindelig")) return { spiltype: "almindelig", meldt };
  if (navn === "halve gode") return { spiltype: "halve", meldt, trumf: "klør" };
  if (navn === "halve") return { spiltype: "halve", meldt };
  if (navn === "gode") return { spiltype: "gode", meldt, trumf: "klør" };
  return null;
}

/**
 * Læs arket. Returnerer { aftener, advarsler, fane }.
 * aftener: [{ season, eveningNum, date, arena, finished, rounds: [...] }]
 */
export async function læsExcel(buffer) {
  let ark;
  try {
    ark = await readExcelFile(Buffer.from(buffer));
  } catch {
    throw new Error("Filen kunne ikke læses som et Excel-ark (.xlsx).");
  }
  // Find fanen med runderne: helst "Historik", ellers den første fane, hvis overskriftsrække
  // (en af de første 5 rækker) har alle de nødvendige kolonner, fx "Samlet statistik".
  const behov = ["sæson", "aften", "melding", "melder", "makker", "gået hjem", ...SPILLERE.map((s) => s.toLowerCase())];
  const harKolonner = (række) => {
    const navne = (række ?? []).map((v) => tekst(v).toLowerCase());
    return behov.every((k) => navne.includes(k));
  };
  const find = (a) => (a.data ?? []).slice(0, 5).findIndex(harKolonner);
  const kandidater = [...ark].sort(
    (a, b) => Number(b.sheet.trim().toLowerCase() === "historik") - Number(a.sheet.trim().toLowerCase() === "historik"),
  );
  const historik = kandidater.find((a) => find(a) >= 0);
  if (!historik) {
    throw new Error(
      'Arket har ingen fane med kolonnerne Sæson, Aften, Melding, Melder, Makker, Gået Hjem og point for hver spiller (fx fanen "Historik").',
    );
  }
  const hovedRække = find(historik);
  const hoved = historik.data[hovedRække];
  const rækker = historik.data.slice(hovedRække + 1);

  const kolonne = {};
  hoved.forEach((navn, i) => {
    const n = tekst(navn).toLowerCase();
    if (n && !(n in kolonne)) kolonne[n] = i;
  });
  const aftener = new Map();
  const advarsler = [];
  rækker.forEach((række, i) => {
    const nr = hovedRække + i + 2; // rækkenummer i Excel
    const hent = (navn) => (navn in kolonne ? værdi(række[kolonne[navn]]) : null);
    const melding = tekst(hent("melding"));
    const point = Object.fromEntries(SPILLERE.map((s) => [s, værdi(hent(s.toLowerCase()))]));
    if (!melding && SPILLERE.every((s) => point[s] === null)) return; // tom række

    const saeson = Number(værdi(hent("sæson")));
    const aften = Number(værdi(hent("aften")));
    if (!Number.isInteger(saeson) || !Number.isInteger(aften)) {
      advarsler.push(`Række ${nr}: sæson eller aften mangler – sprunget over.`);
      return;
    }
    const nøgle = `${saeson}-${aften}`;
    if (!aftener.has(nøgle)) {
      const dato = værdi(hent("dato"));
      aftener.set(nøgle, {
        season: saeson,
        eveningNum: aften,
        date: læsDato(dato),
        arena: tekst(hent("arena")) || null,
        finished: true,
        imported: true,
        rounds: [],
      });
    }

    const spil = læsMelding(melding);
    if (!spil) advarsler.push(`Række ${nr}: ukendt melding "${melding}".`);
    const melder = tekst(hent("melder"));
    const makker = tekst(hent("makker"));
    const sol = spil && ["sol", "rensol", "bord"].includes(spil.spiltype);
    const pointTekst = {};
    for (const s of SPILLERE) {
      const v = point[s];
      if (v !== null && (typeof v !== "number" || !Number.isInteger(v))) {
        advarsler.push(`Række ${nr}: point for ${s} er ikke et helt tal.`);
      }
      pointTekst[s] = v === null ? "" : String(v);
    }

    aftener.get(nøgle).rounds.push({
      gameType: spil?.spiltype ?? null,
      declarer: melder,
      partner: sol ? "" : !makker || makker === melder ? "selv" : makker,
      coDeclarers: sol && makker && makker !== melder ? [makker] : [],
      bid: spil?.meldt ? String(spil.meldt) : "",
      trump: spil?.trumf === "klør" ? "♣" : null,
      hjem: tekst(hent("gået hjem")),
      points: pointTekst,
      autoPoints: false,
    });
  });

  return { aftener: [...aftener.values()], advarsler, fane: historik.sheet };
}
