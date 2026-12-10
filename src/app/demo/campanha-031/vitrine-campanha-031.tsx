"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  ArrowLeft,
  Eye,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  CardCampanhaAdulto,
  CardCampanhaJovem,
  PaginaCampanhaAdulto,
  PaginaCampanhaJovem,
  PainelCoordenacao,
  WizardRegularizacao,
  type EstadoEnvioWizard,
  type PaginaCampanhaAdultoVM,
  type PaginaCampanhaJovemVM,
  type PayloadRegularizacao,
  type ResumoCampanhaAdultoVM,
  type ResumoCampanhaJovemVM,
} from "@/components/campanha";
import {
  EXEMPLO_ADULTO_EM_REVISAO,
  EXEMPLO_ADULTO_ENCERRADA,
  EXEMPLO_ADULTO_ESPERA_72H,
  EXEMPLO_ADULTO_INELEGIVEL,
  EXEMPLO_ADULTO_PADRAO_GARANTIDO,
  EXEMPLO_ADULTO_PENDENCIAS,
  EXEMPLO_ADULTO_REVISAO_POS_TRAVA,
  EXEMPLO_ADULTO_SEM_DUPLA,
  EXEMPLO_ADULTO_TRAVADO,
  EXEMPLO_JANELA,
  EXEMPLO_JOVEM_60_CONQUISTA,
  EXEMPLO_JOVEM_70_PENDENTE,
  EXEMPLO_JOVEM_ENCERRADA,
  EXEMPLO_PAGINA_ADULTO,
  EXEMPLO_PAGINA_JOVEM_60,
  EXEMPLO_PAGINA_JOVEM_70,
  EXEMPLO_PAINEL_COORDENACAO,
  EXEMPLO_PASSOS_REGULARIZACAO,
} from "@/components/campanha/shared/fixtures";
import { CartaoDestaque } from "@/components/destaques";
import { Logo } from "@/components/logo";
import { TemaToggle } from "@/components/tema-toggle";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DestaqueCardItem } from "@/lib/destaques";
import type { Tema } from "@/lib/tema";
import { cn } from "@/lib/utils";

type ModoWizardPreview = "interativo" | "demo_leitura" | "bloqueado_anulacao";
type TrilhaJovemPreview = "teto_70" | "teto_60";

const SECOES_NAV = [
  { id: "banners-home", rotulo: "Banners Home (6)" },
  { id: "cards-adulto", rotulo: "Cards adulto (9)" },
  { id: "cards-jovem", rotulo: "Cards jovem (3)" },
  { id: "pagina-adulto", rotulo: "Página adulto" },
  { id: "pagina-jovem", rotulo: "Página jovem" },
  { id: "wizard-regularizacao", rotulo: "Wizard 2 etapas" },
  { id: "painel-coordenacao", rotulo: "Painel coordenação" },
] as const;

