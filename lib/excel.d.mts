export type ImportAften = {
  season: number;
  eveningNum: number;
  date: string;
  arena: string | null;
  finished: boolean;
  imported: boolean;
  rounds: unknown[];
};
export function læsMelding(melding: string): { spiltype: string; meldt?: number; trumf?: string } | null;
export function læsExcel(buffer: ArrayBuffer | Buffer): Promise<{ aftener: ImportAften[]; advarsler: string[] }>;
export function læsDato(v: unknown): string;
