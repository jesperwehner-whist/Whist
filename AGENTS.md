<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Whist – projektregler

- Den aftalte ramme står i Claude-projektet "Kort regnskab", dokumentet `Kort-app ramme.md`. Byg ikke noget uden for rammen uden aftale.
- Alt i appen er på dansk.
- Pointreglerne står ét sted: `lib/point.mjs` (appen) og `beregn_point` i databasen. De to skal altid regne ens – `npm test` tjekker det. Ret aldrig den ene uden den anden.
- Alle runder skal give 0 i sum. Importerede point er facit og ændres ikke; kun registreringen (makker, melding, spiltype) må rettes, og kun efter Jespers godkendelse.
- Databaseændringer laves kun som filer i `supabase/migrations/`. GitHub Actions (`database.yml`) fører dem ind i Supabase ved push til `main` eller `redesign`; loggen ligger på branch `ci-logs` (`database-seneste.txt`).
- En migration, der er kørt ind, må aldrig rettes. Ændringer laves som en ny fil med et senere tidsstempel.
- Ingen hemmeligheder i koden eller i git. Kun den offentlige Supabase-adresse og publishable key må bruges i browseren.
- Den gamle app ligger i `gammel-app/` til den nye er taget i brug.