const BANNERS_HOME_PREVIEW: readonly DestaqueCardItem[] = [
  {
    id: "banner-preview-urgente",
    kind: "aviso_urgente",
    tom: "danger",
    eyebrow: "Urgente",
    metaDireita: "04/12",
    titulo: "Prazo final para envio dos brindes",
    corpo: "Confirme seu endereço no perfil até domingo para entrar no lote desta semana.",
    icone: null,
    acaoPrincipal: {
      rotulo: "Ler aviso completo",
      href: "#pagina-adulto",
    },
    permiteFaixaUnica: true,
  },
  {
    id: "banner-preview-importante",
    kind: "aviso_importante",
    tom: "warn",
    eyebrow: "Importante",
    metaDireita: "03/12",
    titulo: "Plantão de dúvidas da coordenação",
    corpo: "Quinta-feira das 18h às 20h para ajudar duplas a fechar o calendário de dezembro.",
    icone: null,
    acaoPrincipal: {
      rotulo: "Ler aviso completo",
      href: "#painel-coordenacao",
    },
    permiteFaixaUnica: true,
  },
  {
    id: "banner-preview-termo",
    kind: "termo",
    tom: "destaque",
    eyebrow: "Termo",
    titulo: "Assine o termo de adesão",
    corpo: "Falta sua assinatura para concluir o cadastro na plataforma.",
    icone: "signature",
    acaoPrincipal: {
      rotulo: "Assinar termo",
      href: "#pagina-adulto",
    },
    permiteFaixaUnica: true,
  },
  {
    id: "banner-preview-documentos",
    kind: "documentos",
    tom: "info",
    eyebrow: "Para seu responsável",
    metaDireita: "+1 pendente",
    titulo: "Assinatura do responsável",
    corpo: "Envie este link para seu responsável assinar.",
    icone: "share",
    acaoPrincipal: {
      rotulo: "Encaminhar link",
      href: "#pagina-jovem",
    },
    acaoSecundaria: {
      rotulo: "Ver todos",
      href: "#pagina-jovem",
    },
    permiteFaixaUnica: true,
  },
  {
    id: "banner-preview-cadastro",
    kind: "pendencia_cadastro",
    tom: "warn",
    eyebrow: "Seu cadastro",
    metaDireita: "2 pendentes",
    titulo: "Complete seu endereço",
    corpo: "Informe seu endereço para receber os materiais da campanha.",
    icone: "user",
    acaoPrincipal: {
      rotulo: "Completar agora",
      href: "#pagina-adulto",
    },
    permiteFaixaUnica: true,
  },
  {
    id: "banner-preview-disponibilidade",
    kind: "disponibilidade",
    tom: "destaque",
    eyebrow: "Agenda",
    titulo: "Informe seus horários",
    corpo: "Marque seus dias livres para combinar os encontros.",
    icone: "calendar",
    acaoPrincipal: {
      rotulo: "Marcar horários",
      href: "#pagina-jovem",
    },
    permiteFaixaUnica: true,
  },
];

function adaptarResumoAdultoPreview(
  resumo: ResumoCampanhaAdultoVM
): ResumoCampanhaAdultoVM {
  return {
    ...resumo,
    hrefDetalhes: "#pagina-adulto",
    proximoPasso: resumo.proximoPasso
      ? {
          ...resumo.proximoPasso,
          href: resumo.proximoPasso.rotulo.toLowerCase().includes("regularizar")
            ? "#wizard-regularizacao"
            : "#pagina-adulto",
        }
      : null,
    acaoRegularizacao: resumo.acaoRegularizacao
      ? {
          ...resumo.acaoRegularizacao,
          href: "#wizard-regularizacao",
        }
      : null,
  };
}

function adaptarResumoJovemPreview(
  resumo: ResumoCampanhaJovemVM
): ResumoCampanhaJovemVM {
  return {
    ...resumo,
    hrefDetalhes: "#pagina-jovem",
    proximoPasso: resumo.proximoPasso
      ? {
          ...resumo.proximoPasso,
          href: "#pagina-jovem",
        }
      : null,
  };
}

function adaptarPaginaAdultoPreview(
  dados: PaginaCampanhaAdultoVM
): PaginaCampanhaAdultoVM {
  return {
    ...dados,
    resumo: adaptarResumoAdultoPreview(dados.resumo),
    checklistCompleto: dados.checklistCompleto.map((item) =>
      item.acao
        ? {
            ...item,
            acao: {
              ...item.acao,
              href: "#wizard-regularizacao",
            },
          }
        : item
    ),
    feedbackFinal: dados.feedbackFinal
      ? {
          ...dados.feedbackFinal,
          href: "#pagina-adulto",
        }
      : null,
  };
}

function adaptarPaginaJovemPreview(
  dados: PaginaCampanhaJovemVM
): PaginaCampanhaJovemVM {
  const mapearAcoes = (itens: PaginaCampanhaJovemVM["checklistKitPadrao"]) =>
    itens.map((item) =>
      item.acao
        ? {
            ...item,
            acao: {
              ...item.acao,
              href: "#pagina-jovem",
            },
          }
        : item
    );

  return {
    ...dados,
    resumo: adaptarResumoJovemPreview(dados.resumo),
    checklistKitPadrao: mapearAcoes(dados.checklistKitPadrao),
    checklistKitCompleto: mapearAcoes(dados.checklistKitCompleto),
    checklistParticipacao: mapearAcoes(dados.checklistParticipacao),
    hrefAutorizacaoResponsavel: dados.hrefAutorizacaoResponsavel
      ? "#pagina-jovem"
      : null,
  };
}

