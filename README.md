# Whist

Pointregnskab for kortaftenerne (Peter, Bjørn, Kirk og Wehner). Next.js på Vercel, data og login i Supabase – samme opsætning som madplan-appen.

- Ramme og fremdrift: Claude-projektet "Kort regnskab" → `Kort-app ramme.md`
- Pointregler: `lib/point.mjs` og `supabase/migrations/*_whist_point.sql`
- Test: `npm test` (regler, database, adgang og import af historikken)
- Databaseændringer: `supabase/migrations/` → køres automatisk af GitHub Actions
- Den gamle app: `gammel-app/`
- Adresse: https://whist-topaz.vercel.app (efter release); prøveversion af grenen `redesign` lægges ud af Vercel ved hvert push
