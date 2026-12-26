"use client";

/* Gramática de movimento entre etapas e estados (spec 028) — o kit inteiro
 * mora aqui pra nenhum idioma paralelo nascer nas superfícies:
 *
 *  - NAVEGAÇÃO DE ETAPA (wizard, fluxo de perguntas): <Etapa> +
 *    useTrocaDeEtapa — slide direcional curto (≤8px) via .animate-enter-x +
 *    var --dir. Avançar entra pela direita, voltar pela esquerda. O padrão é
 *    etapas montadas: a inativa leva `hidden`, então inputs não-controlados
 *    seguem no FormData e no rascunho — desmontar perderia a digitação no
 *    Voltar. Remount só onde o estado já é controlado e a superfície opta
 *    explicitamente (os onboardings remontam por FormData por passo).
 *  - TROCA DE ESTADO no mesmo lugar (form → resultado/sucesso): <FadeTroca>
 *    — crossfade ~180ms, sem direção, com o painel entrante recebendo foco.
 *  - REVELAÇÃO progressiva dentro de uma tela (não é navegação): cascata
 *    .animate-enter + --i direto no JSX — fora do escopo daqui.
 *
 *  Reduced-motion é o guard global do globals.css + o MotionConfig
 *  reducedMotion="user" do layout — nada aqui consulta media query. */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import { CaretLeft, CaretRight, type Icon } from "@phosphor-icons/react";
import { fade, T } from "@/components/motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** +1 = avançou (entra pela direita), -1 = voltou (entra pela esquerda) */
export type DirecaoEtapa = 1 | -1;

/** Alvo do foco pós-commit:
 *  - "titulo" (padrão): o heading da etapa nova — leitor de tela anuncia
 *    onde a pessoa está;
 *  - função: alvo sob medida (ex.: o campo que segurou a validação);
 *  - null: sem foco — a superfície tem contrato próprio (o /f rola e foca
 *    a seção, o onboarding rola e foca o balão). */
type AlvoFoco = "titulo" | (() => void) | null;

type ControleInvalido =
  | HTMLInputElement
  | HTMLSelectElement
  | HTMLTextAreaElement;

/** Motor da troca de etapa: índice clampado, direção do slide e a agenda
 *  de foco pós-commit (foco pedido no gesto, entregue quando a etapa alvo
 *  já saiu do `hidden` e é focável — focar no handler do clique pegaria a
 *  etapa ainda escondida). T = tipo do elemento que recebe o foco de
 *  "titulo" (heading no wizard, painel nos fluxos por fase).
 *  `direcaoInicial` vale no mount: o pai que remonta a superfície (o flow
 *  que traz o builder de volta) passa a direção da NAVEGAÇÃO dele — sem
 *  isso o remount sempre deslizaria "pra frente", até num Voltar. */
