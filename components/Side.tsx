import Link from "next/link";

export function Side({
  titel,
  tilbage,
  children,
}: {
  titel: string;
  tilbage?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 pb-16 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="mb-6 flex items-center gap-3">
        {tilbage && (
          <Link href={tilbage} className="-ml-2 rounded-full px-2 py-1 text-2xl text-stone-500" aria-label="Tilbage">
            ‹
          </Link>
        )}
        <h1 className="text-2xl font-semibold">{titel}</h1>
      </header>
      {children}
    </main>
  );
}

export function Kort({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-white p-5 shadow-sm ${className}`}>{children}</section>;
}

export const knap =
  "inline-flex w-full items-center justify-center rounded-xl bg-emerald-800 px-4 py-3 text-base font-medium text-white active:bg-emerald-900 disabled:opacity-50";
export const knapLys =
  "inline-flex w-full items-center justify-center rounded-xl bg-stone-100 px-4 py-3 text-base font-medium text-stone-700 active:bg-stone-200";
export const felt =
  "w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base outline-none focus:border-emerald-700";
