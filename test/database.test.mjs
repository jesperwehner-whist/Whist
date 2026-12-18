// Tester databasen: migrationerne køres i en lokal Postgres (PGlite) med en lille
// efterligning af Supabase (auth.users, auth.uid(), rollerne anon og authenticated).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beregnPoint, SPILLERE } from "../lib/point.mjs";

const MAPPE = new URL("../supabase/migrations/", import.meta.url);
const HISTORIK = JSON.parse(readFileSync(new URL("./historik.json", import.meta.url), "utf8"));

const SUPABASE = `
  create schema auth;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public to anon, authenticated;
`;
const RETTIGHEDER = `
  grant all on all tables in schema public to anon, authenticated;
  grant usage, select on all sequences in schema public to anon, authenticated;
`;

async function nyDatabase({ sessions } = {}) {
  const db = new PGlite();
  await db.exec(SUPABASE);
  if (sessions) {
    await db.exec(`create table public.sessions (id int primary key, data jsonb, updated_at timestamptz);`);
    await db.query(`insert into public.sessions (id, data) values (1, $1)`, [JSON.stringify(sessions)]);
  }
  const filer = readdirSync(MAPPE).filter((f) => f.endsWith(".sql")).sort();
  for (const f of filer) await db.exec(readFileSync(new URL(f, MAPPE), "utf8"));
  await db.exec(RETTIGHEDER);
  return db;
}

// Kør forespørgsler som en indlogget bruger (eller anonym, hvis uid er null)
async function som(db, uid, fn) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    await tx.query(`select set_config('test.uid', $1, true)`, [uid ?? ""]);
    return fn(tx);
  });
}
async function bruger(db, id, email) {
  await db.query(`insert into auth.users (id, email) values ($1, $2)`, [id, email]);
  return id;
}
async function fejler(løfte, tekst) {
  await assert.rejects(løfte, (e) => (tekst ? e.message.includes(tekst) : true));
}

// ---------------------------------------------------------------
// Databasens point = appens point
// ---------------------------------------------------------------

test("databasen regner præcis som appen: almindelig, gode og halve", async () => {
  const db = await nyDatabase();
  const { rows } = await db.query(`
    select sp.t, m.melder, mk.makker, meldt, stik, tr.trumf,
           public.beregn_point(sp.t, m.melder, mk.makker, meldt, stik, tr.trumf, null, null) as point
    from (values ('almindelig'), ('gode'), ('halve')) sp(t)
    cross join unnest(array['Peter','Bjørn','Kirk','Wehner']) m(melder)
    cross join unnest(array['selv','Peter','Bjørn','Kirk','Wehner']) mk(makker)
    cross join generate_series(8, 13) meldt
    cross join generate_series(0, 13) stik
    cross join (values ('klør'), ('spar')) tr(trumf)
    where mk.makker <> m.melder`);
  assert.equal(rows.length, 8064);
  for (const r of rows) {
    const js = beregnPoint({ spiltype: r.t, melder: r.melder, makker: r.makker, meldt: r.meldt, stik: r.stik, trumf: r.trumf });
    assert.deepEqual(r.point, js, JSON.stringify(r));
  }
});

test("databasen regner præcis som appen: sol, ren sol og bordlægger", async () => {
  const db = await nyDatabase();
  const tilfælde = [];
  for (const spiltype of ["sol", "rensol", "bord"])
    for (let maske = 1; maske < 15; maske++) {
      const meldere = SPILLERE.filter((_, i) => maske & (1 << i));
      for (let k = 0; k < 3 ** meldere.length; k++) {
        const stikTaget = {};
        meldere.forEach((m, i) => (stikTaget[m] = Math.floor(k / 3 ** i) % 3));
        tilfælde.push({ spiltype, meldere, stikTaget });
      }
    }
  const { rows } = await db.query(
    `select x, public.beregn_point(x->>'spiltype', null, null, null, null, null,
        array(select jsonb_array_elements_text(x->'meldere')), x->'stikTaget') as point
     from jsonb_array_elements($1::jsonb) x`,
    [JSON.stringify(tilfælde)],
  );
  assert.equal(rows.length, tilfælde.length);
  for (const r of rows) assert.deepEqual(r.point, beregnPoint(r.x), JSON.stringify(r.x));
});