export function useTrocaDeEtapa<T extends HTMLElement = HTMLElement>(
  total: number,
  direcaoInicial: DirecaoEtapa = 1
) {
  const [etapaBruta, setEtapaBruta] = useState(0);
  const [direcao, setDirecao] = useState<DirecaoEtapa>(direcaoInicial);
  const tituloEtapaRef = useRef<T>(null);
  const focoPendente = useRef<AlvoFoco>(null);
  // controle inválido a reportar quando a etapa dele ficar visível —
  // reportValidity num passo `hidden` falha calado (controle infocável)
  const invalidoPendente = useRef<ControleInvalido | null>(null);

  // clamp em render ("adjust state"): a lista de etapas pode encolher com a
  // superfície montada (passo condicional que some) — o índice recua junto,
  // sem efeito extra
  const ultima = Math.max(0, total - 1);
  const etapa = Math.min(Math.max(0, etapaBruta), ultima);
  if (etapa !== etapaBruta) setEtapaBruta(etapa);

  function resolverPendentes() {
    const alvo = focoPendente.current;
    const invalido = invalidoPendente.current;
    if (alvo == null && invalido == null) return;
    focoPendente.current = null;
    invalidoPendente.current = null;
    if (typeof alvo === "function") alvo();
    else if (alvo === "titulo") tituloEtapaRef.current?.focus();
    // reportValidity por último: ele mesmo foca o controle — um foco depois
    // dele roubaria o anúncio do campo inválido
    invalido?.reportValidity();
  }

  // sem array de deps de propósito: roda depois de TODO commit — a agenda
  // só pode disparar quando a etapa alvo já está fora do `hidden`
  useEffect(resolverPendentes);

  /** Navega pro índice `proxima` — marca a direção do slide e agenda o foco
   *  pro commit seguinte. Destino clampado aos limites; ir pro índice em que
   *  já está resolve o pendente na hora (não há commit novo pra efeito). */
  function irPara(proxima: number, alvo: AlvoFoco = "titulo") {
    focoPendente.current = alvo;
    const destino = Math.min(Math.max(0, proxima), ultima);
    if (destino === etapa) {
      resolverPendentes();
      return;
    }
    setDirecao(destino > etapa ? 1 : -1);
    setEtapaBruta(destino);
  }

  /** Volta ao início sem agenda de foco — reabrir a superfície (ou restaurar
   *  um rascunho) recomeça em direção de avanço. */
  function reiniciar(proxima = 0) {
    focoPendente.current = null;
    invalidoPendente.current = null;
    setDirecao(1);
    setEtapaBruta(proxima);
  }

  /** Troca de "fase" dirigida por dado (importadores, cronograma — não há
   *  índice de etapa): marca só a direção do slide + o foco pro commit que
   *  já vem a seguir no mesmo gesto. */
  function assinalar(dir: DirecaoEtapa, alvo: AlvoFoco = "titulo") {
    focoPendente.current = alvo;
    setDirecao(dir);
  }

  /** O controle inválido mora numa etapa escondida: marca ANTES de irPara —
   *  o reportValidity sai depois do commit que tirou o `hidden`. */
  function marcarInvalido(controle: ControleInvalido) {
    invalidoPendente.current = controle;
  }

  return {
    etapa,
    direcao,
    irPara,
    reiniciar,
    assinalar,
    marcarInvalido,
    tituloEtapaRef,
  };
}

/** Painel de uma etapa — o único lugar onde o idioma `hidden` +
 *  .animate-enter-x + --dir é escrito. Modo montado: a superfície renderiza
 *  todas as etapas e alterna `ativa` (a inativa sai da ordem de tab e da
 *  árvore de acessibilidade, mas os inputs seguem no FormData). Modo
 *  remount: a superfície renderiza só a etapa ativa (key pelo id da etapa)
 *  — mesma assinatura de movimento, opt-in explícito pra estado controlado. */
