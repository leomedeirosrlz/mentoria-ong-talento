"use client";

import type { TelaAgregada } from "@/lib/retrospectiva-agregada-telas";
import { detalheDasConversas } from "@/lib/retrospectiva-conclusoes";
import { CenaTempoDeConversa } from "./cena-encontros-horas";

type TelaHoras = Extract<TelaAgregada, { tipo: "horas" }>;

/** De que conversas é a soma. O mentor deu as sessões de especialista. */
export function sufixoDasHoras(tela: Pick<TelaHoras, "escopo" | "papel">) {
  if (tela.escopo === "mentoria") return "de conversa na mentoria";
  if (tela.escopo === "especialista")
    return tela.papel === "mentor" ? "como especialista" : "de conversa com especialistas";
  return "de conversa no programa";
}

export function CenaHorasAgregada({
  tela,
  parado,
}: {
  tela: TelaHoras;
  parado: boolean;
}) {
  return (
    <CenaTempoDeConversa
      minutos={tela.minutos}
      sufixo={sufixoDasHoras(tela)}
      rotulo={tela.tituloAcessivel}
      escopo={tela.escopo}
      detalhe={detalheDasConversas({
        conversas: tela.conversas,
        encontros: tela.encontros,
        sessao: tela.escopo === "especialista",
      })}
      parado={parado}
    />
  );
}