test("databasen afviser de samme ugyldige runder som appen", async () => {
  const db = await nyDatabase();
  const ugyldige = [
    ["almindelig", "Peter", "Peter", 9, 9],
    ["almindelig", "Peter", "Bjørn", 7, 9],
    ["almindelig", "Peter", "Bjørn", 9, 14],
    ["almindelig", "Peter", "Bjørn", 9, null],
    ["almindelig", null, "Bjørn", 9, 9],
    ["almindelig", "Peter", null, 9, 9],
    ["noget", "Peter", "Bjørn", 9, 9],
  ];
  for (const [t, m, mk, meldt, stik] of ugyldige) {
    await fejler(db.query(`select public.beregn_point($1, $2, $3, $4, $5, null, null, null)`, [t, m, mk, meldt, stik]));
    assert.ok(beregnPoint({ spiltype: t, melder: m, makker: mk, meldt, stik }).fejl);
  }
  for (const [meldere, stik] of [[[], {}], [["Peter"], {}], [["Peter", "Peter"], { Peter: 0 }], [SPILLERE, { Peter: 0, Bjørn: 0, Kirk: 0, Wehner: 0 }]]) {
    await fejler(db.query(`select public.beregn_point('sol', null, null, null, null, null, $1, $2)`, [meldere, JSON.stringify(stik)]));
    assert.ok(beregnPoint({ spiltype: "sol", meldere, stikTaget: stik }).fejl);
  }
});

// ---------------------------------------------------------------
// Import af historikken
// ---------------------------------------------------------------

test("hele historikken importeres uændret fra den gamle app", async () => {
  const db = await nyDatabase({ sessions: HISTORIK });
  const tal = (await db.query(`select (select count(*)::int from aftener) a, (select count(*)::int from runder) r`)).rows[0];
  assert.deepEqual(tal, { a: 80, r: 1841 });

  // Hver aftens point pr. spiller skal være de samme som i den gamle app
  const { rows } = await db.query(
    `select a.saeson, a.nr, ap.navn, ap.point from aften_point ap join aftener a on a.id = ap.aften_id`,
  );
  const forventet = new Map();
  for (const s of HISTORIK)
    for (const r of s.rounds)
      for (const n of SPILLERE) {
        const k = `${s.season}-${s.eveningNum}-${n}`;
        forventet.set(k, (forventet.get(k) ?? 0) + (parseInt(r.points[n]) || 0));
      }
  assert.equal(rows.length, forventet.size);
  for (const r of rows) assert.equal(r.point, forventet.get(`${r.saeson}-${r.nr}-${r.navn}`), `${r.saeson}-${r.nr}-${r.navn}`);

  const dato = (await db.query(`select dato::text, dato_tekst from aftener where saeson = 11 and nr = 7`)).rows[0];
  assert.deepEqual(dato, { dato: "2026-04-08", dato_tekst: "8. april 2026" });

  // Sæsonstillingen tæller alle aftener med
  const stilling = (await db.query(`select sum(aftener)::int n, sum(point)::int s from saeson_stilling`)).rows[0];
  assert.deepEqual(stilling, { n: 80 * 4, s: 0 });

  await fejler(db.query(`select public.importer_historik($1)`, [JSON.stringify(HISTORIK)]), "allerede importeret");
});