export function Etapa({
  ativa = true,
  direcao,
  as = "div",
  className,
  style,
  ref,
  children,
  ...rest
}: Omit<ComponentPropsWithoutRef<"div">, "hidden" | "ref"> & {
  /** false = a etapa segue montada sob `hidden` */
  ativa?: boolean;
  direcao: DirecaoEtapa;
  /** `section` no wizard por seções (022/144) — preserva o landmark e o
   *  seletor de contrato; o resto continua div. */
  as?: "div" | "section";
  ref?: Ref<HTMLDivElement>;
}) {
  const Tag = as as "div";
  return (
    <Tag
      ref={ref}
      hidden={!ativa}
      className={cn("animate-enter-x", className)}
      style={{ ...style, "--dir": `${direcao * 8}px` } as CSSProperties}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Crossfade pra troca de estado no mesmo lugar — form vira resultado,
 *  carregando vira conteúdo. É a camada "estado" da gramática: navegação
 *  de etapa é a <Etapa> direcional, não isso aqui.
 *
 *  `foco`: o painel entrante recebe focus() depois do primeiro mount (a
 *  pintura inicial não é troca). Quem dispara a troca (o submit) costuma
 *  desmontar junto — sem isso o foco caía no <body>, órfão. Um boolean
 *  calculado (`foco={fase !== "form"}`) exclui painéis com foco próprio
 *  (um campo com autoFocus dentro). `centralizar` rola o painel pro centro
 *  antes — páginas roláveis onde o submit acontece lá embaixo. */
export function FadeTroca({
  chave,
  foco = false,
  centralizar = false,
  className,
  children,
}: {
  chave: string | number;
  foco?: boolean;
  centralizar?: boolean;
  className?: string;
  children: ReactNode;
}) {
  // com mode="wait" o painel entrante monta só DEPOIS do exit do anterior
  // — um efeito por [chave] dispararia com o ref ainda no painel que sai
  // (e o foco morreria com ele no unmount). O ref callback dispara quando
  // o nó entrante existe de verdade; `visto` distingue a 1ª pintura (que
  // não é troca) da montagem pós-exit.
  const visto = useRef(chave);
  const painelRef = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) return;
      if (foco && visto.current !== chave) {
        if (centralizar) el.scrollIntoView({ block: "center" });
        el.focus({ preventScroll: centralizar });
      }
      visto.current = chave;
    },
    [chave, foco, centralizar]
  );

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={chave}
        ref={painelRef}
        {...fade}
        transition={T.enter}
        tabIndex={foco ? -1 : undefined}
        className={cn(foco && "outline-none", className)}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Um passo do WizardPassos — `conteudo` fica montado o tempo todo (o passo
 *  inativo leva `hidden`, então os inputs seguem no FormData e nos
 *  defaults; desmontar perderia os valores não-controlados). */
export type PassoWizard = {
  /** título completo da seção — aparece no heading "Passo N de M · título" */
  titulo: string;
  /** rótulo curto opcional sob a bolinha no stepper; omitido deriva do título */
  rotuloCurto?: string;
  /** símbolo da seção no stepper */
  icone: Icon;
  conteudo: ReactNode;
};

/** Deriva rótulo curto legível sob a bolinha de categoria sem abreviar feio. */
function rotuloCurtoDoPasso(titulo: string, custom?: string): string {
  if (custom?.trim()) return custom.trim();
  const limpo = titulo.replace(/\s*\([^)]*\)/g, "").trim();
  const primeira = limpo.split(/\s+/)[0] ?? limpo;
  if (primeira.toLowerCase() === "onde") return "Origem";
  if (primeira.toLowerCase() === "ficha") return "Mentor";
  // no celular estas não cabem sob a bolinha e saíam cortadas; o nome
  // completo está logo abaixo, em "Passo N de M"
  if (primeira.toLowerCase() === "identificação") return "Dados";
  if (primeira.toLowerCase() === "disponibilidade") return "Horários";
  return primeira;
}

/** Wizard de etapas pros overlays de cadastro/edição — stepper de bolinhas
 *  rotuladas por categoria + barra de progresso linear + heading "Passo N de M · título":
 *  cada bolinha navega direto (trás livre, pra frente com a etapa atual válida),
 *  aponta visualmente etapa com campo obrigatório pendente, todos os passos ficam
 *  montados (`hidden` nos inativos) e o rodapé sticky em 1 linha mantém
 *  Voltar/Salvar/Avançar sempre alcançáveis (inclusive com teclado aberto). */
