import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Spiller = {
  navn: string;
  email: string | null;
  er_admin: boolean;
};

/**
 * Kræver login. Returnerer brugeren og den spiller, brugeren er knyttet til – eller sender til login.
 * Første login nogensinde bliver Wehner (administrator). Andre knyttes via den e-mail, administrator har skrevet ind.
 */
export async function kraevSpiller() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  const user = { id: claims.sub, email: (claims.email as string | undefined) ?? "" };

  const { data: mig, error } = await supabase.rpc("min_spiller");
  if (error) throw new Error(error.message);
  return { supabase, user, mig: (mig as Spiller | null) ?? null } as const;
}