test("runder, som den gamle app regnede ud uden at gemme point, regnes ud med de godkendte regler", async () => {
  const sessions = [
    {
      id: 1, season: 12, eveningNum: 1, date: "3. december 2026", finished: true,
      rounds: [
        { gameType: "almindelig", declarer: "Kirk", partner: "selv", bid: "9", taken: "9", trump: "♠", autoPoints: true,
          points: { Peter: "", Bjørn: "", Kirk: "", Wehner: "" } },
        { gameType: "sol", declarer: "Kirk", coDeclarers: ["Wehner"], solTaken: { Kirk: "0", Wehner: "3" }, autoPoints: true,
          points: { Peter: "", Bjørn: "", Kirk: "", Wehner: "" } },
        { gameType: "halve", declarer: "Peter", partner: "Bjørn", bid: "9", taken: "8", trump: "♣", autoPoints: true,
          points: { Peter: "", Bjørn: "", Kirk: "", Wehner: "" } },
        { gameType: "gode", declarer: "Peter", partner: "Kirk", bid: "9", autoPoints: false,
          points: { Peter: "100", Bjørn: "-100", Kirk: "100", Wehner: "-100" } },
      ],
    },
  ];
  const db = await nyDatabase({ sessions });
  const { rows } = await db.query(`select nr, point, rettelse is not null as regnet from runder order by nr`);
  assert.deepEqual(rows[0].point, { Peter: -60, Bjørn: -60, Kirk: 180, Wehner: -60 });
  assert.deepEqual(rows[1].point, { Peter: 0, Bjørn: 0, Kirk: 180, Wehner: -180 });
  assert.deepEqual(rows[2].point, { Peter: -160, Bjørn: -160, Kirk: 160, Wehner: 160 });
  assert.deepEqual(rows[3].point, { Peter: 100, Bjørn: -100, Kirk: 100, Wehner: -100 });
  assert.deepEqual(rows.map((r) => r.regnet), [true, true, true, false]);
});

test("uden gammel tabel importeres intet ved opstart", async () => {
  const db = await nyDatabase();
  assert.equal((await db.query(`select count(*)::int n from aftener`)).rows[0].n, 0);
});

// ---------------------------------------------------------------
// Login og adgang
// ---------------------------------------------------------------

