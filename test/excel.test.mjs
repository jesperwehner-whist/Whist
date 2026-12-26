// Tester indlæsning af Excel-arket (fanen "Historik") og import i databasen.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import ExcelJS from "exceljs";
import { PGlite } from "@electric-sql/pglite";
import { læsDato, læsExcel, læsMelding } from "../lib/excel.mjs";

const HOVED = ["Spil", "Arena", "Dato", "Sæson", "Aften", "Melding", "Melder", "Makker", "Gået Hjem", "Bjørn", "Kirk", "Peter", "Wehner", "Akk_Bjørn", "Akk_Kirk", "Akk_Peter", "Akk_Wehner"];

async function lavArk(rækker) {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Forside").getCell("B2").value = "KORTAFTEN";
  const ws = wb.addWorksheet("Historik");
  ws.addRow(HOVED);
  rækker.forEach((r, i) => {
    const række = ws.addRow(r);
    // Akkumulerede kolonner er formler i det rigtige ark
    række.getCell(14).value = { formula: `J${i + 2}`, result: r[9] };
  });
  return wb.xlsx.writeBuffer();
}

test("meldinger fra arket forstås", () => {
  assert.deepEqual(læsMelding("9 Alm"), { spiltype: "almindelig", meldt: 9 });
  assert.deepEqual(læsMelding("10 Gode"), { spiltype: "gode", meldt: 10, trumf: "klør" });
  assert.deepEqual(læsMelding("8 Halve"), { spiltype: "halve", meldt: 8 });
  assert.deepEqual(læsMelding("9 halve"), { spiltype: "halve", meldt: 9 });
  assert.deepEqual(læsMelding("9 Halve Gode"), { spiltype: "halve", meldt: 9, trumf: "klør" });
  assert.deepEqual(læsMelding("Sol"), { spiltype: "sol" });
  assert.deepEqual(læsMelding("Ren sol"), { spiltype: "rensol" });
  assert.deepEqual(læsMelding("Ren Sol"), { spiltype: "rensol" });
  assert.deepEqual(læsMelding("Oplægger"), { spiltype: "bord" });
  assert.deepEqual(læsMelding("Bord"), { spiltype: "bord" });
  assert.equal(læsMelding("noget andet"), null);
});

test("arket læses og importeres med vært, dato og point uændret", async () => {
  const dato = new Date(Date.UTC(2026, 3, 8));
  const buffer = await lavArk([
    [1, "Peter", dato, 11, 7, "9 Halve Gode", "Kirk", "Bjørn", "Ja", 120, 120, -120, -120],
    [2, "Peter", dato, 11, 7, "8 Alm", "Wehner", null, "Nej", 50, 50, 50, -150],
    [3, "Peter", dato, 11, 7, "Sol", "Kirk", "Wehner", "Både og", 0, 180, 0, -180],
    [4, "Peter", dato, 11, 7, "Ren Sol", "Bjørn", null, "Ja", 240, -80, -80, -80],
    [5, null, null, 1, 1, "9 Alm", "Kirk", "Kirk", "Ja", -70, 210, -70, -70],
  ]);
  const { aftener, advarsler } = await læsExcel(buffer);
  assert.deepEqual(advarsler, []);
  assert.equal(aftener.length, 2);
  assert.equal(aftener[0].date, "2026-04-08");
  assert.equal(aftener[0].arena, "Peter");
  assert.equal(aftener[0].rounds.length, 4);
  assert.equal(aftener[1].rounds[0].partner, "selv"); // makker = melder betyder selvmakker

  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
    create role anon nologin; create role authenticated nologin;`);
  const mappe = new URL("../supabase/migrations/", import.meta.url);
  for (const f of readdirSync(mappe).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(new URL(f, mappe), "utf8"));
  }
  const svar = (await db.query(`select public.importer_historik($1) s`, [JSON.stringify(aftener)])).rows[0].s;
  assert.deepEqual(svar, { aftener: 2, runder: 5, regnet_ud: 0, sprunget_over: 0, ikke_nul: 0 });

  const aften = (await db.query(`select saeson, nr, dato::text, vaert from aftener where saeson = 11`)).rows[0];
  assert.deepEqual(aften, { saeson: 11, nr: 7, dato: "2026-04-08", vaert: "Peter" });
  const runder = (await db.query(
    `select r.spiltype, r.melder, r.makker, r.meldere, r.trumf, r.meldt, r.point
     from runder r join aftener a on a.id = r.aften_id order by a.saeson desc, r.nr`,
  )).rows;
  assert.deepEqual(runder[0], { spiltype: "halve", melder: "Kirk", makker: "Bjørn", meldere: null, trumf: "klør", meldt: 9, point: { Peter: -120, Bjørn: 120, Kirk: 120, Wehner: -120 } });
  assert.deepEqual(runder[1].makker, "selv");
  assert.deepEqual(runder[2].meldere, ["Kirk", "Wehner"]);
  assert.deepEqual(runder[2].point, { Peter: 0, Bjørn: 0, Kirk: 180, Wehner: -180 });
  assert.equal(runder[4].makker, "selv");

  // Meldinger pr. spiller på aftenen (bruges ved lige point)
  const m = (await db.query(
    `select ap.navn, ap.meldinger from aften_point ap join aftener a on a.id = ap.aften_id where a.saeson = 11 order by ap.navn`,
  )).rows;
  assert.deepEqual(m, [
    { navn: "Bjørn", meldinger: 1 }, { navn: "Kirk", meldinger: 2 }, { navn: "Peter", meldinger: 0 }, { navn: "Wehner", meldinger: 2 },
  ]);
});

test("datoer i arket forstås, også når de er skrevet som tekst", () => {
  assert.equal(læsDato(new Date(Date.UTC(2026, 3, 8))), "2026-04-08");
  assert.equal(læsDato("08.04.2026"), "2026-04-08");
  assert.equal(læsDato("8.4.2026"), "2026-04-08");
  assert.equal(læsDato("8/4-2026"), "2026-04-08");
  assert.equal(læsDato("2026-04-08"), "2026-04-08");
  assert.equal(læsDato("8. april 2026"), "2026-04-08");
  assert.equal(læsDato("8. apr. 2026"), "2026-04-08");
  assert.equal(læsDato("31.02.2026"), "");
  assert.equal(læsDato(null), "");
  assert.equal(læsDato("Sæson 9, aften 2"), "");
});

test("et ark uden fanen Historik afvises med en forklaring", async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Ark1");
  await assert.rejects(læsExcel(await wb.xlsx.writeBuffer()), /Historik/);
});

test("fanen findes ud fra kolonnerne, også når den ikke hedder Historik", async () => {
  const wb = new ExcelJS.Workbook();
  wb.addWorksheet("Seneste aften").addRow(["Peter 11,7"]);
  const ws = wb.addWorksheet("Samlet statistik");
  ws.addRow([null, ...HOVED.slice(1)]);
  ws.addRow([1, "Peter", new Date(Date.UTC(2026, 3, 8)), 11, 7, "9 Alm", "Kirk", "Bjørn", "Ja", 60, 60, -60, -60]);
  const { aftener, fane } = await læsExcel(await wb.xlsx.writeBuffer());
  assert.equal(fane, "Samlet statistik");
  assert.equal(aftener.length, 1);
  assert.deepEqual(aftener[0].rounds[0].points, { Peter: "-60", Bjørn: "60", Kirk: "60", Wehner: "-60" });
});
