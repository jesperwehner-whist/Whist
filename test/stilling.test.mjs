import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aftenensSæsonpoint, placeringer, sæsonstilling } from "../lib/stilling.mjs";

const S = ["Peter", "Bjørn", "Kirk", "Wehner"];
const p = (Peter, Bjørn, Kirk, Wehner) => ({ Peter, Bjørn, Kirk, Wehner });

test("placering og sæsonpoint 4-3-2-1 for én aften", () => {
  assert.deepEqual(placeringer(p(300, -100, 100, -300)), p(1, 3, 2, 4));
  assert.deepEqual(aftenensSæsonpoint(p(300, -100, 100, -300)), p(4, 2, 3, 1));
});

test("lige point på en aften giver samme placering, som Excels RANK", () => {
  // To deler 2.-pladsen: begge får 3, sidstepladsen får 1
  assert.deepEqual(placeringer(p(200, 0, 0, -200)), p(1, 2, 2, 4));
  assert.deepEqual(aftenensSæsonpoint(p(200, 0, 0, -200)), p(4, 3, 3, 1));
  // To deler 1.-pladsen
  assert.deepEqual(aftenensSæsonpoint(p(100, 100, -100, -100)), p(4, 4, 2, 2));
  // Alle lige
  assert.deepEqual(aftenensSæsonpoint(p(0, 0, 0, 0)), p(4, 4, 4, 4));
});

test("lige point på en aften afgøres af flest meldinger", () => {
  // Bjørn og Kirk har begge 0 point; Kirk har meldt 5 gange, Bjørn 3 gange
  const m = p(4, 3, 5, 2);
  assert.deepEqual(placeringer(p(200, 0, 0, -200), m), p(1, 3, 2, 4));
  assert.deepEqual(aftenensSæsonpoint(p(200, 0, 0, -200), m), p(4, 2, 3, 1));
  // Lige point og lige mange meldinger: de deler placeringen
  assert.deepEqual(aftenensSæsonpoint(p(200, 0, 0, -200), p(1, 4, 4, 1)), p(4, 3, 3, 1));
  // Meldinger betyder kun noget ved lige point
  assert.deepEqual(aftenensSæsonpoint(p(300, 100, -100, -300), p(0, 9, 9, 9)), p(4, 3, 2, 1));
  // Sæsonstillingen bruger meldingerne
  const st = sæsonstilling([{ point: p(200, 0, 0, -200), meldinger: m }], S);
  assert.deepEqual(st.map((r) => [r.navn, r.saesonpoint, r.sejre]), [["Peter", 4, 1], ["Kirk", 3, 0], ["Bjørn", 2, 0], ["Wehner", 1, 0]]);
});

test("sæsonen afgøres af sæsonpoint, så af flest sejre, så af point", () => {
  const aftener = [
    { point: p(500, 100, -200, -400) }, // Peter 4, Bjørn 3, Kirk 2, Wehner 1
    { point: p(-400, -200, 100, 500) }, // Wehner 4, Kirk 3, Bjørn 2, Peter 1
    { point: p(50, 40, -30, -60) }, //    Peter 4, Bjørn 3, Kirk 2, Wehner 1
  ];
  const st = sæsonstilling(aftener, S);
  // Peter 9 (2 sejre), Bjørn 8, Kirk 7, Wehner 6
  assert.deepEqual(st.map((r) => [r.navn, r.saesonpoint, r.sejre]), [["Peter", 9, 2], ["Bjørn", 8, 0], ["Kirk", 7, 0], ["Wehner", 6, 1]]);

  // Lige sæsonpoint: flest sejre vinder, også selv om den anden har flest point
  const lige = sæsonstilling(
    [{ point: p(100, 900, -500, -500) }, { point: p(100, -50, -40, -10) }, { point: p(-300, 200, 50, 50) }],
    S,
  );
  // Bjørn 4+1+4 = 9. Peter 3+4+1 = 8 (1 sejr). Wehner 2+3+3 = 8 (0 sejre). Kirk 2+2+3 = 7.
  assert.deepEqual(lige.map((r) => [r.navn, r.saesonpoint, r.sejre]), [["Bjørn", 9, 2], ["Peter", 8, 1], ["Wehner", 8, 0], ["Kirk", 7, 0]]);
});

test("ved lige sæsonpoint går den med flest sejre foran den med flest point", () => {
  const st = sæsonstilling(
    [
      { point: p(10, 500, -255, -255) }, // Bjørn 4, Peter 3, Kirk/Wehner delt 3. (2 hver)
      { point: p(20, -10, -5, -5) }, //    Peter 4, Kirk/Wehner delt 2. (3 hver), Bjørn 1
    ],
    S,
  );
  // Peter 3+4 = 7 (1 sejr, 30 point). Bjørn 4+1 = 5. Kirk 2+3 = 5. Wehner 5.
  assert.equal(st[0].navn, "Peter");
  // Bjørn, Kirk og Wehner har 5 sæsonpoint; Bjørn har en sejr og går foran
  assert.equal(st[1].navn, "Bjørn");
  // Kirk og Wehner er helt lige og deler pladsen
  assert.equal(st[2].plads, st[3].plads);
});

test("sæson 11 fra historikken", () => {
  const H = JSON.parse(readFileSync(new URL("./historik.json", import.meta.url), "utf8"));
  const aftener = H.filter((a) => a.season === 11).map((a) => {
    const point = Object.fromEntries(S.map((n) => [n, 0]));
    for (const r of a.rounds) for (const n of S) point[n] += parseInt(r.points[n]) || 0;
    return { point };
  });
  const st = sæsonstilling(aftener, S);
  assert.equal(st.reduce((s, r) => s + r.aftener, 0), 7 * 4);
  assert.equal(st.reduce((s, r) => s + r.point, 0), 0);
  // Uden lige point på en aften fordeles 10 sæsonpoint pr. aften
  assert.ok(st.reduce((s, r) => s + r.saesonpoint, 0) >= 70);
});