test("login og adgang: spillere, administrator og fremmede", async () => {
  const db = await nyDatabase({ sessions: HISTORIK.slice(0, 2) });
  const jesper = await bruger(db, "00000000-0000-0000-0000-000000000001", "jesper@eksempel.dk");
  const peter = await bruger(db, "00000000-0000-0000-0000-000000000002", "peter@eksempel.dk");
  const fremmed = await bruger(db, "00000000-0000-0000-0000-000000000003", "fremmed@eksempel.dk");

  // Anonyme ser intet
  assert.equal((await som(db, null, (tx) => tx.query(`select * from aftener`))).rows.length, 0);
  await fejler(som(db, null, (tx) => tx.query(`select public.min_spiller()`)));

  // Første login bliver Wehner og administrator
  const mig = (await som(db, jesper, (tx) => tx.query(`select public.min_spiller() m`))).rows[0].m;
  assert.deepEqual(mig, { navn: "Wehner", email: "jesper@eksempel.dk", er_admin: true });

  // Næste login uden invitation bliver ikke spiller og ser intet
  assert.equal((await som(db, fremmed, (tx) => tx.query(`select public.min_spiller() m`))).rows[0].m, null);
  assert.equal((await som(db, fremmed, (tx) => tx.query(`select * from runder`))).rows.length, 0);
  await fejler(som(db, fremmed, (tx) => tx.query(`insert into aftener (saeson, nr) values (12, 1)`)));

  // Administrator skriver Peters e-mail, og Peter bliver knyttet ved login
  await som(db, jesper, (tx) => tx.query(`update spillere set email = 'peter@eksempel.dk' where navn = 'Peter'`));
  const p = (await som(db, peter, (tx) => tx.query(`select public.min_spiller() m`))).rows[0].m;
  assert.deepEqual(p, { navn: "Peter", email: "peter@eksempel.dk", er_admin: false });

  // Peter kan ikke rette spillere
  const r = await som(db, peter, (tx) => tx.query(`update spillere set er_admin = true where navn = 'Peter' returning navn`));
  assert.equal(r.rows.length, 0);

  // Peter starter en aften og tilføjer runder. Databasen regner pointene ud, uanset hvad appen sender.
  const aften = (await som(db, peter, (tx) => tx.query(`insert into aftener (saeson, nr, dato) values (12, 1, '2026-12-18') returning id`))).rows[0].id;
  const nyRunde = (tx, felter) =>
    tx.query(
      `insert into runder (aften_id, nr, spiltype, melder, makker, meldt, stik, trumf, meldere, stik_taget, point)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning point`,
      [aften, felter.nr, felter.spiltype, felter.melder ?? null, felter.makker ?? null, felter.meldt ?? null,
       felter.stik ?? null, felter.trumf ?? null, felter.meldere ?? null,
       felter.stikTaget ? JSON.stringify(felter.stikTaget) : null,
       JSON.stringify({ Peter: 999, Bjørn: 0, Kirk: 0, Wehner: -999 })],
    );
  const p1 = (await som(db, peter, (tx) => nyRunde(tx, { nr: 1, spiltype: "almindelig", melder: "Peter", makker: "selv", meldt: 8, stik: 9 }))).rows[0].point;
  assert.deepEqual(p1, { Peter: 150, Bjørn: -50, Kirk: -50, Wehner: -50 });
  const p2 = (await som(db, peter, (tx) => nyRunde(tx, { nr: 2, spiltype: "sol", meldere: ["Kirk", "Wehner"], stikTaget: { Kirk: 0, Wehner: 1 } }))).rows[0].point;
  assert.deepEqual(p2, { Peter: -120, Bjørn: -120, Kirk: 120, Wehner: 120 });

  // Ugyldig runde afvises
  await fejler(som(db, peter, (tx) => nyRunde(tx, { nr: 3, spiltype: "almindelig", melder: "Peter", makker: "Peter", meldt: 8, stik: 9 })), "makker");

  // Peter må ikke skrive point i hånden eller lave importerede runder
  await fejler(som(db, peter, (tx) => tx.query(
    `insert into runder (aften_id, nr, spiltype, point, manuelt) values ($1, 3, 'almindelig', '{"Peter":10,"Bjørn":-10,"Kirk":0,"Wehner":0}', true)`, [aften])), "administrator");
  await fejler(som(db, peter, (tx) => tx.query(
    `insert into runder (aften_id, nr, spiltype, point, importeret) values ($1, 3, 'almindelig', '{"Peter":10,"Bjørn":-10,"Kirk":0,"Wehner":0}', true)`, [aften])), "administrator");

  // Stillingen tæller kun afsluttede aftener
  const før = (await som(db, peter, (tx) => tx.query(`select count(*)::int n from saeson_stilling where saeson = 12`))).rows[0].n;
  assert.equal(før, 0);

  // Peter afslutter aftenen. Derefter kan han hverken rette, slette eller genåbne.
  await som(db, peter, (tx) => tx.query(`update aftener set afsluttet = true where id = $1`, [aften]));
  const efter = (await som(db, peter, (tx) => tx.query(`select navn, point from saeson_stilling where saeson = 12 order by navn`))).rows;
  assert.deepEqual(efter, [
    { navn: "Bjørn", point: -170 }, { navn: "Kirk", point: 70 }, { navn: "Peter", point: 30 }, { navn: "Wehner", point: 70 },
  ]);
  const ret = await som(db, peter, (tx) => tx.query(`update runder set stik = 13 where aften_id = $1 returning id`, [aften]));
  assert.equal(ret.rows.length, 0);
  const slet = await som(db, peter, (tx) => tx.query(`delete from runder where aften_id = $1 returning id`, [aften]));
  assert.equal(slet.rows.length, 0);
  const gen = await som(db, peter, (tx) => tx.query(`update aftener set afsluttet = false where id = $1 returning id`, [aften]));
  assert.equal(gen.rows.length, 0);
  await fejler(som(db, peter, (tx) => nyRunde(tx, { nr: 3, spiltype: "almindelig", melder: "Kirk", makker: "Bjørn", meldt: 9, stik: 9 })));
  const sletAften = await som(db, peter, (tx) => tx.query(`delete from aftener where id = $1 returning id`, [aften]));
  assert.equal(sletAften.rows.length, 0);

  // Administrator kan rette en afsluttet runde (pointene regnes ud igen)
  const rettet = (await som(db, jesper, (tx) => tx.query(`update runder set stik = 8 where aften_id = $1 and nr = 1 returning point`, [aften]))).rows[0].point;
  assert.deepEqual(rettet, { Peter: 120, Bjørn: -40, Kirk: -40, Wehner: -40 });

  // Administrator retter makker på en importeret runde: pointene bevares
  const imp = (await som(db, jesper, (tx) => tx.query(
    `update runder set makker = 'Kirk', rettelse = 'Makker rettet' where id = (select id from runder where importeret and makker is not null and makker <> 'selv' limit 1)
     returning point, (select point from runder r2 where r2.id = runder.id) as før`))).rows[0];
  assert.deepEqual(imp.point, imp.før);

  // Administrator kan skrive point i hånden, men de skal give 0
  await fejler(som(db, jesper, (tx) => tx.query(
    `insert into runder (aften_id, nr, spiltype, point, manuelt) values ($1, 9, 'almindelig', '{"Peter":10,"Bjørn":0,"Kirk":0,"Wehner":0}', true)`, [aften])), "point_gyldige");
  await som(db, jesper, (tx) => tx.query(
    `insert into runder (aften_id, nr, spiltype, point, manuelt) values ($1, 9, 'almindelig', '{"Peter":10,"Bjørn":-10,"Kirk":0,"Wehner":0}', true)`, [aften]));

  // Administrator kan genåbne og slette
  const genåbnet = await som(db, jesper, (tx) => tx.query(`update aftener set afsluttet = false where id = $1 returning id`, [aften]));
  assert.equal(genåbnet.rows.length, 1);
  await som(db, jesper, (tx) => tx.query(`delete from aftener where id = $1`, [aften]));
  assert.equal((await db.query(`select count(*)::int n from runder where aften_id = $1`, [aften])).rows[0].n, 0);
});

