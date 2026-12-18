import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMe } from "@/lib/queries";
import { papeisDe } from "@/lib/ajuda/filtrar";
import { tentarSequenciaEdicaoAgregadaMentor } from "@/lib/retrospectiva-edicao-agregada";

export const metadata: Metadata = { title: "Minha retrospectiva" };

/** Superfície privada do mentor para a retrospectiva agregada por
 *  pessoa (todas as duplas dele como capítulos): mesmo renderer e mesma
 *  semântica da jovem — sem primeira publicação revisada, nada visível
 *  (volta para a home, sem landing nova); depois do destravamento, a
 *  composição é recalculada ao vivo a cada visita. A privacidade S1/FE-1
 *  mora na montagem (cartão sem nome de jovem, checklist do dry-run). */
export default async function MinhaRetrospectivaMentorPage() {
  const me = await getMe();
  if (!me) redirect("/login");
  const papeis = papeisDe(me);
  if (!papeis.includes("mentor_dpp") && !papeis.includes("mentor_especialista")) {
    redirect("/");
  }
  const cenas = await tentarSequenciaEdicaoAgregadaMentor();
  if (!cenas) redirect("/");
  const { EdicaoAgregadaPrivada } = await import(
    "@/components/retrospectiva/edicao-agregada"
  );
  return <EdicaoAgregadaPrivada cenas={cenas} sairPara="/" seed={me.id} />;
}