export function WizardPassos({
  passos,
  pending,
  submitLabel,
  pendingLabel = "Salvando…",
  saveAnywhere = false,
  onDirtyChange,
  onSubmit,
}: {
  passos: PassoWizard[];
  pending: boolean;
  submitLabel: string;
  pendingLabel?: string;
  /** permite salvar de qualquer etapa — o FormData viaja inteiro porque nada
   *  desmonta, e todasEtapasValidas() valida todas as etapas antes de enviar. */
  saveAnywhere?: boolean;
  /** avisa o host quando o usuário alterou algum campo (guarda anti-perda de rascunho) */
  onDirtyChange?: (dirty: boolean) => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const { etapa, direcao, irPara, marcarInvalido, tituloEtapaRef } =
    useTrocaDeEtapa<HTMLHeadingElement>(passos.length);
  const passosRef = useRef<(HTMLDivElement | null)[]>([]);
  const stepBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const dirtyRef = useRef(false);
  const [errosEtapas, setErrosEtapas] = useState<number[]>([]);
  const [mensagemErro, setMensagemErro] = useState<string | null>(null);
  const ultima = passos.length - 1;

  // mantém a bolinha da etapa ativa sempre visível no trilho horizontal mobile
  useEffect(() => {
    stepBtnRefs.current[etapa]?.scrollIntoView?.({
      inline: "center",
      block: "nearest",
    });
  }, [etapa]);

  /** Primeiro controle inválido da etapa — input `required` num passo
   *  `hidden` falha calado no Chrome (controle infocável), então quem chama
   *  decide: reportar na hora (etapa visível) ou navegar primeiro. */
  function primeiroInvalido(
    passo: HTMLDivElement | null | undefined
  ): ControleInvalido | null {
    if (!passo) return null;
    for (const c of passo.querySelectorAll("input, select, textarea")) {
      if (
        (c instanceof HTMLInputElement ||
          c instanceof HTMLSelectElement ||
          c instanceof HTMLTextAreaElement) &&
        !c.checkValidity()
      ) {
        return c;
      }
    }
    return null;
  }

  function marcarErroNaEtapa(indice: number) {
    setErrosEtapas((prev) =>
      prev.includes(indice) ? prev : [...prev, indice]
    );
    const titulo = passos[indice]?.titulo ?? `Etapa ${indice + 1}`;
    setMensagemErro(
      `Preencha os campos obrigatórios em ${titulo} para continuar.`
    );
  }

  function limparErroDaEtapa(indice: number) {
    setErrosEtapas((prev) => {
      if (!prev.includes(indice)) return prev;
      const prox = prev.filter((x) => x !== indice);
      if (prox.length === 0) setMensagemErro(null);
      return prox;
    });
  }

  /** Os campos do passo visível precisam valer antes de avançar — a
   *  checagem roda com o campo ainda visível pro reportValidity aparecer. */
  function passoValido(): boolean {
    const c = primeiroInvalido(passosRef.current[etapa]);
    if (!c) {
      limparErroDaEtapa(etapa);
      return true;
    }
    marcarErroNaEtapa(etapa);
    c.reportValidity();
    return false;
  }

  /** O save cobre TODAS as etapas, não só a atual — pode vir de qualquer
   *  uma (saveAnywhere) e a barra de etapas pula sem checar o meio. Ao
   *  achar um inválido escondido, marca todas as etapas inválidas, vai até
   *  a primeira e reporta lá. */
  function todasEtapasValidas(): boolean {
    const invalidas: { idx: number; ctrl: ControleInvalido }[] = [];
    for (let i = 0; i < passos.length; i++) {
      const c = primeiroInvalido(passosRef.current[i]);
      if (c) invalidas.push({ idx: i, ctrl: c });
    }
    if (invalidas.length === 0) {
      setErrosEtapas([]);
      setMensagemErro(null);
      return true;
    }
    setErrosEtapas(invalidas.map((x) => x.idx));
    const primeira = invalidas[0];
    const titulo = passos[primeira.idx]?.titulo ?? `Etapa ${primeira.idx + 1}`;
    setMensagemErro(
      `Preencha os campos obrigatórios em ${titulo} para salvar.`
    );
    if (primeira.idx === etapa) {
      primeira.ctrl.reportValidity();
      return false;
    }
    marcarInvalido(primeira.ctrl);
    irPara(primeira.idx);
    return false;
  }

  function avancar() {
    if (!passoValido()) return;
    irPara(etapa + 1);
  }

  /** Barra de etapas: pra trás é livre; pra frente a etapa atual tem que
   *  valer (o que faltar no meio o save cobra na validação inteira). */
  function pularPara(i: number) {
    if (i === etapa) return;
    if (i > etapa && !passoValido()) return;
    irPara(i);
  }

  function marcarSujo() {
    if (!dirtyRef.current) {
      dirtyRef.current = true;
      onDirtyChange?.(true);
    }
    if (errosEtapas.includes(etapa) && !primeiroInvalido(passosRef.current[etapa])) {
      limparErroDaEtapa(etapa);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // submit sem botão marcado (Enter implícito, requestSubmit) antes do
    // último passo avança; o clique no Salvar grava de qualquer etapa —
    // o FormData sempre tem tudo porque os passos seguem montados
    const sub = (e.nativeEvent as SubmitEvent).submitter;
    const salvar =
      sub instanceof HTMLElement && sub.hasAttribute("data-salvar");
    if (etapa < ultima && !salvar) {
      avancar();
      return;
    }
    if (!todasEtapasValidas()) return;
    onSubmit(e);
  }

  function onEnterKey(e: KeyboardEvent<HTMLFormElement>) {
    // Enter num input avança etapa; botões/links/textareas não entram e o
    // Enter próprio do TagInput já vem preventDefault — respeitar
    if (
      e.key !== "Enter" ||
      e.defaultPrevented ||
      etapa >= ultima ||
      !(e.target instanceof HTMLInputElement) ||
      e.target.type === "hidden" ||
      e.target.type === "file"
    ) {
      return;
    }
    e.preventDefault();
    avancar();
  }

  const fracao = passos.length > 0 ? (etapa + 1) / passos.length : 1;

  return (
    <form
      onSubmit={handleSubmit}
      onKeyDown={onEnterKey}
      onInput={marcarSujo}
      onChange={marcarSujo}
      className="space-y-4"
    >
      {/* cabeçalho do wizard — bolinhas de categorias clicáveis com ícone +
          rótulo curto legível no mobile, estado atual destacado e indicador de
          erro na etapa com campo obrigatório pendente */}
      <div className="space-y-2.5">
        <ol
          className="-mx-1.5 flex items-start overflow-x-auto px-1.5 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          aria-label="Etapas"
        >
          {passos.map((p, i) => {
            const Icone = p.icone;
            const atual = i === etapa;
            const temErro = errosEtapas.includes(i);
            const curto = rotuloCurtoDoPasso(p.titulo, p.rotuloCurto);
            return (
              <li
                key={p.titulo}
                className={cn(
                  "flex shrink-0 items-start",
                  i > 0 && "sm:min-w-0 sm:flex-1"
                )}
              >
                {i > 0 && (
                  <span
                    aria-hidden
                    className={cn(
                      // alinha o conector no centro vertical da bolinha (mt-4 = 16px)
                      "mt-4 h-0.5 w-3 shrink-0 rounded-full transition-colors sm:w-auto sm:min-w-2 sm:flex-1",
                      i <= etapa ? "bg-primary/60" : "bg-muted"
                    )}
                  />
                )}
                <button
                  ref={(el) => {
                    stepBtnRefs.current[i] = el;
                  }}
                  type="button"
                  onClick={() => pularPara(i)}
                  aria-current={atual ? "step" : undefined}
                  aria-invalid={temErro || undefined}
                  aria-label={`Etapa ${i + 1} de ${passos.length}: ${p.titulo}${temErro ? ", contém campo obrigatório" : ""}`}
                  title={p.titulo}
                  // alvo mínimo >=44px em largura e altura; slot fixo de 76px
                  // no mobile impede colisão de rótulos em wizards com 6-7 passos
                  className="group flex min-h-11 w-[76px] shrink-0 flex-col items-center gap-1 rounded-lg px-1 py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:w-auto sm:min-w-14"
                >
                  <span
                    className={cn(
                      "relative grid size-8 place-items-center rounded-full transition-[color,background-color,transform] group-hover:scale-105",
                      temErro
                        ? "bg-[var(--danger-bg)] text-[var(--danger-text)] ring-2 ring-[var(--danger)]"
                        : atual
                          ? "bg-primary text-primary-foreground ring-2 ring-primary/30"
                          : i < etapa
                            ? "bg-primary/25 text-foreground group-hover:bg-primary/40"
                            : "bg-muted text-muted-foreground group-hover:bg-muted-foreground/25"
                    )}
                  >
                    <Icone
                      size={16}
                      weight={atual ? "fill" : "regular"}
                      aria-hidden
                    />
                    {temErro && (
                      <span
                        aria-hidden
                        className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-[var(--danger)] ring-2 ring-popover"
                      />
                    )}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "max-w-[72px] truncate text-[11px] leading-tight",
                      temErro
                        ? "font-semibold text-[var(--danger-text)]"
                        : atual
                          ? "font-semibold text-foreground"
                          : "text-muted-foreground"
                    )}
                  >
                    {curto}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3
              ref={tituloEtapaRef}
              tabIndex={-1}
              className="text-sm font-semibold outline-none"
            >
              Passo {etapa + 1} de {passos.length} · {passos[etapa]?.titulo}
            </h3>
          </div>
          <div
            aria-hidden
            className="h-1 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full origin-left rounded-full bg-primary transition-transform duration-150 ease-snappy"
              style={{ transform: `scaleX(${fracao})` }}
            />
          </div>
        </div>

        {mensagemErro && (
          <p
            role="alert"
            className="rounded-lg border border-[var(--danger-border)] bg-[var(--danger-bg)] px-3 py-2 text-xs font-medium text-[var(--danger-text)]"
          >
            {mensagemErro}
          </p>
        )}
      </div>

      {passos.map((p, i) => (
        <Etapa
          key={p.titulo}
          ativa={i === etapa}
          direcao={direcao}
          ref={(el) => {
            passosRef.current[i] = el;
          }}
        >
          <div className="space-y-4">{p.conteudo}</div>
        </Etapa>
      ))}

      {/* rodapé sticky em 1 linha compacta (~64px): mantém Voltar, Salvar e
          Avançar sempre alcançáveis sem empilhar 3 linhas sob o teclado virtual
          (390x420) e sem flex-1 em coluna esmagando a altura do botão.
          Avançar e Salvar seguem montados o tempo todo (`hidden` alterna) pra
          evitar submit acidental na transição pro último passo. */}
      <div
        data-slot="dialog-footer"
        data-sticky=""
        className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-row items-center gap-2 border-t border-border/60 bg-popover px-4 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3"
      >
        {etapa > 0 && (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 shrink-0 px-3 text-sm md:pointer-fine:min-h-9"
            onClick={() => irPara(etapa - 1)}
          >
            <CaretLeft aria-hidden /> Voltar
          </Button>
        )}
        <Button
          type="submit"
          formNoValidate
          data-salvar
          className={cn(
            "min-h-11 px-3 text-sm md:pointer-fine:min-h-9",
            etapa >= ultima ? "flex-1" : "shrink-0"
          )}
          variant={etapa >= ultima ? "default" : "outline"}
          hidden={etapa < ultima && !saveAnywhere}
          disabled={pending}
        >
          {pending ? pendingLabel : submitLabel}
        </Button>
        <Button
          type="button"
          className="min-h-11 flex-1 px-3 text-sm md:pointer-fine:min-h-9"
          hidden={etapa >= ultima}
          onClick={avancar}
        >
          Avançar <CaretRight aria-hidden />
        </Button>
      </div>
    </form>
  );
}
