"use client";

import { useId, useMemo, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CaretDown,
  CaretLeft,
  CheckCircle,
  Info,
  WarningCircle,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { CheckboxLinha } from "@/components/ui/checkbox";
import { Etapa, useTrocaDeEtapa } from "@/components/ui/etapa";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { turmaLonga } from "@/lib/turma";
import { cn } from "@/lib/utils";
import {
  ROTULO_SITUACAO_PASSO,
  formatarDataCivilCurta,
  formatarDataHoraCurta,
  formatarListaPassos,
  pluralizar,
} from "../shared/formatadores";
import type {
  EstadoEnvioWizard,
  PassoElegivelRegularizacao,
  PayloadRegularizacao,
} from "../shared/tipos";

export type WizardRegularizacaoProps = {
  duplaId: string;
  duplaRotulo: string;
  turmaNome: string;
  passos: readonly PassoElegivelRegularizacao[];
  dataInicioCampanha: string;
  onConfirmar: (payload: PayloadRegularizacao) => void | Promise<void>;
  onCancelarHref?: string;
  estadoEnvio?: EstadoEnvioWizard;
  bloqueadoPorAnulacao?: {
    anuladaEm?: string | null;
    observacao?: string | null;
  } | null;
  somenteLeituraDemo?: boolean;
  mensagemDemo?: string;
  maxResumoChars?: number;
  maxCombinadoChars?: number;
  className?: string;
};

type ErrosEtapa1 = {
  selecao?: string;
  quantidade?: string;
  resumo?: string;
  combinado?: string;
};

const TOTAL_ETAPAS = 2;

function ehPassoElegivel(p: PassoElegivelRegularizacao): boolean {
  return !p.realizadoFactual && !p.jaRegularizado;
}

function entrada(i: number): CSSProperties {
  return { "--i": i } as CSSProperties;
}

function normalizarTurmaExibicao(turmaNome: string): string {
  const bruta = turmaNome.trim();
  if (!bruta) return "";
  const semPrefixoT = bruta.replace(/^Turma\s+(T\d+\b.*)$/i, "$1");
  if (/^\d+$/.test(semPrefixoT)) return `Turma ${semPrefixoT}`;
  return turmaLonga(semPrefixoT);
}

function formatarSemanaPasso(semanaSugerida: string): string | null {
  const limpa = semanaSugerida.trim();
  if (!limpa) return null;
  if (/^\d{4}-\d{2}-\d{2}(?:$|[T\s])/.test(limpa)) {
    return `Semana de ${formatarDataCivilCurta(limpa)}`;
  }
  return `Semana de ${limpa}`;
}

function Contador({ atual, maximo }: { atual: number; maximo: number }) {
  return (
    <span className="font-mono text-xs tabular-nums text-muted-foreground">
      {atual}/{maximo}
    </span>
  );
}

function CabecalhoSimples({
  duplaRotulo,
  turmaExibicao,
}: {
  duplaRotulo: string;
  turmaExibicao: string;
}) {
  return (
    <CardHeader className="gap-1 border-b border-border/60 pt-0 pb-3.5 max-sm:px-0 sm:px-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        Deixa em dia
      </p>
      <h1 className="text-xl font-semibold leading-tight tracking-tight text-foreground sm:text-2xl">
        Regularizar pendências
      </h1>
      <p className="text-sm font-medium text-foreground">
        {duplaRotulo}
        {turmaExibicao ? (
          <span className="font-normal text-muted-foreground"> · {turmaExibicao}</span>
        ) : null}
      </p>
    </CardHeader>
  );
}

export function WizardRegularizacao({
  duplaId,
  duplaRotulo,
  turmaNome,
  passos,
  dataInicioCampanha: _dataInicioCampanha,
  onConfirmar,
  onCancelarHref,
  estadoEnvio = { status: "ocioso" },
  bloqueadoPorAnulacao = null,
  somenteLeituraDemo = false,
  mensagemDemo,
  maxResumoChars = 500,
  maxCombinadoChars = 300,
  className,
}: WizardRegularizacaoProps) {
  void _dataInicioCampanha;
  const baseId = useId();
  const turmaExibicao = normalizarTurmaExibicao(turmaNome);
  const elegiveis = useMemo(() => passos.filter(ehPassoElegivel), [passos]);
  const foraSelecao = useMemo(
    () => passos.filter((p) => !ehPassoElegivel(p)),
    [passos]
  );

  const [selecionados, setSelecionados] = useState<number[]>(() =>
    elegiveis.map((p) => p.numero)
  );
  const [quantidadeTexto, setQuantidadeTexto] = useState("");
  const [quantidadeAberta, setQuantidadeAberta] = useState(false);
  const [resumo, setResumo] = useState("");
  const [combinado, setCombinado] = useState("");
  const [erros, setErros] = useState<ErrosEtapa1>({});

  const { etapa, direcao, irPara, tituloEtapaRef } =
    useTrocaDeEtapa<HTMLHeadingElement>(TOTAL_ETAPAS);

  const selecaoRef = useRef<HTMLFieldSetElement>(null);
  const quantidadeRef = useRef<HTMLInputElement>(null);
  const resumoRef = useRef<HTMLTextAreaElement>(null);
  const combinadoRef = useRef<HTMLTextAreaElement>(null);

  const selecionadosSet = useMemo(() => new Set(selecionados), [selecionados]);
  const numerosOrdenados = useMemo(
    () => [...selecionados].sort((a, b) => a - b),
    [selecionados]
  );
  const passosSelecionados = useMemo(
    () => elegiveis.filter((p) => selecionadosSet.has(p.numero)),
    [elegiveis, selecionadosSet]
  );
  const instrumentosDevidos = useMemo(() => {
    const vistos = new Set<string>();
    const lista: string[] = [];
    for (const p of passosSelecionados) {
      for (const inst of p.instrumentosRelacionados ?? []) {
        if (!vistos.has(inst)) {
          vistos.add(inst);
          lista.push(inst);
        }
      }
    }
    return lista;
  }, [passosSelecionados]);

  if (bloqueadoPorAnulacao) {
    return (
      <Card
        data-campanha-wizard="regularizacao"
        data-wizard-estado="bloqueado-anulacao"
        mobileFlat
        className={cn("w-full sm:rounded-2xl", className)}
      >
        <CabecalhoSimples duplaRotulo={duplaRotulo} turmaExibicao={turmaExibicao} />
        <CardContent className="space-y-4 sm:px-6">
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5 text-sm text-[var(--warn-text)]"
          >
            <WarningCircle size={18} aria-hidden className="mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">Regularização bloqueada</p>
              <p className="text-xs leading-relaxed">
                Uma regularização anterior foi anulada pela coordenação
                {bloqueadoPorAnulacao.anuladaEm
                  ? ` em ${formatarDataHoraCurta(bloqueadoPorAnulacao.anuladaEm)}`
                  : ""}
                . O reenvio está indisponível por aqui; fale com a equipe para liberar um novo envio.
              </p>
              {bloqueadoPorAnulacao.observacao && (
                <p className="text-xs leading-relaxed text-foreground">
                  Observação registrada: {bloqueadoPorAnulacao.observacao}
                </p>
              )}
            </div>
          </div>

          {onCancelarHref && (
            <div>
              <Link
                href={onCancelarHref}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "min-h-11 sm:min-h-9"
                )}
              >
                <CaretLeft size={14} aria-hidden />
                Voltar para a campanha
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (elegiveis.length === 0) {
    return (
      <Card
        data-campanha-wizard="regularizacao"
        data-wizard-estado="sem-elegiveis"
        mobileFlat
        className={cn("w-full sm:rounded-2xl", className)}
      >
        <CabecalhoSimples duplaRotulo={duplaRotulo} turmaExibicao={turmaExibicao} />
        <CardContent className="space-y-4 sm:px-6">
          <div className="rounded-xl border border-border/70 bg-muted/20 p-4">
            <h2 className="text-base font-semibold text-foreground">Nada para regularizar</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Esta dupla não tem passos pendentes elegíveis agora.
            </p>
          </div>

          {foraSelecao.length > 0 && (
            <ul className="divide-y divide-border/60 border-y border-border/60">
              {foraSelecao.map((p) => (
                <li
                  key={p.numero}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <span className="font-medium text-foreground">
                    {p.numero}º encontro · {p.tituloGuia}
                  </span>
                  <Badge
                    variant="outline"
                    className={
                      p.realizadoFactual
                        ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                        : "border-border bg-muted text-muted-foreground"
                    }
                  >
                    {p.realizadoFactual ? "Realizado" : "Regularizado por resumo"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}

          {onCancelarHref && (
            <div>
              <Link
                href={onCancelarHref}
                className={cn(
                  buttonVariants({ variant: "outline", size: "sm" }),
                  "min-h-11 sm:min-h-9"
                )}
              >
                <CaretLeft size={14} aria-hidden />
                Voltar para a campanha
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  function alternarPasso(numero: number, marcar: boolean) {
    setSelecionados((atual) => {
      const conjunto = new Set(atual);
      if (marcar) conjunto.add(numero);
      else conjunto.delete(numero);
      return [...conjunto].sort((a, b) => a - b);
    });
    if (erros.selecao) {
      setErros((prev) => ({ ...prev, selecao: undefined }));
    }
  }

  function selecionarTodos() {
    setSelecionados(elegiveis.map((p) => p.numero));
    setErros((prev) => ({ ...prev, selecao: undefined }));
  }

  function limparSelecao() {
    setSelecionados([]);
  }

  function parseQuantidadeDeclarada(): { valor: number | null; erro?: string } {
    const bruto = quantidadeTexto.trim();
    if (bruto === "") return { valor: null };
    const n = Number(bruto);
    if (!Number.isInteger(n) || n < 0 || n > selecionados.length) {
      return {
        valor: null,
        erro: `Informe um número inteiro entre 0 e ${selecionados.length}.`,
      };
    }
    return { valor: n };
  }

  function coletarErrosEtapa1(): ErrosEtapa1 {
    const novos: ErrosEtapa1 = {};
    if (selecionados.length === 0) {
      novos.selecao = "Selecione pelo menos um passo.";
    }
    const qtd = parseQuantidadeDeclarada();
    if (qtd.erro) {
      novos.quantidade = qtd.erro;
    }
    if (resumo.trim().length === 0) {
      novos.resumo = "Escreva um resumo antes de continuar.";
    }
    if (combinado.trim().length === 0) {
      novos.combinado = "Informe o combinado de retomada.";
    }
    return novos;
  }

  function focarPrimeiroErro(novos: ErrosEtapa1) {
    if (novos.selecao) {
      const primeiroCheckbox = selecaoRef.current?.querySelector<HTMLElement>('[role="checkbox"]');
      if (primeiroCheckbox) {
        primeiroCheckbox.focus();
      } else {
        selecaoRef.current?.focus();
      }
      return;
    }
    if (novos.resumo) {
      resumoRef.current?.focus();
      return;
    }
    if (novos.combinado) {
      combinadoRef.current?.focus();
      return;
    }
    if (novos.quantidade) {
      setQuantidadeAberta(true);
      requestAnimationFrame(() => quantidadeRef.current?.focus());
    }
  }

  function validarEtapa1(): boolean {
    const novos = coletarErrosEtapa1();
    setErros(novos);
    if (Object.keys(novos).length === 0) return true;
    if (etapa === 0) {
      focarPrimeiroErro(novos);
    } else {
      irPara(0, () => focarPrimeiroErro(novos));
    }
    return false;
  }

  function avancarEtapa() {
    if (!validarEtapa1()) return;
    irPara(1);
  }

  async function confirmarEnvio() {
    if (somenteLeituraDemo || estadoEnvio.status === "enviando") return;
    if (!validarEtapa1()) return;
    const { valor } = parseQuantidadeDeclarada();
    await onConfirmar({
      duplaId,
      numerosSelecionados: numerosOrdenados,
      quantidadeDeclarada: valor,
      resumo: resumo.trim(),
      combinadoRetomada: combinado.trim(),
    });
  }

  const contagemTexto = `${selecionados.length} de ${elegiveis.length} ${elegiveis.length === 1 ? "selecionado" : "selecionados"}`;
  const mostrarControlesEmMassa = elegiveis.length >= 2;
  const quantidadeConfirmada = parseQuantidadeDeclarada().valor;
  const enviando = estadoEnvio.status === "enviando";
  const concluido = estadoEnvio.status === "sucesso";
  const tituloAtual = etapa === 0 ? "Regularizar pendências" : "Confirme a regularização";
  const apoioAtual =
    etapa === 0
      ? "Cubra passos pendentes sem criar encontros retroativos."
      : "Confira os dados antes de enviar.";
  const resumoDescricao = [
    `${baseId}-resumo-hint`,
    erros.resumo ? `${baseId}-resumo-erro` : null,
  ].filter(Boolean).join(" ");
  const combinadoDescricao = [
    `${baseId}-combinado-hint`,
    erros.combinado ? `${baseId}-combinado-erro` : null,
  ].filter(Boolean).join(" ");
  const quantidadeDescricao = [
    `${baseId}-quantidade-hint`,
    erros.quantidade ? `${baseId}-quantidade-erro` : null,
  ].filter(Boolean).join(" ");
  const resumoPassosCobertos = `${formatarListaPassos(numerosOrdenados)} ${
    numerosOrdenados.length === 1 ? "encontro" : "encontros"
  }`;

  return (
    <Card
      data-campanha-wizard="regularizacao"
      data-wizard-etapa={etapa + 1}
      mobileFlat
      className={cn("w-full sm:rounded-2xl", className)}
    >
      <CardHeader className="gap-1 border-b border-border/60 pt-0 pb-3.5 max-sm:px-0 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <p className="whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Deixa em dia
          </p>

          <nav aria-label="Etapas" className="flex shrink-0 items-center gap-2">
            {etapa === 1 ? (
              <Button
                type="button"
                variant="link"
                size="xs"
                onClick={() => irPara(0)}
                className="inline-flex min-h-11 p-0 text-xs font-medium text-muted-foreground hover:text-foreground sm:min-h-0"
              >
                Passo 1
              </Button>
            ) : null}
            <span
              aria-current="step"
              className="whitespace-nowrap text-xs font-medium tabular-nums text-muted-foreground"
            >
              Passo {etapa + 1} de {TOTAL_ETAPAS}
            </span>
            <div aria-hidden className="grid w-14 grid-cols-2 gap-1">
              <span className="h-1 rounded-full bg-primary" />
              <span className="relative h-1 overflow-hidden rounded-full bg-muted">
                <span
                  className="absolute inset-0 origin-left rounded-full bg-primary transition-transform duration-150 ease-snappy"
                  style={{ transform: `scaleX(${etapa === 1 ? 1 : 0})` }}
                />
              </span>
            </div>
          </nav>
        </div>

        <h1
          ref={tituloEtapaRef}
          tabIndex={-1}
          className="text-xl font-semibold leading-tight tracking-tight text-foreground outline-none sm:text-2xl"
        >
          {tituloAtual}
        </h1>
        <p className="text-sm font-medium text-foreground">
          {duplaRotulo}
          {turmaExibicao ? (
            <span className="font-normal text-muted-foreground"> · {turmaExibicao}</span>
          ) : null}
        </p>
        <p className="max-w-prose text-sm leading-snug text-muted-foreground">{apoioAtual}</p>
      </CardHeader>

      <CardContent className="space-y-5 pb-1 max-sm:px-0 sm:px-6">
        <Etapa ativa={etapa === 0} direcao={direcao}>
          <div className="space-y-5">
            <section aria-labelledby={`${baseId}-passos`} className="animate-enter space-y-2.5" style={entrada(0)}>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="space-y-0.5">
                  <h2 id={`${baseId}-passos`} className="text-base font-semibold text-foreground">
                    Passos pendentes
                  </h2>
                  {mostrarControlesEmMassa && (
                    <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
                      {contagemTexto}
                    </p>
                  )}
                </div>
                {mostrarControlesEmMassa && (
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={selecionarTodos}
                      className="min-h-11 text-muted-foreground sm:min-h-8"
                    >
                      Selecionar todos
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={limparSelecao}
                      className="min-h-11 text-muted-foreground sm:min-h-8"
                    >
                      Limpar
                    </Button>
                  </div>
                )}
              </div>

              <fieldset
                ref={selecaoRef}
                tabIndex={-1}
                aria-invalid={Boolean(erros.selecao) || undefined}
                aria-describedby={erros.selecao ? `${baseId}-selecao-erro` : undefined}
                className="min-w-0 space-y-2 outline-none"
              >
                <legend className="sr-only">Passos elegíveis para regularização</legend>
                <ul className={cn("grid gap-2", elegiveis.length >= 3 && "sm:grid-cols-2")}>
                  {elegiveis.map((p) => {
                    const marcado = selecionadosSet.has(p.numero);
                    const semanaTexto = formatarSemanaPasso(p.semanaSugerida);
                    return (
                      <li key={p.numero}>
                        <CheckboxLinha
                          checked={marcado}
                          onCheckedChange={(checked) => alternarPasso(p.numero, Boolean(checked))}
                          className={cn(
                            "min-h-[64px] rounded-xl border bg-card p-3 transition-[border-color,background-color] duration-150 ease-snappy",
                            marcado
                              ? "border-primary bg-primary/[0.06] ring-1 ring-primary/30"
                              : "border-border hover:border-foreground/25"
                          )}
                        >
                          <span className="block space-y-1">
                            <span className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                              <span
                                className={cn(
                                  "text-sm text-foreground",
                                  marcado ? "font-semibold" : "font-medium"
                                )}
                              >
                                {p.tituloGuia.trim().toLowerCase() === `encontro ${p.numero}`
                                  ? `${p.numero}º encontro`
                                  : `${p.numero}º encontro · ${p.tituloGuia}`}
                              </span>
                              <Badge
                                variant="outline"
                                className="border-border bg-background text-muted-foreground"
                              >
                                {ROTULO_SITUACAO_PASSO[p.situacao]}
                              </Badge>
                            </span>
                            {semanaTexto && (
                              <span className="block text-xs text-muted-foreground">
                                {semanaTexto}
                              </span>
                            )}
                            {p.agendadoPara && (
                              <span className="block text-xs text-muted-foreground">
                                Agendado para {formatarDataHoraCurta(p.agendadoPara)}
                              </span>
                            )}
                            {p.instrumentosRelacionados?.length ? (
                              <span className="block text-xs text-muted-foreground">
                                Instrumento: {p.instrumentosRelacionados.join(", ")}
                              </span>
                            ) : null}
                          </span>
                        </CheckboxLinha>
                      </li>
                    );
                  })}
                </ul>

                {erros.selecao && (
                  <p
                    id={`${baseId}-selecao-erro`}
                    role="alert"
                    className="text-xs font-medium text-[var(--danger-text)]"
                  >
                    {erros.selecao}
                  </p>
                )}
              </fieldset>

              {foraSelecao.length > 0 && (
                <details className="group rounded-xl border border-border/70 bg-muted/20 px-3 py-1.5 text-xs text-muted-foreground">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-md font-medium text-foreground marker:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8">
                    <span>Ver passos já resolvidos ({foraSelecao.length})</span>
                    <CaretDown
                      size={14}
                      aria-hidden
                      className="shrink-0 transition-transform duration-150 group-open:rotate-180"
                    />
                  </summary>
                  <ul className="divide-y divide-border/60 border-t border-border/60">
                    {foraSelecao.map((p) => (
                      <li
                        key={p.numero}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <span className="text-foreground">
                          {p.numero}º encontro · {p.tituloGuia}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            p.realizadoFactual
                              ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                              : "border-border bg-muted text-muted-foreground"
                          }
                        >
                          {p.realizadoFactual ? "Realizado" : "Regularizado por resumo"}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>

            {instrumentosDevidos.length > 0 && (
              <div
                role="note"
                className="animate-enter flex items-start gap-2.5 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] p-3 text-xs text-[var(--info-text)]"
                style={entrada(1)}
              >
                <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
                <p className="leading-relaxed">
                  Instrumentos continuam separados: {instrumentosDevidos.join(", ")}.
                </p>
              </div>
            )}

            <section
              aria-labelledby={`${baseId}-relato`}
              className="animate-enter space-y-3.5"
              style={entrada(2)}
            >
              <h2 id={`${baseId}-relato`} className="text-base font-semibold text-foreground">
                O que aconteceu
              </h2>

              <div className="grid gap-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor={`${baseId}-resumo`}>Resumo do período</Label>
                    <Contador atual={resumo.length} maximo={maxResumoChars} />
                  </div>
                  <Textarea
                    ref={resumoRef}
                    id={`${baseId}-resumo`}
                    rows={3}
                    maxLength={maxResumoChars}
                    required
                    aria-required="true"
                    placeholder="Ex.: conversamos por mensagem sobre rotina, escola e próximos passos."
                    value={resumo}
                    aria-invalid={Boolean(erros.resumo) || undefined}
                    aria-describedby={resumoDescricao}
                    onChange={(e) => {
                      setResumo(e.target.value);
                      if (erros.resumo) {
                        setErros((prev) => ({ ...prev, resumo: undefined }));
                      }
                    }}
                  />
                  <p id={`${baseId}-resumo-hint`} className="text-xs leading-relaxed text-muted-foreground">
                    Só o essencial para a coordenação. Evite dados sensíveis.
                  </p>
                  {erros.resumo && (
                    <p
                      id={`${baseId}-resumo-erro`}
                      role="alert"
                      className="text-xs font-medium text-[var(--danger-text)]"
                    >
                      {erros.resumo}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <Label htmlFor={`${baseId}-combinado`}>Combinado de retomada</Label>
                    <Contador atual={combinado.length} maximo={maxCombinadoChars} />
                  </div>
                  <Textarea
                    ref={combinadoRef}
                    id={`${baseId}-combinado`}
                    rows={2}
                    maxLength={maxCombinadoChars}
                    required
                    aria-required="true"
                    placeholder="Ex.: próximo encontro na quinta às 19h, com registro em até 24h."
                    value={combinado}
                    aria-invalid={Boolean(erros.combinado) || undefined}
                    aria-describedby={combinadoDescricao}
                    onChange={(e) => {
                      setCombinado(e.target.value);
                      if (erros.combinado) {
                        setErros((prev) => ({ ...prev, combinado: undefined }));
                      }
                    }}
                  />
                  <p id={`${baseId}-combinado-hint`} className="text-xs leading-relaxed text-muted-foreground">
                    Como a dupla volta ao acompanhamento.
                  </p>
                  {erros.combinado && (
                    <p
                      id={`${baseId}-combinado-erro`}
                      role="alert"
                      className="text-xs font-medium text-[var(--danger-text)]"
                    >
                      {erros.combinado}
                    </p>
                  )}
                </div>

                <details
                  className="group"
                  open={
                    quantidadeAberta ||
                    Boolean(erros.quantidade) ||
                    quantidadeTexto.trim() !== ""
                  }
                  onToggle={(e) => setQuantidadeAberta(e.currentTarget.open)}
                >
                  <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring marker:hidden sm:min-h-8">
                    <CaretDown
                      size={13}
                      aria-hidden
                      className="shrink-0 transition-transform duration-150 group-open:rotate-180"
                    />
                    <span>Informar encontros conversados (opcional)</span>
                  </summary>
                  <div className="mt-2 space-y-1.5">
                    <Label
                      htmlFor={`${baseId}-quantidade`}
                      className="text-xs font-medium text-foreground"
                    >
                      Encontros conversados
                    </Label>
                    <Input
                      ref={quantidadeRef}
                      id={`${baseId}-quantidade`}
                      type="number"
                      min={0}
                      max={selecionados.length}
                      inputMode="numeric"
                      placeholder={`0 a ${selecionados.length}`}
                      value={quantidadeTexto}
                      aria-invalid={Boolean(erros.quantidade) || undefined}
                      aria-describedby={quantidadeDescricao}
                      className="w-28"
                      onChange={(e) => {
                        setQuantidadeTexto(e.target.value);
                        if (erros.quantidade) {
                          setErros((prev) => ({ ...prev, quantidade: undefined }));
                        }
                      }}
                    />
                    <p id={`${baseId}-quantidade-hint`} className="text-xs leading-relaxed text-muted-foreground">
                      Use só se houve contato recorrente com o jovem.
                    </p>
                    {erros.quantidade && (
                      <p
                        id={`${baseId}-quantidade-erro`}
                        role="alert"
                        className="text-xs font-medium text-[var(--danger-text)]"
                      >
                        {erros.quantidade}
                      </p>
                    )}
                  </div>
                </details>
              </div>
            </section>

            <div className="sticky bottom-[calc(3.8125rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex flex-col-reverse gap-2 border-t border-border/60 bg-background/95 px-4 py-2.5 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:bg-transparent sm:px-0 sm:pt-4 sm:pb-0 sm:backdrop-blur-none">
              {onCancelarHref ? (
                <Link
                  href={onCancelarHref}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "min-h-11 w-full text-muted-foreground hover:text-foreground sm:h-9 sm:min-h-0 sm:w-auto"
                  )}
                >
                  Cancelar
                </Link>
              ) : (
                <span className="hidden sm:inline" />
              )}
              <Button
                type="button"
                className="h-12 w-full rounded-xl px-4 sm:h-9 sm:w-auto sm:rounded-lg"
                onClick={avancarEtapa}
              >
                Revisar
                <ArrowRight size={15} aria-hidden />
              </Button>
            </div>
          </div>
        </Etapa>

        <Etapa ativa={etapa === 1} direcao={direcao}>
          <div className="space-y-4">
            <h2 className="sr-only">Resumo para confirmação</h2>
            <dl className="divide-y divide-border/60 rounded-xl border border-border/70 bg-muted/20">
              <div className="px-4 py-3">
                <dt className="text-xs font-medium text-muted-foreground">
                  Passos cobertos
                </dt>
                <dd className="mt-1 flex flex-wrap items-baseline gap-2 text-sm font-medium text-foreground">
                  <span>{resumoPassosCobertos}</span>
                  <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">
                    ({pluralizar(numerosOrdenados.length, "passo", "passos")})
                  </span>
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-xs font-medium text-muted-foreground">
                  Resumo
                </dt>
                <dd className="mt-1 max-w-prose whitespace-pre-line break-words text-sm leading-relaxed text-foreground">
                  {resumo.trim()}
                </dd>
              </div>
              <div className="px-4 py-3">
                <dt className="text-xs font-medium text-muted-foreground">
                  Retomada combinada
                </dt>
                <dd className="mt-1 max-w-prose whitespace-pre-line break-words text-sm leading-relaxed text-foreground">
                  {combinado.trim()}
                </dd>
              </div>
              {quantidadeConfirmada != null && (
                <div className="px-4 py-3">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Encontros conversados
                  </dt>
                  <dd className="mt-1 font-mono text-sm tabular-nums text-foreground">
                    {pluralizar(quantidadeConfirmada, "encontro", "encontros")}
                  </dd>
                </div>
              )}
              {instrumentosDevidos.length > 0 && (
                <div className="px-4 py-3">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Instrumentos devidos
                  </dt>
                  <dd className="mt-1 text-sm text-foreground">
                    {instrumentosDevidos.join(", ")}
                  </dd>
                </div>
              )}
            </dl>

            <div
              role="note"
              className="flex items-start gap-3 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5 text-sm text-[var(--warn-text)]"
            >
              <WarningCircle size={18} aria-hidden className="mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">
                  Estes passos ficam como regularizados por resumo e não viram encontros realizados.
                </p>
                <p className="text-xs leading-relaxed">
                  A regularização já vale para a operação. O kit completo é confirmado em 72 horas sem contestação da coordenação.
                </p>
              </div>
            </div>

            {somenteLeituraDemo && (
              <p
                role="note"
                className="rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
              >
                {mensagemDemo ?? "Modo demonstração: o envio fica desabilitado neste ambiente."}
              </p>
            )}

            {estadoEnvio.status === "erro" && (
              <p
                role="alert"
                className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-text)]"
              >
                {estadoEnvio.mensagem}
              </p>
            )}

            {estadoEnvio.status === "sucesso" && (
              <p
                role="status"
                className="flex items-center gap-2 rounded-lg border border-[var(--ok-border)] bg-[var(--ok-bg)] px-3 py-2 text-xs font-medium text-[var(--ok-text)]"
              >
                <CheckCircle size={15} weight="fill" aria-hidden className="shrink-0" />
                <span>{estadoEnvio.mensagem}</span>
              </p>
            )}

            <div className="sticky bottom-[calc(3.8125rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex flex-col-reverse gap-2 border-t border-border/60 bg-background/95 px-4 py-2.5 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:items-center sm:justify-between sm:bg-transparent sm:px-0 sm:pt-4 sm:pb-0 sm:backdrop-blur-none">
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full text-muted-foreground hover:text-foreground sm:h-9 sm:min-h-0 sm:w-auto"
                disabled={enviando}
                onClick={() => irPara(0)}
              >
                <CaretLeft size={15} aria-hidden />
                Voltar e editar
              </Button>
              <Button
                type="button"
                className="h-12 w-full rounded-xl px-4 sm:h-9 sm:w-auto sm:rounded-lg"
                disabled={somenteLeituraDemo || enviando || concluido}
                onClick={confirmarEnvio}
              >
                {enviando ? "Enviando…" : "Confirmar regularização"}
              </Button>
            </div>
          </div>
        </Etapa>
      </CardContent>
    </Card>
  );
}
