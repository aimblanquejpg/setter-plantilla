import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { Dashboard } from "@/components/dashboard/dashboard";
import type { Cuenta } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: miembros }, { data: cuentas }] = await Promise.all([
    supabase.from("miembros").select("rol").eq("user_id", user.id),
    // Nunca se selecciona api_key: no debe llegar al navegador.
    supabase.from("cuentas").select("id, nombre, instagram").order("nombre"),
  ]);

  const isAdmin = (miembros ?? []).some((m) => m.rol === "admin");

  return <Dashboard email={user.email ?? ""} cuentas={(cuentas ?? []) as Cuenta[]} isAdmin={isAdmin} />;
}
