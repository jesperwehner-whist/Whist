import { test } from "node:test";
import assert from "node:assert/strict";
import { beregnPoint, sum, SPILLERE } from "../lib/point.mjs";

const p = (Peter, Bjørn, Kirk, Wehner) => ({ Peter, Bjørn, Kirk, Wehner });

// --- Eksempler aftalt med spillerne (facit) ---

test("selvmakker: melder får 3 gange, de andre hver det modsatte", () => {
  // almindelig 9 præcis hjem = 60
  assert.deepEqual(
    beregnPoint({ spiltype: "almindelig", melder: "Peter", makker: "selv", meldt: 9, stik: 9 }),
    p(180, -60, -60, -60),
  );
  // gode 9, 2 stik for lidt = -80 - 2*20 = -120
  assert.deepEqual(
    beregnPoint({ spiltype: "gode", melder: "Kirk", makker: "selv", meldt: 9, stik: 7 }),
    p(120, 120, -360, 120),
  );
});

test("sol, én melder", () => {
  assert.deepEqual(beregnPoint({ spiltype: "sol", meldere: ["Bjørn"], stikTaget: { Bjørn: 1 } }), p(-60, 180, -60, -60));
  assert.deepEqual(beregnPoint({ spiltype: "sol", meldere: ["Bjørn"], stikTaget: { Bjørn: 2 } }), p(60, -180, 60, 60));
});

test("sol, to meldere begge hjem: 120 hver", () => {
  assert.deepEqual(
    beregnPoint({ spiltype: "sol", meldere: ["Kirk", "Wehner"], stikTaget: { Kirk: 0, Wehner: 1 } }),
    p(-120, -120, 120, 120),
  );
});

test("sol, to meldere, én hjem og én bet: +180 og -180, de andre 0", () => {
  assert.deepEqual(
    beregnPoint({ spiltype: "sol", meldere: ["Kirk", "Wehner"], stikTaget: { Kirk: 0, Wehner: 3 } }),
    p(0, 0, 180, -180),
  );
});

test("sol, to meldere begge bet: -120 hver", () => {
  assert.deepEqual(
    beregnPoint({ spiltype: "sol", meldere: ["Kirk", "Wehner"], stikTaget: { Kirk: 2, Wehner: 2 } }),
    p(120, 120, -120, -120),
  );
});

test("ren sol og bordlægger følger samme princip med 80 og 120", () => {
  assert.deepEqual(beregnPoint({ spiltype: "rensol", meldere: ["Peter"], stikTaget: { Peter: 0 } }), p(240, -80, -80, -80));
  assert.deepEqual(beregnPoint({ spiltype: "rensol", meldere: ["Peter"], stikTaget: { Peter: 1 } }), p(-240, 80, 80, 80));
  assert.deepEqual(
    beregnPoint({ spiltype: "rensol", meldere: ["Peter", "Kirk"], stikTaget: { Peter: 0, Kirk: 0 } }),
    p(160, -160, 160, -160),
  );
  assert.deepEqual(
    beregnPoint({ spiltype: "rensol", meldere: ["Peter", "Kirk"], stikTaget: { Peter: 0, Kirk: 1 } }),
    p(240, 0, -240, 0),
  );
  assert.deepEqual(beregnPoint({ spiltype: "bord", meldere: ["Wehner"], stikTaget: { Wehner: 0 } }), p(-120, -120, -120, 360));
});

test("grundpoint, overstik og bet med makker", () => {
  const r = (spiltype, meldt, stik, trumf) =>
    beregnPoint({ spiltype, melder: "Peter", makker: "Bjørn", meldt, stik, trumf }).Peter;
  assert.equal(r("almindelig", 9, 9), 60);
  assert.equal(r("almindelig", 9, 10), 70); // 5 rundet op til 10
  assert.equal(r("almindelig", 9, 12), 80); // 15 rundet op til 20
  assert.equal(r("almindelig", 9, 7), -80); // -60 - 2*10
  assert.equal(r("gode", 10, 11), 130);
  assert.equal(r("halve", 9, 9, "hjerter"), 80);
  assert.equal(r("halve", 9, 9, "klør"), 120); // halve gode
  assert.equal(r("halve", 9, 8, "klør"), -160); // -120 - 40
});

// --- Alle kombinationer skal give 0 i sum ---

test("alle almindelige, gode og halve spil giver 0 i sum", () => {
  let antal = 0;
  for (const spiltype of ["almindelig", "gode", "halve"])
    for (const trumf of ["klør", "spar"])
      for (const melder of SPILLERE)
        for (const makker of ["selv", ...SPILLERE.filter((s) => s !== melder)])
          for (let meldt = 8; meldt <= 13; meldt++)
            for (let stik = 0; stik <= 13; stik++)
              for (const afrunding of ["op10", "ingen"]) {
                const point = beregnPoint({ spiltype, melder, makker, meldt, stik, trumf }, { afrunding });
                assert.ok(!point.fejl, JSON.stringify(point));
                assert.equal(sum(point), 0, JSON.stringify({ spiltype, melder, makker, meldt, stik }));
                antal++;
              }
  assert.ok(antal > 10000);
});

test("alle sol-spil med 1–3 meldere giver 0 i sum", () => {
  const delmængder = [];
  for (let maske = 1; maske < 15; maske++) delmængder.push(SPILLERE.filter((_, i) => maske & (1 << i)));
  for (const spiltype of ["sol", "rensol", "bord"])
    for (const meldere of delmængder)
      for (let kombi = 0; kombi < 3 ** meldere.length; kombi++) {
        const stikTaget = {};
        meldere.forEach((m, i) => (stikTaget[m] = Math.floor(kombi / 3 ** i) % 3));
        const point = beregnPoint({ spiltype, meldere, stikTaget });
        assert.ok(!point.fejl);
        assert.equal(sum(point), 0);
      }
});

// --- Ugyldige indtastninger giver en fejlbesked, ikke point ---

test("ugyldige runder afvises", () => {
  assert.ok(beregnPoint({ spiltype: "almindelig", melder: "Peter", makker: "Peter", meldt: 9, stik: 9 }).fejl);
  assert.ok(beregnPoint({ spiltype: "almindelig", melder: "Peter", makker: "Bjørn", meldt: 7, stik: 9 }).fejl);
  assert.ok(beregnPoint({ spiltype: "almindelig", melder: "Peter", makker: "Bjørn", meldt: 9, stik: 14 }).fejl);
  assert.ok(beregnPoint({ spiltype: "almindelig", melder: "Peter", makker: "Bjørn", meldt: 9, stik: "" }).fejl);
  assert.ok(beregnPoint({ spiltype: "sol", meldere: [], stikTaget: {} }).fejl);
  assert.ok(beregnPoint({ spiltype: "sol", meldere: ["Peter"], stikTaget: {} }).fejl);
  assert.ok(beregnPoint({ spiltype: "sol", meldere: SPILLERE, stikTaget: { Peter: 0, Bjørn: 0, Kirk: 0, Wehner: 0 } }).fejl);
});
