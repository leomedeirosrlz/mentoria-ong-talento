"use client";

import { useId, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CaretLeft,
  CheckCircle,
  ClipboardText,
  Info,
  ListChecks,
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
import { cn } from "@/lib/utils";
import {
  AVISO_PRIVACIDADE_REGULARIZACAO,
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

const TITULOS_ETAPAS = [
  "1. Escolher passos",
  "2. Revisar e confirmar",
] as const;

function ehPassoElegivel(p: PassoElegivelRegularizacao): boolean {
  return !p.realizadoFactual && !p.jaRegularizado;
}

export function WizardRegularizacao({
  duplaId,
  duplaRotulo,
  turmaNome,
  passos,
  dataInicioCampanha,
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
  const baseId = useId();
  const elegiveis = useMemo(() => passos.filter(ehPassoElegivel), [passos]);
  const foraSelecao = useMemo(
    () => passos.filter((p) => !ehPassoElegivel(p)),
    [passos]
  );

  const [selecionados, setSelecionados] = useState<number[]>(() =>
    elegiveis.map((p) => p.numero)
  );
  const [quantidadeTexto, setQuantidadeTexto] = useState("");
  const [resumo, setResumo] = useState("");
  const [combinado, setCombinado] = useState("");
  const [erros, setErros] = useState<ErrosEtapa1>({});

  const { etapa, direcao, irPara, tituloEtapaRef } =
    useTrocaDeEtapa<HTMLHeadingElement>(2);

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
        className={cn("w-full", className)}
      >
        <CardHeader className="border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {duplaRotulo}
            </h2>
            <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
              {turmaNome}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-[var(--warn-border)] bg-[var(--warn-bg)] p-3.5 text-sm text-[var(--warn-text)]"
          >
            <WarningCircle size={18} aria-hidden className="mt-0.5 shrink-0" />
            <div className="space-y-1">
              <p className="font-semibold">
                Regularização por resumo indisponível para esta dupla
              </p>
              <p className="text-xs leading-relaxed">
                Houve anulação da regularização anterior
                {bloqueadoPorAnulacao.anuladaEm
                  ? ` em ${formatarDataHoraCurta(bloqueadoPorAnulacao.anuladaEm)}`
                  : ""}
                . O reenvio comum não está liberado por aqui; ajustes excepcionais passam diretamente pela coordenação.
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
                Voltar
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
        className={cn("w-full", className)}
      >
        <CardHeader className="border-b border-border/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
              {duplaRotulo}
            </h2>
            <Badge variant="outline" className="border-border bg-muted text-muted-foreground">
              {turmaNome}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Não há passos pendentes elegíveis para regularização por resumo nesta dupla.
          </p>

          {foraSelecao.length > 0 && (
            <ul className="divide-y divide-border/60 border-y border-border/60">
              {foraSelecao.map((p) => (
                <li
                  key={p.numero}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <span className="font-medium text-foreground">
                    {p.numero}º · {p.tituloGuia}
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
                Voltar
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

  function validarEtapa1(): boolean {
    const novos: ErrosEtapa1 = {};
    if (selecionados.length === 0) {
      novos.selecao = "Selecione ao menos um passo elegível para regularizar.";
    }
    const qtd = parseQuantidadeDeclarada();
    if (qtd.erro) {
      novos.quantidade = qtd.erro;
    }
    if (resumo.trim().length === 0) {
      novos.resumo = "Escreva um resumo curto das conversas antes de continuar.";
    }
    if (combinado.trim().length === 0) {
      novos.combinado = "Informe o combinado de retomada com a dupla.";
    }

    setErros(novos);
    if (Object.keys(novos).length === 0) return true;

    if (!novos.selecao && novos.quantidade) {
      quantidadeRef.current?.focus();
    } else if (!novos.selecao && novos.resumo) {
      resumoRef.current?.focus();
    } else if (!novos.selecao && novos.combinado) {
      combinadoRef.current?.focus();
    }
    return false;
  }

  function avancarEtapa() {
    if (!validarEtapa1()) return;
    irPara(1);
  }

  async function confirmarEnvio() {
    if (somenteLeituraDemo || estadoEnvio.status === "enviando") return;
    if (!validarEtapa1()) {
      irPara(0);
      return;
    }
    const { valor } = parseQuantidadeDeclarada();
    await onConfirmar({
      duplaId,
      numerosSelecionados: numerosOrdenados,
      quantidadeDeclarada: valor,
      resumo: resumo.trim(),
      combinadoRetomada: combinado.trim(),
    });
  }

  const contagemTexto = `${pluralizar(selecionados.length, "passo selecionado", "passos selecionados")} de ${pluralizar(elegiveis.length, "elegível", "elegíveis")}`;
  const quantidadeConfirmada = parseQuantidadeDeclarada().valor;
  const enviando = estadoEnvio.status === "enviando";
  const concluido = estadoEnvio.status === "sucesso";

  return (
    <Card
      data-campanha-wizard="regularizacao"
      data-wizard-etapa={etapa + 1}
      className={cn("w-full", className)}
    >
      <CardHeader className="space-y-3 border-b border-border/60">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
              {duplaRotulo}
            </h1>
            <Badge variant="secondary">{turmaNome}</Badge>
          </div>
          <span className="font-mono text-xs tabular-nums text-muted-foreground">
            Campanha desde {formatarDataCivilCurta(dataInicioCampanha)}
          </span>
        </div>

        <div className="space-y-2">
          <ol
            className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:flex-nowrap sm:gap-2"
            aria-label="Etapas"
          >
            {TITULOS_ETAPAS.map((rotulo, i) => {
              const Icone = i === 0 ? ListChecks : ClipboardText;
              const atual = i === etapa;
              const concluida = i < etapa;
              return (
                <li
                  key={rotulo}
                  className={cn("flex min-w-0 items-center gap-2", i > 0 && "sm:flex-1")}
                >
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={cn(
                        "hidden h-0.5 min-w-4 flex-1 rounded-full sm:block",
                        etapa >= i ? "bg-primary/60" : "bg-muted"
                      )}
                    />
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (i < etapa) irPara(i);
                      else if (i > etapa) avancarEtapa();
                    }}
                    aria-current={atual ? "step" : undefined}
                    className={cn(
                      "min-h-11 gap-1.5 px-1 text-xs hover:bg-transparent sm:min-h-8 sm:px-1.5",
                      atual
                        ? "font-semibold text-foreground"
                        : concluida
                          ? "text-foreground"
                          : "text-muted-foreground"
                    )}
                  >
                    <Icone size={15} weight={atual ? "fill" : "regular"} aria-hidden />
                    <span>{rotulo}</span>
                  </Button>
                </li>
              );
            })}
          </ol>
          <h2
            ref={tituloEtapaRef}
            tabIndex={-1}
            className="text-sm font-semibold text-foreground outline-none"
          >
            {TITULOS_ETAPAS[etapa]}
          </h2>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <Etapa ativa={etapa === 0} direcao={direcao}>
          <div className="space-y-5">
            <section aria-labelledby={`${baseId}-passos`} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <h3 id={`${baseId}-passos`} className="text-sm font-semibold text-foreground">
                    Passos elegíveis para regularização por resumo
                  </h3>
                  <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">
                    {contagemTexto}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={selecionarTodos}
                    className="min-h-11 sm:min-h-8"
                  >
                    Selecionar todos
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={limparSelecao}
                    className="min-h-11 sm:min-h-8"
                  >
                    Limpar
                  </Button>
                </div>
              </div>

              <ul className="divide-y divide-border/60 border-y border-border/60">
                {elegiveis.map((p) => (
                  <li key={p.numero} className="py-1">
                    <CheckboxLinha
                      checked={selecionadosSet.has(p.numero)}
                      onCheckedChange={(checked) =>
                        alternarPasso(p.numero, Boolean(checked))
                      }
                      className="py-2"
                    >
                      <span className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                        <span className="text-sm font-medium text-foreground">
                          {p.numero}º · {p.tituloGuia}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {ROTULO_SITUACAO_PASSO[p.situacao]}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        Semana sugerida {p.semanaSugerida}
                        {p.instrumentosRelacionados?.length
                          ? ` · Instrumento: ${p.instrumentosRelacionados.join(", ")}`
                          : ""}
                      </span>
                    </CheckboxLinha>
                  </li>
                ))}
              </ul>

              {erros.selecao && (
                <p role="alert" className="text-xs font-medium text-[var(--danger-text)]">
                  {erros.selecao}
                </p>
              )}

              {foraSelecao.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Passos já concluídos ou regularizados (fora da seleção)
                  </p>
                  <ul className="divide-y divide-border/60 border-y border-border/60">
                    {foraSelecao.map((p) => (
                      <li
                        key={p.numero}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                      >
                        <span className="text-foreground">
                          {p.numero}º · {p.tituloGuia}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            p.realizadoFactual
                              ? "border-[var(--ok-border)] bg-[var(--ok-bg)] text-[var(--ok-text)]"
                              : "border-border bg-muted text-muted-foreground"
                          }
                        >
                          {p.realizadoFactual
                            ? "Realizado"
                            : "Regularizado por resumo"}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {instrumentosDevidos.length > 0 && (
              <div
                role="note"
                className="flex items-start gap-2.5 rounded-xl border border-[var(--info-border)] bg-[var(--info-bg)] p-3 text-xs text-[var(--info-text)]"
              >
                <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Instrumentos continuam devidos
                  </p>
                  <p className="leading-relaxed">
                    A regularização cobre os passos escolhidos, mas não quita instrumentos. Continuam como passos próprios da dupla:{" "}
                    <span className="font-semibold">{instrumentosDevidos.join(", ")}</span>.
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-4">
              <div className="space-y-1.5">
                <Label htmlFor={`${baseId}-quantidade`}>
                  Quantidade estimada de encontros conversados (opcional)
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
                  onChange={(e) => {
                    setQuantidadeTexto(e.target.value);
                    if (erros.quantidade) {
                      setErros((prev) => ({ ...prev, quantidade: undefined }));
                    }
                  }}
                />
                <p className="text-xs text-muted-foreground">
                  Estimativa declarada opcional; a contagem exata dos passos continua sendo {selecionados.length}.
                </p>
                {erros.quantidade && (
                  <p role="alert" className="text-xs font-medium text-[var(--danger-text)]">
                    {erros.quantidade}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor={`${baseId}-resumo`}>Resumo curto do período</Label>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {resumo.length}/{maxResumoChars}
                  </span>
                </div>
                <Textarea
                  ref={resumoRef}
                  id={`${baseId}-resumo`}
                  rows={3}
                  maxLength={maxResumoChars}
                  placeholder="Descreva em poucas linhas o que foi acompanhado com o jovem neste período."
                  value={resumo}
                  aria-invalid={Boolean(erros.resumo) || undefined}
                  onChange={(e) => {
                    setResumo(e.target.value);
                    if (erros.resumo) {
                      setErros((prev) => ({ ...prev, resumo: undefined }));
                    }
                  }}
                />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {AVISO_PRIVACIDADE_REGULARIZACAO}
                </p>
                {erros.resumo && (
                  <p role="alert" className="text-xs font-medium text-[var(--danger-text)]">
                    {erros.resumo}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <Label htmlFor={`${baseId}-combinado`}>Combinado de retomada</Label>
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">
                    {combinado.length}/{maxCombinadoChars}
                  </span>
                </div>
                <Textarea
                  ref={combinadoRef}
                  id={`${baseId}-combinado`}
                  rows={2}
                  maxLength={maxCombinadoChars}
                  placeholder="Ex.: Próximo encontro combinado para quinta-feira às 19h com registro na plataforma."
                  value={combinado}
                  aria-invalid={Boolean(erros.combinado) || undefined}
                  onChange={(e) => {
                    setCombinado(e.target.value);
                    if (erros.combinado) {
                      setErros((prev) => ({ ...prev, combinado: undefined }));
                    }
                  }}
                />
                {erros.combinado && (
                  <p role="alert" className="text-xs font-medium text-[var(--danger-text)]">
                    {erros.combinado}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
              {onCancelarHref ? (
                <Link
                  href={onCancelarHref}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "h-10 w-full text-muted-foreground hover:text-foreground sm:h-9 sm:w-auto"
                  )}
                >
                  Cancelar
                </Link>
              ) : (
                <span className="hidden sm:inline" />
              )}
              <Button
                type="button"
                className="h-11 w-full rounded-xl px-4 sm:h-9 sm:w-auto sm:rounded-lg"
                onClick={avancarEtapa}
              >
                Revisar e confirmar
                <ArrowRight size={15} aria-hidden />
              </Button>
            </div>
          </div>
        </Etapa>

        <Etapa ativa={etapa === 1} direcao={direcao}>
          <div className="space-y-4">
            <dl className="divide-y divide-border/60 border-y border-border/60 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Dupla e turma</dt>
                <dd className="font-medium text-foreground">
                  {duplaRotulo} · {turmaNome}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Passos selecionados</dt>
                <dd className="font-medium text-foreground">
                  {formatarListaPassos(numerosOrdenados)}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Contagem exata</dt>
                <dd className="font-mono font-medium tabular-nums text-foreground">
                  {pluralizar(numerosOrdenados.length, "passo", "passos")}
                </dd>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">
                  Estimativa declarada
                </dt>
                <dd className="text-foreground">
                  {quantidadeConfirmada != null
                    ? pluralizar(
                        quantidadeConfirmada,
                        "encontro conversado",
                        "encontros conversados"
                      )
                    : "Não informada"}
                </dd>
              </div>
              <div className="space-y-1 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">Resumo</dt>
                <dd className="whitespace-pre-line break-words text-sm text-foreground">
                  {resumo.trim()}
                </dd>
              </div>
              <div className="space-y-1 py-2.5">
                <dt className="text-xs font-medium text-muted-foreground">
                  Combinado de retomada
                </dt>
                <dd className="whitespace-pre-line break-words text-sm text-foreground">
                  {combinado.trim()}
                </dd>
              </div>
              {instrumentosDevidos.length > 0 && (
                <div className="flex flex-wrap items-baseline justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Instrumentos que continuam devidos
                  </dt>
                  <dd className="font-medium text-foreground">
                    {instrumentosDevidos.join(", ")}
                  </dd>
                </div>
              )}
            </dl>

            <div
              role="note"
              className="space-y-1.5 border-b border-border/60 pb-3 text-xs leading-relaxed text-foreground"
            >
              <p className="font-semibold">Antes de confirmar</p>
              <p>
                1. Os passos selecionados ficam marcados como{" "}
                <span className="font-semibold">regularizado por resumo</span> e{" "}
                <span className="font-semibold">não viram encontros realizados</span>.
              </p>
              <p>
                2. O efeito operacional na fila é imediato. Quando todos os requisitos do kit completo estiverem cumpridos, a confirmação definitiva ocorre após{" "}
                <span className="font-semibold">72 horas</span> sem contestação da coordenação.
              </p>
            </div>

            {somenteLeituraDemo && (
              <p
                role="note"
                className="rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground"
              >
                {mensagemDemo ??
                  "Modo demonstração: o envio fica desabilitado neste ambiente."}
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

            <div className="flex flex-col-reverse gap-2 border-t border-border/60 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="button"
                variant="ghost"
                className="h-10 w-full text-muted-foreground hover:text-foreground sm:h-9 sm:w-auto"
                disabled={enviando}
                onClick={() => irPara(0)}
              >
                <CaretLeft size={15} aria-hidden />
                Voltar
              </Button>
              <Button
                type="button"
                className="h-11 w-full rounded-xl px-4 sm:h-9 sm:w-auto sm:rounded-lg"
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
