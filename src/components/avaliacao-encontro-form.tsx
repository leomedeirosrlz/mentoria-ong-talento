"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  CaretDown,
  CheckCircle,
  CircleNotch,
  HandHeart,
  Lifebuoy,
  PaperPlaneRight,
  Star,
} from "@phosphor-icons/react";
import { marcaAcaoPropria } from "@/lib/acao-propria";
import { submeterAvaliacao } from "@/lib/actions-avaliacao";
import { privacidadeAvaliacao } from "@/lib/avaliacao-privacidade";
import {
  AVANCEI_AVALIACAO,
  SENTIMENTO_AVALIACAO,
  TEMAS_AVALIACAO,
  estrelasTexto,
} from "@/lib/ciclo";
import { Button } from "@/components/ui/button";
import { FadeTroca } from "@/components/ui/etapa";
import { Checkbox, CheckboxLinha } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  CtaPosResposta,
  type DestinoPosResposta,
} from "@/components/cta-pos-resposta";

const COMENTARIO_MAX = 2000;

/** Form da avaliação estrela do jovem (REALIZA-109 / D4) — schema fixo, um
 *  card por pergunta na mesma gramática do /f/[token]. Usado nos dois
 *  canais: a página pública por token (`token`) e o /jovem logado
 *  (`encontroId`). A RPC revalida tudo no banco; aqui é UX honesta —
 *  validação imediata e copy de privacidade por trilha.
 *
 *  Privacidade é feature, não rodapé: a linha "pro seu mentor só a média"
 *  é o que destrava a resposta sincera (D4). Na trilha de especialista o
 *  corte é outro — só as estrelas — e o toggle "mentor pode ler" some:
 *  renderizá-lo seria prometer um controle que o RLS não entrega. */