const CARDS_ADULTO: readonly {
  chave: string;
  titulo: string;
  fixture: string;
  resumo: ResumoCampanhaAdultoVM;
}[] = [
  {
    chave: "ativa-pendencias",
    titulo: "Ativa: pendências iniciais",
    fixture: "EXEMPLO_ADULTO_PENDENCIAS",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_PENDENCIAS),
  },
  {
    chave: "ativa-padrao",
    titulo: "Ativa: kit padrão garantido",
    fixture: "EXEMPLO_ADULTO_PADRAO_GARANTIDO",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_PADRAO_GARANTIDO),
  },
  {
    chave: "espera-72h",
    titulo: "Espera de 72h",
    fixture: "EXEMPLO_ADULTO_ESPERA_72H",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_ESPERA_72H),
  },
  {
    chave: "em-revisao",
    titulo: "Em revisão",
    fixture: "EXEMPLO_ADULTO_EM_REVISAO",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_EM_REVISAO),
  },
  {
    chave: "travado",
    titulo: "Kit completo travado",
    fixture: "EXEMPLO_ADULTO_TRAVADO",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_TRAVADO),
  },
  {
    chave: "revisao-pos-trava",
    titulo: "Revisão pós-trava",
    fixture: "EXEMPLO_ADULTO_REVISAO_POS_TRAVA",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_REVISAO_POS_TRAVA),
  },
  {
    chave: "encerrada",
    titulo: "Encerrada e entregue",
    fixture: "EXEMPLO_ADULTO_ENCERRADA",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_ENCERRADA),
  },
  {
    chave: "sem-dupla",
    titulo: "Mentor sem dupla",
    fixture: "EXEMPLO_ADULTO_SEM_DUPLA",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_SEM_DUPLA),
  },
  {
    chave: "inelegivel",
    titulo: "Inelegível",
    fixture: "EXEMPLO_ADULTO_INELEGIVEL",
    resumo: adaptarResumoAdultoPreview(EXEMPLO_ADULTO_INELEGIVEL),
  },
];

const CARDS_JOVEM: readonly {
  chave: string;
  titulo: string;
  fixture: string;
  resumo: ResumoCampanhaJovemVM;
}[] = [
  {
    chave: "jovem-70",
    titulo: "Teto 70 pts: autorização pendente (M-4)",
    fixture: "EXEMPLO_JOVEM_70_PENDENTE",
    resumo: adaptarResumoJovemPreview(EXEMPLO_JOVEM_70_PENDENTE),
  },
  {
    chave: "jovem-60",
    titulo: "Teto 60 pts: conquista",
    fixture: "EXEMPLO_JOVEM_60_CONQUISTA",
    resumo: adaptarResumoJovemPreview(EXEMPLO_JOVEM_60_CONQUISTA),
  },
  {
    chave: "jovem-encerrada",
    titulo: "Encerrada e entregue",
    fixture: "EXEMPLO_JOVEM_ENCERRADA",
    resumo: adaptarResumoJovemPreview(EXEMPLO_JOVEM_ENCERRADA),
  },
];

const DADOS_PAGINA_ADULTO_PREVIEW = adaptarPaginaAdultoPreview(EXEMPLO_PAGINA_ADULTO);
const DADOS_PAGINA_JOVEM_70_PREVIEW = adaptarPaginaJovemPreview(EXEMPLO_PAGINA_JOVEM_70);
const DADOS_PAGINA_JOVEM_60_PREVIEW = adaptarPaginaJovemPreview(EXEMPLO_PAGINA_JOVEM_60);

