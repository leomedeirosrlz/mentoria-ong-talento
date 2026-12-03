import type {
  BaseAdultaCampanha,
  EstoqueS0Campanha,
  FatosJovemCampanha,
  TrilhaAdultaCampanha,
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

/** Kit completo binário. O caminho normal depende do papel; exceção auditada
 *  é a única rota automática para mentor sem dupla e, quando já concedida,
 *  prevalece como via manual para qualquer trilha. */
export function estadoKitCompletoAdulto(input: {
  trilha: TrilhaAdultaCampanha;
  base: BaseAdultaCampanha;
  estoque?: EstoqueS0Campanha;
  gradeEspecialistaPreenchida?: boolean;
  excecaoConcedida?: boolean;
}): EstadoKitCampanha {
  if (input.excecaoConcedida) {
    return estadoKit(
      "completo",
      [
        {
          chave: "excecao:auditada",
          titulo: "receber exceção auditada da coordenação",
          cumprido: true,
        },
      ],
      "excecao"
    );
  }

  const requisitos = requisitosBase(input.base);
  if (input.trilha === "mentor_com_dupla" || input.trilha === "hibrido_com_dupla") {
    const estoque = input.estoque ?? { s0: 0, resolvidosAtual: 0, maiorResolvidos: 0 };
    requisitos.push({
      chave: "estoque:zerado",
      titulo: "resolver as pendências da dupla",
      cumprido: estoque.s0 >= 0 && estoque.resolvidosAtual >= estoque.s0,
    });
  } else if (input.trilha === "especialista") {
    requisitos.push({
      chave: "papel:grade_especialista",
      titulo: "preencher a grade de atendimento",
      cumprido: input.gradeEspecialistaPreenchida === true,
    });
  } else {
    requisitos.push({
      chave: "excecao:auditada",
      titulo: "receber exceção auditada da coordenação",
      cumprido: false,
    });
  }
  return estadoKit("completo", requisitos, "regra");
}

/** Kit de nível único do jovem. A autorização do responsável não aparece
 *  como requisito nem altera o resultado. */
export function estadoKitJovem(fatos: FatosJovemCampanha): EstadoKitCampanha {
  return estadoKit(
    "jovem",
    [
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
    ],
    "regra"
  );
}
