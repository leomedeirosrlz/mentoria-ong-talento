"use client";

import { useId, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CaretDown,
  CheckCircle,
  Circle,
  Clock,
  MapPin,
  Package,
  WarningCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  COPY_KIT_EM_REVISAO,
  textoProgressoPontos,
  type ProgressoKitCompletoJovem,
} from "@/lib/campanha";
import { cn } from "@/lib/utils";
import { BarraSegmentada } from "@/components/viz/barra-segmentada";
import { montarMarcosJovem } from "../cards/card-campanha-jovem";
import {
  ITENS_FISICOS_KIT,
  NOTA_ESTOQUE_PADRAO,
  ROTULO_ENTREGA,
  formatarDataCivilCurta,
  formatarIntervaloJanela,
} from "../shared/formatadores";
import { TrilhaMarcosCampanha } from "../shared/trilha-marcos-campanha";
import { VitrineKit3D, type VitrineKit3DProps } from "../shared/vitrine-kit-3d";
import type {
  ItemChecklistCampanhaVM,
  PaginaCampanhaJovemVM,
} from "../shared/tipos";

export type PaginaCampanhaJovemProps = {
  demo?: VitrineKit3DProps["demo"];
  dados: PaginaCampanhaJovemVM;
  visual3dPadrao?: ReactNode;
  visual3dCompleto?: ReactNode;
  /** Compatibilidade de testes legados quando apenas um slot é injetado. */
  visual3d?: ReactNode;
  hrefVoltar?: string;
  enderecoStatus?: "confirmado" | "pendente" | "conferir";
  hrefEndereco?: string;
  onAbrirEndereco?: () => void;
  className?: string;
};

type KitSelecionado = "padrao" | "completo";

function textoProgressoPassos(progresso: ProgressoKitCompletoJovem): string {
  if (!progresso.elegivel) return progresso.texto;
  return `${Math.min(progresso.totalQuitados, progresso.meta)} de ${progresso.meta} ${progresso.meta === 1 ? "passo" : "passos"}`;
}

function notaSeguraJovem(
  item: ItemChecklistCampanhaVM,
  progresso: ProgressoKitCompletoJovem
): string | null {
  if (item.chave === "jovem:encontros_esperados_menos_um") {
    if (item.cumprido) return `${Math.min(progresso.totalQuitados, progresso.meta)} de ${progresso.meta} · desbloqueado`;
    return textoProgressoPassos(progresso);
  }
  return item.nota ?? null;
}

function pluralPassos(quantidade: number, singular: string, plural: string) {
  return `${quantidade} ${quantidade === 1 ? singular : plural}`;
}

/** Cartão discreto da régua de encontros. Só aparece enquanto falta passo:
 *  completo ele volta à linha comum do checklist para não competir com a
 *  celebração do kit desbloqueado. */
