import type {
  BaseAdultaCampanha,
  EstadoKitCompletoAdultoInput,
  FatosJovemCampanha,
} from "./types";
import { textoFaltamRequisitos } from "./textos";

export type RequisitoKitCampanha = {
  chave: string;
  titulo: string;
  cumprido: boolean;
};

export type EstadoKitCampanha = {
  nivel: "padrao" | "completo" | "jovem";
  requisitos: RequisitoKitCampanha[];
  cumpridos: number;
  total: number;
  completo: boolean;
  via: "regra" | "excecao" | null;
  proximoPasso: string | null;
  textoAcessivel: string;
};

function estadoKit(
  nivel: EstadoKitCampanha["nivel"],
  requisitos: RequisitoKitCampanha[],
  via: EstadoKitCampanha["via"] = null
): EstadoKitCampanha {
  const cumpridos = requisitos.filter((requisito) => requisito.cumprido).length;
  const faltantes = requisitos.filter((requisito) => !requisito.cumprido);
  const proximoPasso = faltantes[0]?.titulo ?? null;
  const resumoFaltantes = textoFaltamRequisitos(faltantes.map((r) => r.titulo));
  return {
    nivel,
    requisitos,
    cumpridos,
    total: requisitos.length,
    completo: faltantes.length === 0,
    via: faltantes.length === 0 ? via : null,
    proximoPasso,
    textoAcessivel:
      resumoFaltantes ?? `Todos os ${requisitos.length} requisitos cumpridos`,
  };
}

function requisitosBase(base: BaseAdultaCampanha): RequisitoKitCampanha[] {
  return [
    {
      chave: "base:acesso_onboarding",
      titulo: "concluir acesso e onboarding",
      cumprido: base.acessoOnboarding,
    },
    {
      chave: "base:termo",
      titulo: "assinar o termo",
      cumprido: base.termoAssinado,
    },
    {
      chave: "base:perfil",
      titulo: "completar o perfil",
      cumprido: base.perfilCompleto,
    },
  ];
}

export function estadoKitPadraoAdulto(base: BaseAdultaCampanha): EstadoKitCampanha {
  return estadoKit("padrao", requisitosBase(base), "regra");
}

/** Kit completo binário. A base obrigatória nunca é dispensada. A exceção
 *  auditada só cumpre o requisito operacional alternativo — obrigatório para
 *  mentor sem dupla e admitido em caso de justiça — sem apagar onboarding,
 *  termo, perfil ou uma dívida operacional atual. */
export function estadoKitCompletoAdulto(
  input: EstadoKitCompletoAdultoInput
): EstadoKitCampanha {
  const requisitos = requisitosBase(input.base);
  const excecaoConcedida = input.excecaoConcedida === true;

  if (input.trilha === "mentor_com_dupla" || input.trilha === "hibrido_com_dupla") {
    const estoqueZerado =
      input.estoque.s0 >= 0 && input.estoque.resolvidosAtual >= input.estoque.s0;
    const semDividaAtual = input.temDividaAtual === false;
    requisitos.push({
      chave: "estoque:zerado",
      titulo: "resolver as pendências da dupla",
      cumprido: estoqueZerado || excecaoConcedida,
    });
    requisitos.push({
      chave: "divida:sem_divida_atual",
      titulo: "manter a operação sem dívidas novas",
      cumprido: semDividaAtual,
    });
  } else if (input.trilha === "especialista") {
    const gradePreenchida = input.gradeEspecialistaPreenchida === true;
    requisitos.push({
      chave: "papel:grade_especialista",
      titulo: "preencher a grade de atendimento",
      cumprido: gradePreenchida || excecaoConcedida,
    });
  } else {
    requisitos.push({
      chave: "excecao:auditada",
      titulo: "receber exceção auditada da coordenação",
      cumprido: excecaoConcedida,
    });
  }

  return estadoKit("completo", requisitos, excecaoConcedida ? "excecao" : "regra");
}

/** Kit de nível único do jovem. Autorização do responsável nunca pontua e
 *  nunca altera participação; quando o adaptador marca a pendência como
 *  aplicável, ela bloqueia somente este kit. */
export function estadoKitJovem(fatos: FatosJovemCampanha): EstadoKitCampanha {
  const requisitos = [
    {
      chave: "jovem:onboarding",
      titulo: "concluir onboarding",
      cumprido: fatos.onboardingConcluido,
    },
    {
      chave: "jovem:disponibilidade",
      titulo: "preencher disponibilidade",
      cumprido: fatos.disponibilidadePreenchida,
    },
    {
      chave: "jovem:documento_proprio",
      titulo: "assinar o documento próprio",
      cumprido: fatos.termoProprioAssinado,
    },
  ];
  if (fatos.autorizacaoResponsavelPendente === true) {
    requisitos.push({
      chave: "jovem:autorizacao_responsavel",
      titulo: "quitar a autorização do responsável",
      cumprido: false,
    });
  }
  return estadoKit("jovem", requisitos, "regra");
}
