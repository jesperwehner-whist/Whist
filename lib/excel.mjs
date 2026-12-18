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
 * Læs arket. Returnerer { aftener, advarsler }.
 * aftener: [{ season, eveningNum, date, arena, finished, rounds: [...] }]
 */
export async function læsExcel(buffer) {
  let ark;
  try {
    ark = await readExcelFile(Buffer.from(buffer));
  } catch {
    throw new Error("Filen kunne ikke læses som et Excel-ark (.xlsx).");
  }
  const historik = ark.find((a) => a.sheet.trim().toLowerCase() === "historik");
  if (!historik) throw new Error('Arket har ingen fane, der hedder "Historik".');
  const [hoved = [], ...rækker] = historik.data;

  const kolonne = {};
  hoved.forEach((navn, i) => {
    kolonne[tekst(navn).toLowerCase()] = i;
  });
  const behov = ["sæson", "aften", "melding", "melder", "makker", "gået hjem", ...SPILLERE.map((s) => s.toLowerCase())];
  const mangler = behov.filter((k) => !(k in kolonne));
  if (mangler.length) throw new Error(`Fanen "Historik" mangler kolonnerne: ${mangler.join(", ")}`);

  const aftener = new Map();
  const advarsler = [];
  rækker.forEach((række, i) => {
    const nr = i + 2; // rækkenummer i Excel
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
        date: dato instanceof Date ? dato.toISOString().slice(0, 10) : "",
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

  return { aftener: [...aftener.values()], advarsler };
}
