import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AlterarSenhaClient } from "./alterar-senha-client";

export const metadata: Metadata = { title: "Alterar senha" };

/** Fica fora do layout (app) de propósito: quem está com senha provisória
    é mandado para cá pelo layout e não pode cair num redirecionamento em
    loop. Serve também para a troca voluntária, pelo menu do usuário. */
export default async function AlterarSenhaPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfis")
    .select("status")
    .eq("id", user.id)
    .single<{ status: string }>();

  if (!perfil || perfil.status !== "aprovado") redirect("/pendente");

  const obrigatoria = user.app_metadata?.cftv_trocar_senha === true;

  return <AlterarSenhaClient obrigatoria={obrigatoria} email={user.email ?? ""} />;
}
