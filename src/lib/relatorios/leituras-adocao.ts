// Leitura da aba Adoção (REALIZA-455): tendência de pessoas ativas contra
// a janela anterior, superfícies e papéis sem uso e a taxa de resposta dos
// instrumentos. Medida "gestos" troca o denominador — a leitura acompanha
// a régua ativa da seção.

import type { LinhaCoorte, ResumoAdocao, CelulaMatriz, Janela } from "@/lib/adocao";
import {
  SUPERFICIES,
  PAPEIS_ADOCAO,
  SEM_ANTERIOR,
  deltaPct,
  projetaResumo,
  retencaoSemana1,
} from "@/lib/adocao";
import { FUNIL_JANELA_DIAS, taxaResposta, type FunilInstrumento } from "./adocao";
import { ordenaAchados, nadaADeclarar, type Achado } from "./leituras";

const plural = (n: number, um: string, muitos: string) =>
  n === 1 ? um : muitos;

export function leituraAdocao({
  resumo,
  celulas,
  coorte,
  funil,
  janela,
  papel,
  medida,
}: {
  resumo: ResumoAdocao;
  celulas: CelulaMatriz[];
  coorte: LinhaCoorte[];
  funil: FunilInstrumento[];
  janela: Janela;
  papel: string | null;
  medida: "pessoas" | "gestos";
}): Achado[] {
  const celulasRecorte = papel
    ? celulas.filter((c) => c.papel === papel)
    : celulas;
  const usadas = new Set(
    celulasRecorte
      .filter((c) => c.pessoas > 0 || c.gestos > 0)
      .map((c) => c.superficie)
  );
  if (resumo.gestos === 0 && usadas.size === 0) {
    return nadaADeclarar(`sem uso registrado nos últimos ${janela} dias`);
  }

  const out: Achado[] = [];
  const porGestos = medida === "gestos";
  const seguro = projetaResumo(resumo);
  const poucas = !porGestos && seguro.poucas_pessoas;
  const atual = porGestos ? resumo.gestos : resumo.ativas;
  const antes = porGestos ? resumo.gestos_prev : seguro.ativas_prev;
  const sujeito = porGestos ? "ações" : plural(atual, "pessoa ativa", "pessoas ativas");
  const quantos = poucas ? "poucas pessoas ativas" : `${atual} ${sujeito}`;
  const delta = poucas ? null : deltaPct(atual, antes);

  if ((porGestos ? resumo.gestos_prev : resumo.ativas_prev) == null) {
    out.push({
      tom: "info",
      titulo: SEM_ANTERIOR,
      metrica: `${quantos} nos últimos ${janela} dias`,
      porque:
        "a coleta não cobre os dias anteriores, então não dá para dizer se o uso subiu ou caiu",
      intervencao: "não compare nem calcule crescimento por enquanto",
    });
  }

  if (delta != null && delta <= -0.2) {
    out.push({
      tom: "atencao",
      titulo: `Uso caiu ${Math.round(-delta * 100)}% no período`,
      metrica: `${atual} ${sujeito}, eram ${antes} nos ${janela} dias anteriores`,
      porque:
        "queda de um quinto ou mais merece explicação: feriado, defeito no app ou desinteresse",
      intervencao:
        "compare com o calendário e pergunte à equipe se algo mudou no período",
    });
  } else if (delta != null && delta >= 0.2) {
    out.push({
      tom: "ok",
      titulo: `Uso subiu ${Math.round(delta * 100)}% no período`,
      metrica: `${atual} ${sujeito}, eram ${antes} nos ${janela} dias anteriores`,
      porque: "mais uso que no período anterior de mesmo tamanho",
      intervencao: "anote o que funcionou para repetir",
    });
  }

  const paradas = SUPERFICIES.filter((s) => !usadas.has(s.id));
  if (paradas.length > 0) {
    out.push({
      tom: "info",
      titulo: `${paradas.length} ${plural(paradas.length, "tela parada", "telas paradas")}`,
      metrica: `${paradas.length} de ${SUPERFICIES.length} áreas sem uso no período`,
      porque: `sem uso em ${janela} dias: ${paradas.map((s) => s.rotulo).join(", ")}`,
      intervencao:
        "para cada tela, veja se falta divulgar, se resolvem por fora do app ou se algo está quebrado",
    });
  }

  const semUso = PAPEIS_ADOCAO.filter(
    (p) =>
      p.id !== "desconhecido" &&
      !celulas.some(
        (c) => c.papel === p.id && (c.pessoas > 0 || c.gestos > 0)
      )
  );
  if (semUso.length > 0 && !papel) {
    out.push({
      tom: "info",
      titulo: `${plural(semUso.length, "Papel sem uso", "Papéis sem uso")}: ${semUso.map((p) => p.rotulo).join(", ")}`,
      metrica: `${semUso.length} de ${PAPEIS_ADOCAO.length - 1} papéis sem uso no período`,
      porque: "quando um grupo inteiro não usa, costuma ser falta de acesso",
      intervencao:
        "confira se o grupo consegue entrar e se alguém apresentou o app",
    });
  }

  const resposta = taxaResposta(funil);
  if (resposta.base >= 5 && resposta.pct! < 50) {
    const tardios = funil
      .filter((f) => !f.campanha)
      .reduce((soma, f) => soma + f.tardios, 0);
    out.push({
      tom: "atencao",
      titulo: `Taxa de resposta no prazo em ${resposta.pct}%`,
      metrica: `${resposta.no_prazo} de ${resposta.base} links com prazo encerrado tiveram resposta em até ${FUNIL_JANELA_DIAS} dias${tardios > 0 ? `; ${tardios} ${plural(tardios, "resposta chegou", "respostas chegaram")} depois` : ""}`,
      porque:
        "menos da metade responde no prazo; link criado não quer dizer link enviado",
      intervencao:
        "confira se o link chegou a quem responde e envie explicando para que serve",
    });
  }

  const semana1 = retencaoSemana1(coorte);
  if (semana1 && semana1.grupos >= 2 && semana1.media < 0.5) {
    out.push({
      tom: "atencao",
      titulo: `Só ${Math.round(semana1.media * 100)}% volta na semana seguinte`,
      metrica: `média da segunda semana em ${semana1.grupos} grupos de entrada`,
      porque: "quem não volta na semana seguinte dificilmente cria o hábito",
      intervencao: "acompanhe de perto a primeira semana de quem chega",
    });
  }

  return ordenaAchados(
    out.length ? out : nadaADeclarar(`${quantos} no período`)
  );
}
