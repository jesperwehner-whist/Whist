// Kører alle historiske runder gennem pointreglerne.
// Historikken har kun de endelige point, ikke antal stik, så for hver runde
// prøves alle mulige stik (og for sol: hvem der meldte med, og hvem der gik hjem).
// En runde godkendes, hvis reglerne kan give præcis de point, der står i historikken.
//
// Brug: node test/historik.mjs [op10|ingen]

import { readFileSync } from "node:fs";
import { beregnPoint, sum, SPILLERE } from "../lib/point.mjs";

const afrunding = process.argv[2] || "op10";
const aftener = JSON.parse(readFileSync(new URL("./historik.json", import.meta.url), "utf8"));

const ens = (a, b) => SPILLERE.every((s) => a[s] === b[s]);

function kanForklares(r, point) {
  const t = r.gameType;
  if (["sol", "rensol", "bord"].includes(t)) {
    const andre = SPILLERE.filter((s) => s !== r.declarer);
    for (let maske = 0; maske < 8; maske++) {
      const meldere = [r.declarer, ...andre.filter((_, i) => maske & (1 << i))];
      if (meldere.length === 4) continue;
      for (let kombi = 0; kombi < 2 ** meldere.length; kombi++) {
        const stikTaget = {};
        meldere.forEach((m, i) => (stikTaget[m] = (kombi >> i) & 1 ? 0 : 5));
        if (ens(beregnPoint({ spiltype: t, meldere, stikTaget }), point)) return true;
      }
    }
    return false;
  }
  const makker = r.partner || "";
  for (const trumf of t === "halve" ? ["spar", "klør"] : ["spar"])
    for (let stik = 0; stik <= 13; stik++) {
      const res = beregnPoint({ spiltype: t, melder: r.declarer, makker, meldt: Number(r.bid), stik, trumf }, { afrunding });
      if (!res.fejl && ens(res, point)) return true;
    }
  return false;
}

let iAlt = 0;
const afvigelser = [];
let ikkeNul = 0;
for (const a of aftener) {
  a.rounds.forEach((r, nr) => {
    iAlt++;
    const point = Object.fromEntries(SPILLERE.map((s) => [s, Number(r.points[s])]));
    if (sum(point) !== 0) ikkeNul++;
    if (!kanForklares(r, point)) {
      afvigelser.push({
        sæson: a.season, aften: a.eveningNum, runde: nr + 1, spil: r.gameType,
        meldt: r.bid || "", melder: r.declarer, makker: r.partner || "", ...point,
      });
    }
  });
}

console.log(`Afrunding: ${afrunding}`);
console.log(`Runder i alt: ${iAlt}`);
console.log(`Runder der ikke giver 0 i sum: ${ikkeNul}`);
console.log(`Runder reglerne ikke kan forklare: ${afvigelser.length}`);
if (process.argv.includes("--liste")) console.table(afvigelser);
else console.log(JSON.stringify(afvigelser));