export function VitrineCampanha031({ temaInicial }: { temaInicial: Tema }) {
  const [trilhaJovem, setTrilhaJovem] = useState<TrilhaJovemPreview>("teto_70");
  const [modoWizard, setModoWizard] = useState<ModoWizardPreview>("interativo");
  const [wizardResetKey, setWizardResetKey] = useState(0);
  const [estadoEnvioWizard, setEstadoEnvioWizard] = useState<EstadoEnvioWizard>({
    status: "ocioso",
  });

  const dadosPaginaJovem = useMemo(
    () =>
      trilhaJovem === "teto_70"
        ? DADOS_PAGINA_JOVEM_70_PREVIEW
        : DADOS_PAGINA_JOVEM_60_PREVIEW,
    [trilhaJovem]
  );

  function simularEnvioWizard(payload: PayloadRegularizacao) {
    const passosTxt = payload.numerosSelecionados.join(", ");
    setEstadoEnvioWizard({
      status: "sucesso",
      mensagem: `Simulação concluída no preview local para os passos ${passosTxt}. Nenhum dado foi gravado.`,
    });
    toast.success("Envio simulado no preview local (sem escrita em banco).");
  }

  function reiniciarWizard() {
    setEstadoEnvioWizard({ status: "ocioso" });
    setWizardResetKey((n) => n + 1);
  }

  function notificarAcaoPainel(acao: string, alvoId: string) {
    toast.info(`Preview local: "${acao}" acionado para ${alvoId}. Nenhuma alteração foi gravada.`);
  }

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <header className="border-b border-border/60 bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Link
              href="/demo"
              className="inline-flex min-h-11 items-center rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50 sm:min-h-8"
            >
              <Logo size="sm" />
            </Link>
            <Badge
              variant="outline"
              className="gap-1.5 border-[var(--info-border)] bg-[var(--info-bg)] text-[var(--info-text)]"
            >
              <Eye size={12} aria-hidden />
              Preview local · dados ilustrativos (EXEMPLO_*)
            </Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TemaToggle tema={temaInicial} />
            <Link
              href="/demo"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-11 sm:min-h-8"
              )}
            >
              <ArrowLeft size={14} aria-hidden />
              Demo
            </Link>
          </div>
        </div>
      </header>

      <div className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur-sm">
        <nav
          aria-label="Navegação rápida entre blocos da Campanha 031"
          className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-2 sm:px-6"
        >
          {SECOES_NAV.map((secao) => (
            <a
              key={secao.id}
              href={`#${secao.id}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-border/70 bg-card px-3 text-xs font-medium text-muted-foreground whitespace-nowrap transition-colors hover:border-border hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:min-h-8"
            >
              {secao.rotulo}
            </a>
          ))}
        </nav>
      </div>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-6 sm:px-6 sm:py-8">
        <div className="space-y-1.5 pb-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Vitrine de preview local · Campanha 031
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            Deixa em dia: revisão visual dos componentes
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
            Rota pública temporária alimentada pelos fixtures ilustrativos (
            <code className="font-mono text-xs text-foreground">EXEMPLO_*</code>
            ). Links de ação navegam dentro desta vitrine e confirmações são apenas simuladas.
          </p>
        </div>

        {/* 0. Banners Visuais da Home */}
        <section
          id="banners-home"
          aria-labelledby="titulo-banners-home"
          className="scroll-mt-20 space-y-4 border-t border-border/60 pt-8"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Banners da Home · Fatia 4A
            </p>
            <h2
              id="titulo-banners-home"
              className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
            >
              Banners visuais em carrossel e faixa única
            </h2>
            <p className="text-sm text-muted-foreground">
              Todos os 6 tipos de destaque em modo carrossel e exemplo em modo faixa panorâmica.
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground">
              Modo faixa (item único operacional)
            </p>
            <CartaoDestaque
              item={BANNERS_HOME_PREVIEW[4]!}
              modo="faixa"
              ativo
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {BANNERS_HOME_PREVIEW.map((item) => (
              <div key={item.id} className="min-w-0">
                <CartaoDestaque item={item} modo="carrossel" ativo />
              </div>
            ))}
          </div>
        </section>

        {/* 1. CardCampanhaAdulto */}
        <section
          id="cards-adulto"
          aria-labelledby="titulo-cards-adulto"
          className="scroll-mt-20 space-y-4 border-t border-border/60 pt-8"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Bloco 1 · T028
            </p>
            <h2
              id="titulo-cards-adulto"
              className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
            >
              Cards âncora do adulto
            </h2>
            <p className="text-sm text-muted-foreground">
              Todos os estados de ciclo de vida do card na home de mentores e supervisores.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {CARDS_ADULTO.map((item) => (
              <div key={item.chave} className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                  <span className="text-xs font-medium text-foreground">
                    {item.titulo}
                  </span>
                  <code className="font-mono text-[11px] text-muted-foreground">
                    {item.fixture}
                  </code>
                </div>
                <div className="flex-1">
                  <CardCampanhaAdulto resumo={item.resumo} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. CardCampanhaJovem */}
        <section
          id="cards-jovem"
          aria-labelledby="titulo-cards-jovem"
          className="scroll-mt-20 space-y-4 border-t border-border/60 pt-8"
        >
          <div className="space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              Bloco 2 · T029
            </p>
            <h2
              id="titulo-cards-jovem"
              className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
            >
              Cards âncora do jovem
            </h2>
            <p className="text-sm text-muted-foreground">
              Trilha de 70 pontos com autorização do responsável pendente (M-4), trilha de 60 pontos conquistada e encerramento.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {CARDS_JOVEM.map((item) => (
              <div key={item.chave} className="flex min-w-0 flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
                  <span className="text-xs font-medium text-foreground">
                    {item.titulo}
                  </span>
                  <code className="font-mono text-[11px] text-muted-foreground">
                    {item.fixture}
                  </code>
                </div>
                <div className="flex-1">
                  <CardCampanhaJovem resumo={item.resumo} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. PaginaCampanhaAdulto */}
        <section
          id="pagina-adulto"
          aria-labelledby="titulo-pagina-adulto"
          className="scroll-mt-20 space-y-6 border-t border-border/60 pt-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Bloco 3 · T042
              </p>
              <h2
                id="titulo-pagina-adulto"
                className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                Página dedicada do adulto
              </h2>
              <p className="text-sm text-muted-foreground">
                Hero 3D com palco neutro, checklists abertos, etapa 1 recolhível e bloco de envio conectado ao endereço do perfil.
              </p>
            </div>
            <code className="font-mono text-[11px] text-muted-foreground">
              EXEMPLO_PAGINA_ADULTO
            </code>
          </div>

          <div className="mx-auto max-w-4xl">
            <PaginaCampanhaAdulto
              demo="previa"
              dados={DADOS_PAGINA_ADULTO_PREVIEW}
              hrefVoltar="#cards-adulto"
              enderecoStatus="confirmado"
              hrefEndereco="#pagina-adulto"
            />
          </div>
        </section>

        {/* 4. PaginaCampanhaJovem */}
        <section
          id="pagina-jovem"
          aria-labelledby="titulo-pagina-jovem"
          className="scroll-mt-20 space-y-6 border-t border-border/60 pt-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Bloco 4 · T043
              </p>
              <h2
                id="titulo-pagina-jovem"
                className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                Página dedicada do jovem
              </h2>
              <p className="text-sm text-muted-foreground">
                Alterne entre as trilhas dinâmicas de 70 pontos (com autorização M-4 pendente) e 60 pontos (conquista completa).
              </p>
            </div>

            <div
              role="group"
              aria-label="Selecionar fixture da página do jovem"
              className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-muted p-1"
            >
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={trilhaJovem === "teto_70"}
                onClick={() => setTrilhaJovem("teto_70")}
                className={cn(
                  "min-h-11 rounded-full px-3 text-xs font-medium sm:min-h-8",
                  trilhaJovem === "teto_70"
                    ? "bg-card text-foreground shadow-[var(--shadow-border)] hover:bg-card"
                    : "text-muted-foreground hover:bg-transparent hover:text-foreground"
                )}
              >
                Teto 70 pts · M-4
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-pressed={trilhaJovem === "teto_60"}
                onClick={() => setTrilhaJovem("teto_60")}
                className={cn(
                  "min-h-11 rounded-full px-3 text-xs font-medium sm:min-h-8",
                  trilhaJovem === "teto_60"
                    ? "bg-card text-foreground shadow-[var(--shadow-border)] hover:bg-card"
                    : "text-muted-foreground hover:bg-transparent hover:text-foreground"
                )}
              >
                Teto 60 pts · conquista
              </Button>
            </div>
          </div>

          <div className="mx-auto max-w-4xl">
            <PaginaCampanhaJovem
              demo="previa"
              key={trilhaJovem}
              dados={dadosPaginaJovem}
              hrefVoltar="#cards-jovem"
              enderecoStatus={trilhaJovem === "teto_70" ? "pendente" : "confirmado"}
              hrefEndereco="#pagina-jovem"
            />
          </div>
        </section>

        {/* 5. WizardRegularizacao */}
        <section
          id="wizard-regularizacao"
          aria-labelledby="titulo-wizard-regularizacao"
          className="scroll-mt-20 space-y-6 border-t border-border/60 pt-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Bloco 5 · T031
              </p>
              <h2
                id="titulo-wizard-regularizacao"
                className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                Wizard de regularização em 2 etapas
              </h2>
              <p className="text-sm text-muted-foreground">
                Seleção de passos elegíveis com contagem exata e etapa de confirmação sem transformar em encontro realizado.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Modo de visualização do wizard"
                className="inline-flex flex-wrap items-center gap-1 rounded-full bg-muted p-1"
              >
                {(
                  [
                    { id: "interativo", label: "Interativo" },
                    { id: "demo_leitura", label: "Somente leitura" },
                    { id: "bloqueado_anulacao", label: "Bloqueado" },
                  ] as const
                ).map((opcao) => (
                  <Button
                    key={opcao.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-pressed={modoWizard === opcao.id}
                    onClick={() => {
                      setModoWizard(opcao.id);
                      setEstadoEnvioWizard({ status: "ocioso" });
                    }}
                    className={cn(
                      "min-h-11 rounded-full px-3 text-xs font-medium sm:min-h-8",
                      modoWizard === opcao.id
                        ? "bg-card text-foreground shadow-[var(--shadow-border)] hover:bg-card"
                        : "text-muted-foreground hover:bg-transparent hover:text-foreground"
                    )}
                  >
                    {opcao.label}
                  </Button>
                ))}
              </div>

              {modoWizard === "interativo" &&
                estadoEnvioWizard.status !== "ocioso" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={reiniciarWizard}
                    className="min-h-11 sm:min-h-8"
                  >
                    <ArrowCounterClockwise size={14} aria-hidden />
                    Reiniciar simulação
                  </Button>
                )}
            </div>
          </div>

          <div className="mx-auto max-w-3xl">
            <WizardRegularizacao
              key={`${modoWizard}-${wizardResetKey}`}
              duplaId="dupla-exemplo-1"
              duplaRotulo="Ricardo e Matheus"
              turmaNome="Turma 1"
              passos={EXEMPLO_PASSOS_REGULARIZACAO}
              dataInicioCampanha={EXEMPLO_JANELA.inicio}
              onConfirmar={simularEnvioWizard}
              onCancelarHref="#cards-adulto"
              estadoEnvio={estadoEnvioWizard}
              somenteLeituraDemo={modoWizard === "demo_leitura"}
              bloqueadoPorAnulacao={
                modoWizard === "bloqueado_anulacao"
                  ? {
                      anuladaEm: "2026-12-06T14:00:00-03:00",
                      observacao:
                        "Dupla confirmou em acompanhamento que os passos serão refeitos em plano.",
                    }
                  : null
              }
            />
          </div>
        </section>

        {/* 6. PainelCoordenacao */}
        <section
          id="painel-coordenacao"
          aria-labelledby="titulo-painel-coordenacao"
          className="scroll-mt-20 space-y-6 border-t border-border/60 pt-8"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                Bloco 6 · T037, T039 e T041
              </p>
              <h2
                id="titulo-painel-coordenacao"
                className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
              >
                Painel da coordenação
              </h2>
              <p className="text-sm text-muted-foreground">
                Participantes e entregas, revisões na janela de 72h com contestações separadas e sinais de cuidado 1:1.
              </p>
            </div>
            <code className="font-mono text-[11px] text-muted-foreground">
              EXEMPLO_PAINEL_COORDENACAO
            </code>
          </div>

          <PainelCoordenacao
            dados={EXEMPLO_PAINEL_COORDENACAO}
            onRegistrarEntrega={(id) =>
              notificarAcaoPainel("Registrar entrega", id)
            }
            onConcederExcecao={(id) =>
              notificarAcaoPainel("Conceder exceção", id)
            }
            onAbrirContestacao={(id) =>
              notificarAcaoPainel("Abrir contestação", id)
            }
            onRejeitarContestacao={(id) =>
              notificarAcaoPainel("Rejeitar contestação", id)
            }
            onAnularRegularizacao={(id) =>
              notificarAcaoPainel("Anular regularização", id)
            }
          />
        </section>
      </main>
    </div>
  );
}
