export type StillingRaekke = { navn: string; saesonpoint: number; sejre: number; point: number; aftener: number; plads: number };
export function placeringer(point: Record<string, number>, meldinger?: Record<string, number>): Record<string, number>;
export function aftenensSæsonpoint(point: Record<string, number>, meldinger?: Record<string, number>): Record<string, number>;
export function sæsonstilling(aftener: { point: Record<string, number>; meldinger?: Record<string, number> }[], spillere: string[]): StillingRaekke[];
