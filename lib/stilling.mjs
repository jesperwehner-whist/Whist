// Sæsonstilling som i Jespers Excel-ark:
// - Hver aften placeres spillerne efter aftenens point (Excels RANK: lige point = samme placering,
//   og de følgende placeringer springes over).
// - Placering 1-2-3-4 giver 4-3-2-1 sæsonpoint.
// - Sæsonen afgøres af sæsonpoint. Står to lige, vinder den med flest sejre (placering 1).
//   Står de stadig lige, går den med flest point (sum af alle aftenens point) foran.

const SÆSONPOINT = [4, 3, 2, 1];

/** Placering pr. spiller for én aften, som Excels RANK (højeste point = 1). */
export function placeringer(point) {
  const navne = Object.keys(point);
  return Object.fromEntries(navne.map((n) => [n, 1 + navne.filter((m) => point[m] > point[n]).length]));
}

/** Sæsonpoint pr. spiller for én aften. */
export function aftenensSæsonpoint(point) {
  const p = placeringer(point);
  return Object.fromEntries(Object.entries(p).map(([n, plads]) => [n, SÆSONPOINT[plads - 1] ?? 0]));
}

/**
 * Stilling for en række afsluttede aftener.
 * aftener: [{ point: { navn: tal } }]
 * Returnerer en sorteret liste: [{ navn, saesonpoint, sejre, point, aftener, plads }]
 */
export function sæsonstilling(aftener, spillere) {
  const s = Object.fromEntries(spillere.map((n) => [n, { navn: n, saesonpoint: 0, sejre: 0, point: 0, aftener: 0 }]));
  for (const a of aftener) {
    const point = Object.fromEntries(spillere.map((n) => [n, a.point?.[n] ?? 0]));
    const sp = aftenensSæsonpoint(point);
    const plads = placeringer(point);
    for (const n of spillere) {
      s[n].saesonpoint += sp[n];
      s[n].point += point[n];
      s[n].aftener += 1;
      if (plads[n] === 1) s[n].sejre += 1;
    }
  }
  const liste = Object.values(s).sort(
    (a, b) => b.saesonpoint - a.saesonpoint || b.sejre - a.sejre || b.point - a.point,
  );
  // Fælles plads, hvis alt er lige
  liste.forEach((r, i) => {
    const f = liste[i - 1];
    r.plads = f && f.saesonpoint === r.saesonpoint && f.sejre === r.sejre && f.point === r.point ? f.plads : i + 1;
  });
  return liste;
}