function ItemPassosKitCompletoJovem({
  item,
  progresso,
  mostrarAcoes,
}: {
  item: ItemChecklistCampanhaVM;
  progresso: ProgressoKitCompletoJovem;
  mostrarAcoes: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const explicacaoId = useId();
  const meta = progresso.meta;
  const realizados = Math.min(progresso.realizados, meta);
  const regularizados = Math.min(
    progresso.regularizadosConsiderados,
    Math.max(meta - realizados, 0)
  );
  const total = Math.min(progresso.totalQuitados, meta);
  const faltam = Math.max(meta - total, 0);
  const restantes = Math.max(meta - realizados - regularizados, 0);
  const textoRegularizados = pluralPassos(regularizados, "regularizado", "regularizados");
  const minimosComRegistro = Math.max(meta - progresso.limiteRegularizados, 0);
  return (
    <li className="py-3">
      <div className="rounded-xl border border-border/70 bg-card/70 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Circle
              size={18}
              aria-hidden
              className="mt-0.5 shrink-0 text-muted-foreground"
            />
            <div className="min-w-0">
              <h4 className="text-sm font-medium text-foreground">{item.titulo}</h4>
              <p className="mt-1 text-sm font-semibold tabular-nums text-foreground">
                {progresso.elegivel
                  ? `${total} de ${meta} ${meta === 1 ? "passo" : "passos"} · ${faltam === 1 ? "falta 1" : `faltam ${faltam}`}`
                  : progresso.texto}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {progresso.elegivel
                  ? `${realizados} com registro · ${textoRegularizados} (até ${progresso.limiteRegularizados})`
                  : "A régua abre depois do primeiro encontro oficial vencido."}
              </p>
            </div>
          </div>
          {mostrarAcoes && item.acao && (
            <Link
              href={item.acao.href}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "min-h-11 w-full shrink-0 sm:w-auto"
              )}
            >
              <span>{item.acao.rotulo}</span>
              <ArrowRight size={13} aria-hidden />
            </Link>
          )}
        </div>

        <div className="mt-3 sm:pl-[30px]">
          {progresso.elegivel && <BarraSegmentada
            denominador={meta}
            altura="sm"
            segmentos={[
              {
                valor: realizados,
                rotulo: pluralPassos(realizados, "com registro", "com registro"),
                cls: "bg-[var(--ok)]",
              },
              {
                valor: regularizados,
                rotulo: textoRegularizados,
                cls: "bg-[var(--ok)]/45",
              },
              { valor: restantes, rotulo: "restantes" },
            ]}
            ariaLabel={progresso.elegivel
              ? `${total} de ${meta} passos: ${realizados} com registro, ${textoRegularizados} e ${restantes} restantes`
              : progresso.texto}
          />}
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Até {progresso.limiteRegularizados} passos regularizados contam; o plano organiza a retomada e não vira passo.
          </p>
          <Button
            type="button"
            variant="link"
            size="sm"
            aria-expanded={aberto}
            aria-controls={explicacaoId}
            onClick={() => setAberto((valor) => !valor)}
            className="mt-1 min-h-11 gap-1 px-0 text-xs"
          >
            <span>Como conta?</span>
            <CaretDown
              size={14}
              aria-hidden
              className={cn("transition-transform duration-200", aberto && "rotate-180")}
            />
          </Button>
          {aberto && (
            <div id={explicacaoId} className="pb-1 text-xs leading-relaxed text-muted-foreground">
              <ul className="list-disc space-y-1 pl-4">
                <li>Encontros que aconteceram e foram registrados contam.</li>
                <li>
                  Até {progresso.limiteRegularizados} passos regularizados também contam{minimosComRegistro > 0 ? `, então pelo menos ${minimosComRegistro} passos do total vêm de encontros registrados` : ""}.
                </li>
                <li>
                  A regularização é feita com seu mentor ou com a equipe. O plano para ficar em dia organiza a retomada, mas não conta como passo.
                </li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function ItensChecklistJovem({
  itens,
  mostrarAcoes,
  progresso,
  bordaTopo = true,
}: {
  itens: readonly ItemChecklistCampanhaVM[];
  mostrarAcoes: boolean;
  progresso: ProgressoKitCompletoJovem;
  bordaTopo?: boolean;
}) {
  return (
    <ul
      className={cn(
        "divide-y divide-border/60 border-b border-border/60",
        bordaTopo && "border-t"
      )}
    >
      {itens.map((item) => {
        if (item.chave === "jovem:encontros_esperados_menos_um" && !item.cumprido) {
          return (
            <ItemPassosKitCompletoJovem
              key={item.chave}
              item={item}
              progresso={progresso}
              mostrarAcoes={mostrarAcoes}
            />
          );
        }
        const nota = notaSeguraJovem(item, progresso);
        return (
          <li
            key={item.chave}
            className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 items-start gap-3">
              {item.cumprido ? (
                <CheckCircle
                  size={18}
                  weight="fill"
                  aria-hidden
                  className="mt-0.5 shrink-0 text-[var(--ok)]"
                />
              ) : (
                <Circle
                  size={18}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-muted-foreground"
                />
              )}
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span
                    className={cn(
                      "text-sm font-medium",
                      item.cumprido
                        ? "text-muted-foreground line-through"
                        : "text-foreground"
                    )}
                  >
                    {item.cumprido && (
                      <span className="sr-only">Concluído: </span>
                    )}
                    {item.titulo}
                  </span>
                  {item.naoAplicavel ? (
                    <Badge variant="outline" className="text-muted-foreground">
                      Fora do total
                    </Badge>
                  ) : (
                    <>
                      {item.pontos != null && item.pontos > 0 && (
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">
                          +{item.pontos} pts
                        </span>
                      )}
                    </>
                  )}
                </div>
                {nota && (
                  <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                    {nota}
                  </p>
                )}
              </div>
            </div>

            {mostrarAcoes &&
              !item.cumprido &&
              !item.naoAplicavel &&
              item.acao && (
                <Link
                  href={item.acao.href}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "min-h-11 shrink-0 sm:min-h-8"
                  )}
                >
                  <span>{item.acao.rotulo}</span>
                  <ArrowRight size={13} aria-hidden />
                </Link>
              )}
          </li>
        );
      })}
    </ul>
  );
}

/** Página dedicada da campanha para o jovem mentorado (T043). */
export function PaginaCampanhaJovem({
  demo,
  dados,
  visual3dPadrao,
  visual3dCompleto,
  visual3d,
  hrefVoltar,
  enderecoStatus = "conferir",
  hrefEndereco = "/jovem/perfil#endereco",
  onAbrirEndereco,
  className,
}: PaginaCampanhaJovemProps) {
  const { resumo, notaEstoque, hrefAutorizacaoResponsavel } = dados;
  const campanhaAtiva = resumo.fase === "ativa";
  const campanhaEncerrada = resumo.fase === "encerrada";
  const autorizacaoPendente = resumo.autorizacaoResponsavelPendente === true;

  const kitPadraoConcluido =
    Boolean(resumo.kitPadraoTravadoEm) || resumo.kitPadrao.completo;
  const kitPadraoLiberado = kitPadraoConcluido && !autorizacaoPendente;

  const kitCompletoConcluido =
    !resumo.revisaoPosTrava &&
    (Boolean(resumo.kitCompletoTravadoEm) ||
      (resumo.kitCompleto.completo &&
        resumo.esperaKitCompleto.estado !== "em_espera" &&
        resumo.esperaKitCompleto.estado !== "em_revisao"));
  const kitCompletoLiberado = kitCompletoConcluido && !autorizacaoPendente;

  const etapa1Concluida =
    kitPadraoConcluido || dados.checklistKitPadrao.every((i) => i.cumprido);
  const [etapa1Aberta, setEtapa1Aberta] = useState(!etapa1Concluida);
  const iniciarNoCompleto =
    Boolean(resumo.kitCompletoTravadoEm) ||
    resumo.kitCompleto.completo ||
    resumo.revisaoPosTrava === true ||
    resumo.esperaKitCompleto.estado === "travado" ||
    resumo.esperaKitCompleto.estado === "em_espera" ||
    resumo.esperaKitCompleto.estado === "em_revisao";
  const [kitSelecionado, setKitSelecionado] = useState<KitSelecionado>(
    iniciarNoCompleto ? "completo" : "padrao"
  );

  const faltam = !kitPadraoConcluido
    ? resumo.kitPadrao.total - resumo.kitPadrao.cumpridos
    : !kitCompletoConcluido && resumo.progressoKitCompleto.elegivel
      ? Math.max(
          resumo.progressoKitCompleto.meta -
            resumo.progressoKitCompleto.totalQuitados,
          0
        )
      : 0;

  const textoPontos = textoProgressoPontos(resumo.pontos.consolidados, resumo.pontos.teto);
  const kitAtualDesbloqueado =
    kitSelecionado === "padrao" ? kitPadraoLiberado : kitCompletoLiberado;

  let rotuloKitAtual: string;
  if (kitSelecionado === "padrao") {
    if (kitPadraoLiberado) {
      rotuloKitAtual = resumo.kitPadraoTravadoEm
        ? `Desbloqueado em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`
        : "Desbloqueado";
    } else if (kitPadraoConcluido && autorizacaoPendente) {
      rotuloKitAtual = "Aguarda assinatura";
    } else {
      rotuloKitAtual = `${resumo.kitPadrao.cumpridos} de ${resumo.kitPadrao.total} passos`;
    }
  } else if (resumo.revisaoPosTrava) {
    rotuloKitAtual = "Em análise";
  } else if (kitCompletoLiberado) {
    rotuloKitAtual = resumo.kitCompletoTravadoEm
      ? `Desbloqueado em ${formatarDataCivilCurta(resumo.kitCompletoTravadoEm)}`
      : "Desbloqueado";
  } else if (kitCompletoConcluido && autorizacaoPendente) {
    rotuloKitAtual = "Aguarda assinatura";
  } else if (
    resumo.kitCompleto.completo &&
    resumo.esperaKitCompleto.estado === "em_espera"
  ) {
    rotuloKitAtual = "Confirmando (72h)";
  } else if (
    resumo.kitCompleto.completo &&
    resumo.esperaKitCompleto.estado === "em_revisao"
  ) {
    rotuloKitAtual = COPY_KIT_EM_REVISAO;
  } else {
    rotuloKitAtual = textoProgressoPassos(resumo.progressoKitCompleto);
  }

  const slotVisual =
    kitSelecionado === "padrao"
      ? visual3dPadrao ?? visual3d
      : visual3dCompleto ?? visual3d;
  const marcosHero = montarMarcosJovem(resumo);
  const marcoSelecionadoId =
    kitSelecionado === "padrao" ? "kit-padrao" : "kit-completo";

  return (
    <div className={cn("space-y-8", className)}>
      <header className="space-y-3">
        {hrefVoltar && (
          <Link
            href={hrefVoltar}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-0"
          >
            <ArrowLeft size={14} aria-hidden />
            <span>Voltar</span>
          </Link>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {resumo.tituloCampanha}
          </h1>
          {campanhaEncerrada && (
            <Badge variant="outline" className="bg-muted text-foreground">
              Campanha encerrada
            </Badge>
          )}
          {resumo.fase === "desligada" && (
            <Badge variant="outline" className="text-muted-foreground">
              Campanha inativa
            </Badge>
          )}
        </div>
      </header>

      {resumo.fase === "desligada" && (
        <section className="space-y-2 border-t border-border/60 pt-5">
          <h2 className="text-base font-semibold text-foreground">
            Campanha pausada no momento
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            Novos passos estão pausados no momento. Tudo o que você já desbloqueou continua salvo.
          </p>
          {(kitPadraoConcluido || kitCompletoConcluido) && (
            <p className="text-sm font-medium text-foreground">
              {kitCompletoLiberado
                ? `Kit completo desbloqueado · ${ROTULO_ENTREGA[resumo.entrega.status]}`
                : kitPadraoLiberado
                  ? `Kit padrão desbloqueado · ${ROTULO_ENTREGA[resumo.entrega.status]}`
                  : `${kitCompletoConcluido ? "Kit completo" : "Kit padrão"} concluído · Aguarda assinatura do responsável`}
            </p>
          )}
        </section>
      )}

      {resumo.fase === "inelegivel" && (
        <section className="space-y-2 border-t border-border/60 pt-5">
          <h2 className="text-base font-semibold text-foreground">
            Edição indisponível para sua conta
          </h2>
          <p className="max-w-[68ch] text-sm text-muted-foreground">
            {resumo.motivoInelegivel ??
              "Fale com a equipe do programa se precisar confirmar sua participação."}
          </p>
        </section>
      )}

      {(campanhaAtiva || campanhaEncerrada) && (
        <>
          {campanhaEncerrada && (
            <p className="max-w-[68ch] border-y border-border/60 py-3 text-sm text-foreground">
              Edição encerrada em {formatarDataCivilCurta(resumo.janela.fim)}. Confira seus kits e seus pontos.
            </p>
          )}

          {resumo.revisaoPosTrava && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-xl border border-[var(--danger-border)] bg-[var(--danger-bg)] px-4 py-3 text-sm text-[var(--danger-text)]"
            >
              <WarningCircle size={18} className="mt-0.5 shrink-0" aria-hidden />
              <p className="max-w-[68ch]">
                Sua conquista e seus pontos estão salvos. O envio do kit aguarda revisão da coordenação.
              </p>
            </div>
          )}

          {!resumo.revisaoPosTrava &&
            resumo.esperaKitCompleto.estado === "em_espera" &&
            resumo.esperaKitCompleto.copy && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] px-4 py-3 text-sm font-medium text-[var(--info-text)]"
              >
                <Clock size={18} className="mt-0.5 shrink-0" aria-hidden />
                <span>{resumo.esperaKitCompleto.copy}</span>
              </div>
            )}

          {!resumo.revisaoPosTrava &&
            resumo.esperaKitCompleto.estado === "em_revisao" && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] px-4 py-3 text-sm font-medium text-[var(--warn-text)]"
              >
                <Clock size={18} className="mt-0.5 shrink-0" aria-hidden />
                <span>{COPY_KIT_EM_REVISAO}</span>
              </div>
            )}

          {/* a resposta da tela: quanto falta e o único gesto */}
          {campanhaAtiva && !resumo.revisaoPosTrava && resumo.proximoPasso && (
            <div className="space-y-3">
              {faltam > 0 && (
                <p className="text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">
                  {faltam === 1 ? "Falta 1 passo" : `Faltam ${faltam} passos`}{" "}
                  para o kit{kitPadraoConcluido ? " completo" : ""}
                </p>
              )}
              <Link
                href={resumo.proximoPasso.href}
                className={cn(
                  buttonVariants({ variant: "default", size: "lg" }),
                  "h-12 w-full sm:w-auto"
                )}
              >
                <span>{resumo.proximoPasso.rotulo}</span>
                <ArrowRight size={15} aria-hidden />
              </Link>
              {resumo.proximoPasso.detalhe &&
                resumo.proximoPasso.detalhe.trim().toLowerCase() !==
                  resumo.proximoPasso.rotulo.trim().toLowerCase() && (
                  <p className="text-sm leading-snug text-muted-foreground">
                    {resumo.proximoPasso.detalhe}
                  </p>
                )}
            </div>
          )}

          {/* Autorização do responsável pendente (M-4: bloqueia liberação física até assinar, sem travar pontos) */}
          {autorizacaoPendente && (
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] px-4 py-3 text-sm text-[var(--info-text)] sm:flex-row sm:items-center sm:justify-between">
              <p>
                <span className="font-semibold">
                  Autorização do responsável pendente
                </span>
                <span className="mt-0.5 block text-xs leading-snug">
                  O envio do kit depende da assinatura do responsável.
                </span>
              </p>
              {campanhaAtiva && hrefAutorizacaoResponsavel && (
                <Link
                  href={hrefAutorizacaoResponsavel}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "min-h-11 shrink-0 border-[var(--info-border)] bg-card sm:min-h-8"
                  )}
                >
                  <span>Ver documentos</span>
                  <ArrowRight size={13} aria-hidden />
                </Link>
              )}
            </div>
          )}

          {/* Hero visual: marcos da trilha -> vitrine 3D -> o que fazer agora */}
          <section
            aria-labelledby="jovem-kit-titulo"
            className="rounded-2xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2
                id="jovem-kit-titulo"
                className="text-base font-semibold text-foreground"
              >
                Kits da edição
              </h2>
              <span
                className={cn(
                  "text-xs font-medium",
                  kitAtualDesbloqueado
                    ? "text-[var(--ok-text)]"
                    : "text-muted-foreground"
                )}
              >
                {rotuloKitAtual}
              </span>
            </div>

            <TrilhaMarcosCampanha
              marcos={marcosHero.marcos}
              tom="destaque"
              conectorFracao={marcosHero.conectorFracao}
              conectorTom={marcosHero.conectorTom}
              selecionadoId={marcoSelecionadoId}
              onSelecionar={(id) =>
                setKitSelecionado(id === "kit-completo" ? "completo" : "padrao")
              }
              className="mt-3"
            />

            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
              <div className="min-w-0 lg:col-span-7">
                {slotVisual ?? (
                  <VitrineKit3D
                    demo={demo}
                    kit={kitSelecionado}
                    titulo={
                      kitSelecionado === "padrao"
                        ? "Kit padrão"
                        : "Kit completo"
                    }
                    ocultarTitulo
                    emProgresso={!kitAtualDesbloqueado}
                    className="rounded-none bg-transparent p-0 shadow-none"
                  />
                )}
              </div>

              <div className="min-w-0 space-y-3 lg:col-span-5">
                <ul className="space-y-1">
                  {ITENS_FISICOS_KIT[kitSelecionado].map((item) => (
                    <li
                      key={item.id}
                      className="flex items-baseline justify-between gap-3"
                    >
                      <span className="text-sm font-medium text-foreground">
                        {item.nome}
                      </span>
                      <span className="text-right text-xs text-muted-foreground">
                        {item.material}
                      </span>
                    </li>
                  ))}
                </ul>

                {(kitPadraoLiberado || kitCompletoLiberado) &&
                  (resumo.kitPadraoTravadoEm || resumo.kitCompletoTravadoEm) && (
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {kitPadraoLiberado &&
                        resumo.kitPadraoTravadoEm &&
                        `Kit padrão desbloqueado em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}`}
                      {kitPadraoLiberado &&
                        resumo.kitPadraoTravadoEm &&
                        kitCompletoLiberado &&
                        resumo.kitCompletoTravadoEm &&
                        " · "}
                      {kitCompletoLiberado &&
                        resumo.kitCompletoTravadoEm &&
                        `Kit completo desbloqueado em ${formatarDataCivilCurta(resumo.kitCompletoTravadoEm)}`}
                    </p>
                  )}
              </div>
            </div>
          </section>

          {/* Checklists abertos sem Card (FR-025: encerrada mostra só resultado/entrega) */}
          {campanhaAtiva && (
            <section aria-labelledby="jovem-passos-titulo" className="space-y-6">
              <div className="space-y-1.5 border-b border-border/60 pb-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2
                    id="jovem-passos-titulo"
                    className="text-base font-semibold text-foreground"
                  >
                    Seus passos
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold tabular-nums text-foreground">
                      Seus pontos: {textoPontos}
                    </span>
                  </div>
                </div>

              </div>

              {/* Etapa 1 recolhível quando concluída */}
              <div className="space-y-2.5">
                {etapa1Concluida ? (
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <CheckCircle
                          size={18}
                          weight="fill"
                          aria-hidden
                          className="shrink-0 text-[var(--ok)]"
                        />
                        <span className="text-sm font-medium text-foreground">
                          {kitPadraoLiberado
                            ? `Etapa 1 · Kit padrão · Desbloqueado${resumo.kitPadraoTravadoEm ? ` em ${formatarDataCivilCurta(resumo.kitPadraoTravadoEm)}` : ""}`
                            : autorizacaoPendente
                              ? "Etapa 1 · Kit padrão · Passos concluídos · Aguarda assinatura"
                              : "Etapa 1 · Kit padrão · Passos concluídos"}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={etapa1Aberta}
                        onClick={() => setEtapa1Aberta((aberta) => !aberta)}
                        className="min-h-11 gap-1 text-xs text-muted-foreground hover:text-foreground sm:min-h-8"
                      >
                        <span>{etapa1Aberta ? "Ocultar itens" : "Ver itens"}</span>
                        <CaretDown
                          size={14}
                          aria-hidden
                          className={cn(
                            "transition-transform duration-200",
                            etapa1Aberta && "rotate-180"
                          )}
                        />
                      </Button>
                    </div>
                    {etapa1Aberta && (
                      <ItensChecklistJovem
                        itens={dados.checklistKitPadrao}
                        mostrarAcoes
                        progresso={resumo.progressoKitCompleto}
                        bordaTopo={false}
                      />
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-foreground">
                      Para desbloquear o Kit padrão
                    </h3>
                    <ItensChecklistJovem
                      itens={dados.checklistKitPadrao}
                      mostrarAcoes
                      progresso={resumo.progressoKitCompleto}
                    />
                  </div>
                )}
              </div>

              {dados.checklistKitCompleto.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground">
                      Para desbloquear o Kit completo
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-muted-foreground">
                      {textoProgressoPassos(resumo.progressoKitCompleto)}
                    </span>
                  </div>
                  <ItensChecklistJovem
                    itens={dados.checklistKitCompleto}
                    mostrarAcoes
                    progresso={resumo.progressoKitCompleto}
                  />
                </div>
              )}

              {dados.checklistParticipacao.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-semibold text-foreground">
                    Pontos extras
                  </h3>
                  <ItensChecklistJovem
                    itens={dados.checklistParticipacao}
                    mostrarAcoes
                    progresso={resumo.progressoKitCompleto}
                  />
                </div>
              )}
            </section>
          )}

          {/* Bloco Envio e Endereço (Spec 035 — sem Card e sem expor endereço em claro) */}
          <section
            aria-labelledby="jovem-entrega-titulo"
            className="space-y-3 border-t border-border/60 pt-5"
          >
            <h2
              id="jovem-entrega-titulo"
              className="text-base font-semibold text-foreground"
            >
              Envio do kit
            </h2>

            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Package size={16} className="text-muted-foreground" aria-hidden />
                <span className="text-sm font-semibold text-foreground">
                  {ROTULO_ENTREGA[resumo.entrega.status]}
                </span>
                {resumo.entrega.dataEm && (
                  <span className="text-xs tabular-nums text-muted-foreground">
                    · {formatarDataCivilCurta(resumo.entrega.dataEm)}
                  </span>
                )}
              </div>

              {resumo.entrega.observacao && (
                <p className="max-w-[68ch] text-sm text-foreground">
                  {resumo.entrega.observacao}
                </p>
              )}

              {(kitPadraoConcluido || kitCompletoConcluido) && autorizacaoPendente && (
                <p className="max-w-[68ch] text-xs font-medium text-[var(--info-text)]">
                  Aguarda assinatura do responsável para liberar o envio físico do kit.
                </p>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                  <MapPin
                    size={15}
                    aria-hidden
                    className={cn(
                      "mt-0.5 shrink-0",
                      enderecoStatus === "confirmado"
                        ? "text-[var(--ok)]"
                        : enderecoStatus === "pendente"
                          ? "text-[var(--warn)]"
                          : "text-muted-foreground"
                    )}
                  />
                  <span>
                    {enderecoStatus === "confirmado"
                      ? "Endereço de envio confirmado no seu perfil."
                      : "Quando seu kit for desbloqueado, enviamos para o endereço do seu perfil. Confira se ele está atualizado."}
                  </span>
                </p>

                {onAbrirEndereco ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onAbrirEndereco}
                    className="min-h-11 shrink-0 sm:min-h-8"
                  >
                    {enderecoStatus === "pendente"
                      ? "Confirmar endereço"
                      : "Editar endereço no perfil"}
                  </Button>
                ) : (
                  <Link
                    href={hrefEndereco}
                    className={cn(
                      buttonVariants({ variant: "outline", size: "sm" }),
                      "min-h-11 shrink-0 sm:min-h-8"
                    )}
                  >
                    {enderecoStatus === "pendente"
                      ? "Confirmar endereço"
                      : "Editar endereço no perfil"}
                  </Link>
                )}
              </div>

              <p className="max-w-[68ch] text-xs leading-relaxed text-muted-foreground">
                {notaEstoque ?? NOTA_ESTOQUE_PADRAO}
              </p>
              <p className="text-xs text-muted-foreground">
                Edição de{" "}
                {formatarIntervaloJanela(resumo.janela.inicio, resumo.janela.fim)}.
              </p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