export function AvaliacaoEncontroForm({
  token,
  encontroId,
  trilha,
  primeiroNome,
  erroSemConexao,
  embutido = false,
  temMedia = true,
  destinoPosResposta = null,
  onEnviado,
}: {
  /** Caminho público /avaliar/<token>. */
  token?: string;
  /** Caminho logado (/jovem) — a sessão prova o vínculo. */
  encontroId?: string;
  /** 'dpp' | 'especialista' — decide o toggle de visibilidade do mentor. */
  trilha: string;
  primeiroNome?: string | null;
  /** Erro de rede sob medida do fluxo — o retroativo já gravou o encontro
   *  quando a avaliação encadeada falha. */
  erroSemConexao?: string;
  /** A dupla já tem o lote da média (≥3 respostas) — sem ele a copy não
   *  promete média que não existe (027/FR-003). */
  temMedia?: boolean;
  /** Dentro de diálogo, o título já diz o encontro e a privacidade: o cabeçalho
   *  de contexto (saudação, título, privacidade) some e a pergunta 1 vem primeiro. */
  embutido?: boolean;
  /** saída contextual do sucesso — vem do server; anônimo fica sem botão */
  destinoPosResposta?: DestinoPosResposta | null;
  /** Dispara depois do sucesso — o host de dialog usa pra fechar; o envio
   *  em si já foi gravado quando ele roda. */
  onEnviado?: (resultado: { pedirApoio: boolean }) => void;
}) {
  const [enviado, setEnviado] = useState(false);
  const [pedidoAjuda, setPedidoAjuda] = useState(false);
  const [ajudaAberta, setAjudaAberta] = useState(false);
  const [querAjuda, setQuerAjuda] = useState(false);
  const [estrelas, setEstrelas] = useState(0);
  const [erroEstrelas, setErroEstrelas] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const maisRef = useRef<HTMLDetailsElement>(null);

  // só no link público: nota e comentário sobrevivem a um reload. O pedido de
  // ajuda fica de fora, não deve ficar guardado no aparelho
  const chaveRascunho = token ? `rascunho:/avaliar/${token}` : null;
  useEffect(() => {
    if (!chaveRascunho) return;
    const t = setTimeout(() => {
      try {
        const r = JSON.parse(localStorage.getItem(chaveRascunho) ?? "null") as {
          estrelas?: number;
          comentario?: string;
        } | null;
        if (r?.estrelas) setEstrelas((atual) => atual || r.estrelas!);
        const el = formRef.current?.elements.namedItem("comentario");
        if (r?.comentario && el instanceof HTMLTextAreaElement && !el.value) {
          el.value = r.comentario;
          // o rascunho restaurado não pode voltar escondido
          el.closest("details")?.setAttribute("open", "");
        }
      } catch {
        // storage indisponível: o form segue vazio
      }
    }, 0);
    return () => clearTimeout(t);
  }, [chaveRascunho]);

  function guardar(nota: number) {
    if (!chaveRascunho) return;
    const el = formRef.current?.elements.namedItem("comentario");
    const comentario = el instanceof HTMLTextAreaElement ? el.value : "";
    try {
      localStorage.setItem(
        chaveRascunho,
        JSON.stringify({ estrelas: nota, comentario })
      );
    } catch {
      // conveniência, não requisito
    }
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (!estrelas) {
      setErroEstrelas("Escolha de 1 a 5 estrelas.");
      const campo = e.currentTarget.querySelector('[data-campo="estrelas"]');
      campo?.scrollIntoView({ block: "center" });
      campo?.querySelector("input")?.focus({ preventScroll: true });
      return;
    }
    setErroEstrelas(null);
    setErro(null);
    start(async () => {
      try {
        const r = await submeterAvaliacao({
          token,
          encontroId,
          honeypot: String(fd.get("website") ?? ""),
          estrelas,
          sentimento: String(fd.get("sentimento") ?? "") || null,
          avancei: String(fd.get("avancei") ?? "") || null,
          temas: fd.getAll("temas").map(String),
          comentario: String(fd.get("comentario") ?? "") || null,
          pedirApoio: querAjuda || fd.get("pedir_apoio") === "on",
          visivelMentor: fd.get("visivel_mentor") === "on",
        });
        if (r.error) {
          setErro(r.error);
          return;
        }
        if (chaveRascunho) {
          try {
            localStorage.removeItem(chaveRascunho);
          } catch {
            // a resposta já foi pro servidor
          }
        }
        setPedidoAjuda(!!r.pedirApoio);
        marcaAcaoPropria();
        setEnviado(true);
        onEnviado?.({ pedirApoio: !!r.pedirApoio });
      } catch {
        setErro(
          erroSemConexao ?? "Sem conexão. Confira a internet e tente de novo."
        );
      }
    });
  }

  // no diálogo, cada pergunta é separada por um fio (sem caixa dentro de caixa)
  const cartao = embutido
    ? "min-w-0 border-t border-border/60 pt-4 first:border-t-0 first:pt-0"
    : "rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5";

  const a11yEstrelas = {
    "aria-invalid": erroEstrelas ? true : undefined,
    "aria-describedby": erroEstrelas ? "aval-estrelas-erro" : undefined,
  };

  return (
    // troca de estado do kit: o painel entrante recebe o foco — o submit
    // que disparou desmonta junto com o form (centralizar = página pública
    // rolável, o envio acontece lá embaixo)
    <FadeTroca chave={enviado ? "ok" : "form"} foco centralizar>
      {enviado ? (
        <div className="rounded-xl bg-card p-6 text-center shadow-[var(--shadow-border)] outline-none sm:p-8">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-[var(--brand-lime)] text-[var(--brand-ink)]">
            {pedidoAjuda ? (
              <HandHeart size={24} weight="bold" aria-hidden />
            ) : (
              <CheckCircle size={24} weight="bold" aria-hidden />
            )}
          </div>
          <h1 className="mt-4 text-lg font-semibold">
            {pedidoAjuda ? "Pedido de ajuda enviado" : "Avaliação enviada!"}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
            {pedidoAjuda
              ? `Obrigado${primeiroNome ? `, ${primeiroNome}` : ""} por contar. A coordenação foi avisada na hora e fala com você. O combinado do programa é responder em 1 dia útil.${token && !destinoPosResposta ? " Pode fechar esta página." : ""}`
              : `Obrigado${primeiroNome ? `, ${primeiroNome}` : ""}. ${privacidadeAvaliacao(trilha, temMedia)}${destinoPosResposta ? "" : " Pode fechar esta página."}`}
          </p>
          <CtaPosResposta destino={destinoPosResposta} />
        </div>
      ) : (
        <div className="space-y-3">
          {/* card de contexto — a linha de privacidade É o argumento que
              faz o jovem responder de verdade (D4). Dentro do diálogo o
              título e a privacidade já estão no cabeçalho dele */}
          {!embutido && (
            <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-border)]">
              <div aria-hidden className="h-1.5 bg-[var(--brand-lime)]" />
              <div className="p-5 sm:p-7">
                {primeiroNome && (
                  <p className="text-sm font-medium text-[var(--ok-text)]">
                    Olá, {primeiroNome}!
                  </p>
                )}
                <h1 className="mt-1 text-xl font-semibold tracking-tight">
                  {trilha === "especialista"
                    ? "Como foi a sessão?"
                    : "Como foi o encontro?"}
                </h1>
                <p className="mt-1 text-xs text-muted-foreground">
                  1 minuto · só a nota é obrigatória
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                  {privacidadeAvaliacao(trilha, temMedia)}
                </p>
              </div>
            </div>
          )}

          <form
            ref={formRef}
            onSubmit={onSubmit}
            onChange={() => guardar(estrelas)}
            noValidate
            className="space-y-3"
          >
            {/* estrelas — radios de verdade (teclado/leitor) com o visual
                de estrela; o estado controlado pinta o preenchimento */}
            <fieldset
              data-campo="estrelas"
              className={cn(
                cartao,
                erroEstrelas && "ring-2 ring-destructive/60",
                erroEstrelas && embutido && "rounded-lg p-3 first:pt-3"
              )}
              {...a11yEstrelas}
            >
              <legend className="float-left block w-full text-[15px] font-medium leading-snug sm:text-base">
                <span className="mr-1 font-bold text-[var(--ok-text)] tabular-nums">
                  1.
                </span>
                De 1 a 5 estrelas, como foi?
              </legend>
              <div
                role="radiogroup"
                aria-label={`Nota ${trilha === "especialista" ? "da sessão" : "do encontro"} de 1 a 5 estrelas`}
                className="clear-both flex gap-1 pt-2"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <label
                    key={n}
                    className="grid size-11 cursor-pointer place-items-center rounded-lg text-muted-foreground transition-colors select-none hover:bg-muted has-checked:text-[var(--warn)] has-focus-visible:ring-3 has-focus-visible:ring-ring/50 md:size-10"
                  >
                    <input
                      type="radio"
                      name="estrelas"
                      value={n}
                      checked={estrelas === n}
                      onChange={() => {
                        // só na primeira nota: quem fechar não é contrariado
                        if (!estrelas && maisRef.current)
                          maisRef.current.open = true;
                        setEstrelas(n);
                        guardar(n);
                        setErroEstrelas(null);
                      }}
                      className="sr-only"
                      aria-label={estrelasTexto(n)}
                    />
                    <Star
                      size={26}
                      weight={n <= estrelas ? "fill" : "regular"}
                      aria-hidden
                    />
                  </label>
                ))}
              </div>
              {estrelas > 0 && (
                <p
                  aria-live="polite"
                  className="mt-1.5 text-xs text-muted-foreground"
                >
                  {estrelasTexto(estrelas)}
                </p>
              )}
              {erroEstrelas && (
                <p
                  id="aval-estrelas-erro"
                  className="mt-1.5 text-sm leading-snug text-destructive"
                >
                  {erroEstrelas}
                </p>
              )}
            </fieldset>

            {/* só a nota é obrigatória: o resto fica a um toque. <details>
                mantém os campos montados, então o FormData não muda */}
            <details ref={maisRef} className={cn("group", embutido && "border-t border-border/60")}>
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg text-[15px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-base [&::-webkit-details-marker]:hidden">
                Contar mais (opcional)
                <CaretDown
                  size={16}
                  aria-hidden
                  className="text-muted-foreground transition-transform group-open:rotate-180"
                />
              </summary>
              <div className="space-y-3 pt-2">
            {/* sentimento — escala de conforto, separada da nota de
                propósito: 3★ "desconfortável" é sinal diferente de 3★
                "bem" */}
            <fieldset className={cartao}>
              <legend className="float-left block w-full text-[15px] font-medium leading-snug sm:text-base">
                <span className="mr-1 font-bold text-[var(--ok-text)] tabular-nums">
                  2.
                </span>
                Como você se sentiu?
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  (opcional)
                </span>
              </legend>
              <div className="clear-both flex flex-wrap gap-1.5 pt-1.5">
                {SENTIMENTO_AVALIACAO.map((o) => (
                  <label
                    key={o.value}
                    className="flex h-11 cursor-pointer items-center rounded-full bg-muted px-3.5 text-sm font-medium text-muted-foreground transition-colors select-none has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 md:h-10"
                  >
                    <input
                      type="radio"
                      name="sentimento"
                      value={o.value}
                      className="sr-only"
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {/* avancei — a pergunta de resultado; os 3 valores são o CHECK
                do banco */}
            <fieldset className={cartao}>
              <legend className="float-left block w-full text-[15px] font-medium leading-snug sm:text-base">
                <span className="mr-1 font-bold text-[var(--ok-text)] tabular-nums">
                  3.
                </span>
                Você sente que avançou no que combinou?
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  (opcional)
                </span>
              </legend>
              <div className="clear-both pt-1.5">
                <div className="grid grid-cols-3 gap-1 rounded-[0.875rem] bg-muted p-1 shadow-[var(--trilho)]">
                {AVANCEI_AVALIACAO.map((o) => (
                  <label
                    key={o.value}
                    className="flex h-11 cursor-pointer items-center justify-center rounded-lg text-center text-sm font-medium text-muted-foreground transition-colors select-none has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 md:h-10"
                  >
                    <input
                      type="radio"
                      name="avancei"
                      value={o.value}
                      className="sr-only"
                    />
                    {o.label}
                  </label>
                ))}
                </div>
              </div>
            </fieldset>

            {/* temas — chips de marcar-quantas-quiser; o "outro" cobre o
                que a lista não prevê */}
            <fieldset className={cartao}>
              <legend className="float-left block w-full text-[15px] font-medium leading-snug sm:text-base">
                <span className="mr-1 font-bold text-[var(--ok-text)] tabular-nums">
                  4.
                </span>
                Sobre o que vocês conversaram?
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  (opcional · marque quantas quiser)
                </span>
              </legend>
              <div className="clear-both flex flex-wrap gap-1.5 pt-1.5">
                {TEMAS_AVALIACAO.map((o) => (
                  <label
                    key={o.value}
                    className="flex h-11 cursor-pointer items-center rounded-full bg-muted px-3.5 text-sm font-medium text-muted-foreground transition-colors select-none has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/50 md:h-10"
                  >
                    {/* chip pill: a caixa fica sr-only como o input antigo —
                        o pill inteiro é a representação (has-checked) */}
                    <Checkbox
                      name="temas"
                      value={o.value}
                      className="sr-only"
                    />
                    {o.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {/* comentário — o campo aberto; máximo igual ao da action */}
            <div className={cn("space-y-1.5", cartao)}>
              <label
                htmlFor="aval-comentario"
                className="block text-[15px] font-medium leading-snug sm:text-base"
              >
                <span className="mr-1 font-bold text-[var(--ok-text)] tabular-nums">
                  5.
                </span>
                Quer contar mais alguma coisa?
                <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                  (opcional)
                </span>
              </label>
              <Textarea
                id="aval-comentario"
                name="comentario"
                rows={3}
                maxLength={COMENTARIO_MAX}
                placeholder="Pode escrever do jeito que quiser. Só a equipe lê."
              />
              {token && (
                <p className="text-xs text-muted-foreground">
                  A nota e este texto ficam salvos neste aparelho até o envio.
                </p>
              )}
            </div>
              </div>
            </details>

            {/* toggle de visibilidade do mentor — SÓ na trilha DPP: lá a
                regra é "média por padrão, esta específica se o jovem
                liberar". Na especialista nem média existe — renderizar o
                controle seria copy desonesta */}
            {trilha === "dpp" && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-card px-4 py-3 text-sm shadow-[var(--shadow-border)] transition-colors select-none has-checked:bg-primary/5 sm:px-5">
                <Checkbox
                  name="visivel_mentor"
                  className="mt-0.5"
                />
                <span>
                  <span className="font-medium">
                    Quero que meu mentor leia esta avaliação
                  </span>{" "}
                  ·{" "}
                  {temMedia
                    ? "normalmente ele só vê a média. Marque pra mostrar esta resposta inteira a ele."
                    : "ele não lê suas avaliações; a média só aparece a partir de 3 respostas. Marque pra mostrar esta resposta inteira a ele."}
                </span>
              </label>
            )}

            {/* região estável pro leitor de tela anunciar — mesma régua do
                form público */}
            <p
              role="alert"
              className={cn(
                "rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive",
                !erro && "sr-only"
              )}
            >
              {erro}
            </p>

            {/* honeypot anti-spam — mesmo molde do /f e /t: bot preenche o
                campo invisível, o servidor finge sucesso e não grava nada */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden"
            >
              <label>
                Site
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                />
              </label>
            </div>

            {/* no celular o envio acompanha a rolagem; no modal, o recuo
                negativo encosta a faixa na borda apesar do p-4 */}
            <div
              className={cn(
                "sticky z-10 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:static md:py-0",
                embutido ? "-bottom-4 bg-popover" : "bottom-0 bg-background"
              )}
            >
            <Button
              type="submit"
              className="h-11 w-full md:h-10"
              disabled={pending}
            >
              {pending ? (
                <CircleNotch size={16} className="animate-spin" aria-hidden />
              ) : (
                <PaperPlaneRight size={16} aria-hidden />
              )}
              {pending
                ? "Enviando…"
                : querAjuda
                  ? "Enviar avaliação e pedir ajuda"
                  : "Enviar avaliação"}
            </Button>
            </div>

            {/* pedido de ajuda abaixo do submit em 2 passos calmos: evita
                clique acidental acima do polegar sem esconder o canal */}
            <div className="mt-5 border-t border-border/60 pt-4">
              {!ajudaAberta ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-muted-foreground">
                    Aconteceu algo difícil{" "}
                    {trilha === "especialista"
                      ? "nesta sessão"
                      : "neste encontro"}
                    ?
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-11 gap-1.5 text-muted-foreground hover:text-foreground md:pointer-fine:min-h-9"
                    onClick={() => setAjudaAberta(true)}
                  >
                    <Lifebuoy size={16} aria-hidden />
                    Pedir ajuda à equipe
                  </Button>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-border)]">
                  <CheckboxLinha
                    name="pedir_apoio"
                    tom="warn"
                    checked={querAjuda}
                    onCheckedChange={(v) => setQuerAjuda(!!v)}
                    className="text-sm"
                  >
                    <span className="font-medium text-foreground">
                      Preciso de ajuda da equipe
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      A coordenação e o auxiliar executivo serão avisados assim
                      que você enviar esta avaliação. Pode ser sobre qualquer
                      coisa,{" "}
                      {trilha === "especialista"
                        ? "inclusive sobre a sessão ou a especialista."
                        : "inclusive sobre o encontro ou o mentor."}
                    </span>
                  </CheckboxLinha>
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setQuerAjuda(false);
                        setAjudaAberta(false);
                      }}
                    >
                      Cancelar pedido de ajuda
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      )}
    </FadeTroca>
  );
}