test("administrator kan erstatte den importerede historik med en nyere backup", async () => {
  const db = await nyDatabase({ sessions: HISTORIK.slice(0, 3) });
  const jesper = await bruger(db, "00000000-0000-0000-0000-000000000001", "jesper@eksempel.dk");
  const peter = await bruger(db, "00000000-0000-0000-0000-000000000002", "peter@eksempel.dk");
  await som(db, jesper, (tx) => tx.query(`select public.min_spiller()`));
  await som(db, jesper, (tx) => tx.query(`update spillere set email = 'peter@eksempel.dk' where navn = 'Peter'`));
  await som(db, peter, (tx) => tx.query(`select public.min_spiller()`));
  // En aften spillet i den nye app
  await som(db, peter, (tx) => tx.query(`insert into aftener (saeson, nr) values (12, 1)`));

  const antal = async () => (await db.query(`select count(*) filter (where importeret)::int i, count(*) filter (where not importeret)::int n from aftener`)).rows[0];
  assert.deepEqual(await antal(), { i: 3, n: 1 });

  // Uden "erstat" afvises en ny import
  await fejler(som(db, jesper, (tx) => tx.query(`select public.importer_historik($1)`, [JSON.stringify(HISTORIK)])), "allerede importeret");
  // Peter må ikke importere
  await fejler(som(db, peter, (tx) => tx.query(`select public.importer_historik($1, true)`, [JSON.stringify(HISTORIK)])), "administrator");

  const svar = (await som(db, jesper, (tx) => tx.query(`select public.importer_historik($1, true) s`, [JSON.stringify(HISTORIK)]))).rows[0].s;
  assert.equal(svar.aftener, 80);
  assert.deepEqual(await antal(), { i: 80, n: 1 });
});
