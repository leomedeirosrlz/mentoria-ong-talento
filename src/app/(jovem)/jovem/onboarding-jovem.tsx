"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Check,
  CircleNotch,
  EnvelopeSimple,
  HandHeart,
  Handshake,
  House,
  ListChecks,
  Signature,
  Star,
  UserCircle,
  WhatsappLogo,
  type Icon,
} from "@phosphor-icons/react";
import { concluirOnboarding } from "@/lib/actions";
import { assinarComToken } from "@/lib/actions-assinaturas";
import {
  salvarDisponibilidadeJovem,
  setContatoCompartilhado,
} from "@/lib/actions-jovem";
import { recomecarDemo } from "@/lib/demo/actions";
import { assinarTermoDemo } from "@/lib/demo/shared";
import { CampoDisponibilidade } from "@/components/campos-pessoais";
import { SignOutButton } from "@/components/signout-button";
import { PassoTermo } from "@/components/termo-vivo";
import { Button } from "@/components/ui/button";
import { Etapa, useTrocaDeEtapa } from "@/components/ui/etapa";
import { Switch } from "@/components/ui/switch";
import { formatWhatsApp } from "@/lib/ciclo";
import type { DadosCivis, Disponibilidade, JovemPerfil, Profile } from "@/lib/types";
import { Logo } from "@/components/logo";
import { LizaOnboarding } from "@/components/liza/liza-onboarding";
import {
  PassoRecursos,
  type RecursoTour,
} from "@/components/onboarding-recursos";
import { cn } from "@/lib/utils";

type Promessa = { icon: Icon; texto: string };

/** "O que esperar" do passo de boas-vindas — a promessa do programa em 3
 *  linhas: a dupla, o espaço dele aqui e a rede de segurança. */
const PROMESSA: Promessa[] = [
  {
    icon: Handshake,
    texto:
      "Um mentor ou mentora que caminha com você: encontros pra conversar sobre estudos, planos e o que você quiser construir.",
  },
  {
    icon: CalendarCheck,
    texto:
      "Sua agenda de encontros, os combinados entre vocês e os materiais de apoio do programa num lugar só.",
  },
  {
    icon: HandHeart,
    texto:
      "Um botão de ajuda sempre à mão: avisa a equipe e alguém responde quando você precisar.",
  },
];

/** O tour do passo "O que você pode fazer aqui" (REALIZA-426) — as seis
 *  superfícies do lado do jovem, cada uma com o print da tela real em
 *  public/onboarding (mesma mecânica do passo de recursos do wizard de
 *  staff; os arquivos saem do scripts/capturar-onboarding.mjs, papel
 *  mentorado). */
const TOUR: RecursoTour[] = [
  {
    icon: House,
    texto:
      "Sua página inicial: o próximo encontro, sua jornada e o que fazer agora.",
    img: "mentorado-home",
    alt: "Página inicial do mentorado com o próximo encontro, a jornada e o que fazer agora",
  },
  {
    icon: CalendarCheck,
    texto:
      "Sua agenda de encontros com o mentor: confirmar ou pedir pra trocar dia e hora.",
    img: "mentorado-agenda",
    alt: "Agenda do mentorado com os próximos encontros e o histórico",
  },
  {
    icon: Star,
    texto:
      "Avaliar como foi cada encontro: sua nota e seu comentário chegam pra equipe.",
    img: "mentorado-avaliacoes",
    alt: "A seção Suas avaliações da home do mentorado",
  },
  {
    icon: ListChecks,
    texto:
      "Seus combinados: as tarefas entre um encontro e outro, pra marcar o que já fez.",
    img: "mentorado-combinados",
    alt: "A seção Meus combinados da home do mentorado",
  },
  {
    icon: HandHeart,
    texto:
      "Pedir ajuda quando precisar: a equipe recebe na hora e responde por aqui.",
    img: "mentorado-ajuda",
    alt: "A seção Meus pedidos de ajuda da home do mentorado",
  },
  {
    icon: UserCircle,
    texto:
      "Seu perfil: sua foto, seus horários e o que você escolhe compartilhar.",
    img: "mentorado-perfil",
    alt: "Perfil do mentorado com foto, dados, disponibilidade e privacidade",
  },
];

const PASSO_TOUR = 1;
const PASSO_GRADE = 2;
/** O passo do termo tem form próprio (AssinaturaForm): o primário do rodapé
 *  fixo submete via `form` mesmo estando fora dele (REALIZA-497). */
const TERMO_FORM_ID = "ob-termo-form";

/** Wizard de primeiro acesso do mentorado (REALIZA-114; tour e Liza na
 *  REALIZA-426): boas-vindas com a Liza e a promessa do programa, o tour
 *  das telas reais, a grade de disponibilidade (o insumo que o cruzamento
 *  da agenda precisa — sem ela o mentor vê "nenhum horário em comum" em
 *  tudo), o termo de participação quando há um pendente (mesmo desenho do
 *  passo de termo do OnboardingFlow: documento, dados civis,
 *  AssinaturaForm, "Assinar depois") e a confirmação de contato com o
 *  opt-in colega↔colega. O gate mora no layout: onboarded_em null
 *  renderiza isto no lugar do shell; "Preencher depois" é permitido mas a
 *  pendência vira lembrete permanente na home até a grade existir. Mesma
 *  gramática visual do OnboardingFlow de staff (header fixo +
 *  progressbar, balão por passo com a Liza abrindo e fechando a jornada,
 *  footer fixo). */
export function OnboardingJovem({
  me,
  perfil,
  termo,
  demo,
}: {
  me: Profile;
  /** ficha mentorados do próprio jovem (view jovem_perfil) — preenche a
   *  grade, o contato e os dados civis do termo; null = ficha ainda não
   *  vinculada pela coordenação */
  perfil: JovemPerfil | null;
  /** token do termo-mentorando pendente (o jovem assina pelo próprio
   *  token, como em /assinar/[token]) — null = sem pendência: o passo
   *  não existe e o wizard fica em 4 */
  termo?: { token: string } | null;
  /** pill da DemoBar dockada no header (demo ativa) — presença também é a
   *  flag "não grava nada": o wizard demo flui igual, sem writes */
  demo?: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const tituloRef = useRef<HTMLHeadingElement>(null);
  const [termoOk, setTermoOk] = useState(false);
  const [pendingTermo, setPendingTermo] = useState(false);

  // congela o termo do mount: o layout reentrega `termo=null` depois de
  // assinar, e encolher o total no meio da sessão deixaria o step órfão
  // (sem a carinha `pronto` nem o fechamento). O token congela junto —
  // sem ele o "Voltar" pós-assinatura achava termo=null e o passo do
  // termo montava o corpo de contato com os botões mortos do termo
  const [termoIni] = useState(() => termo ?? null);
  const temTermo = termoIni != null;
  const total = temTermo ? 5 : 4;
  // wizard pelo kit (ui/etapa) — mesmo clamp derivado do staff: o total
  // pode encolher quando o layout reentrega termo=null, e o índice lido
  // não pode passar do último. A direção alimenta o slide da Etapa; o
  // foco segue no efeito próprio (scroll + título do balão)
  const { etapa: step, direcao, irPara } = useTrocaDeEtapa(total);
  // penúltimo, como no wizard de staff — o passo seguinte (contato) é o
  // fechamento
  const passoTermo = temTermo ? total - 2 : -1;
  const ehPassoTermo = step === passoTermo;
  const civis = (perfil?.dados_civis as DadosCivis | null) ?? null;

  const [grade, setGrade] = useState<Disponibilidade | null>(
    (perfil?.disponibilidade as Disponibilidade | null) ?? null
  );
  const compartilhaInicial = perfil?.contato_compartilhado ?? false;
  const [compartilha, setCompartilha] = useState(compartilhaInicial);

  // o botão do footer segue montado — foco no título do balão a cada passo,
  // mesmo padrão do OnboardingFlow e das etapas do importar-csv. O scrollTo
  // vem antes: sem ele a troca de passo só grampeia no fim do passo novo
  // quando ele é mais baixo que o scroll atual — o cartão de título
  // aparecia escondido embaixo do header fixo
  useEffect(() => {
    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduzido ? "auto" : "smooth" });
    tituloRef.current?.focus({ preventScroll: true });
  }, [step]);

  const primeiroNome =
    (me.nome_social || me.nome).trim().split(/\s+/)[0] || me.nome;
  const ultimo = step >= total - 1;
  const temWhatsapp = perfil?.whatsapp != null;
  // texto único do dd de contato — o truncate precisa do title com o valor
  // inteiro pra ler o que ficou de fora (mesmo padrão do resumo do staff)
  const whatsappTxt = perfil?.whatsapp
    ? formatWhatsApp(perfil.whatsapp)
    : "Ainda não cadastrado. A coordenação inclui";
  const emailTxt = perfil?.email ?? me.email;

  function avancar() {
    // foco fica no efeito [step] da superfície (scroll + título) — irPara
    // com alvo null marca só a direção do slide
    irPara(step + 1, null);
  }

  /** Continuar do passo da grade — grava o que estiver marcado (a RPC
   *  normaliza vazio pra null) e avança. Na demo e sem ficha não há onde
   *  gravar: o gesto só avança — o "Preencher depois" é o mesmo gesto sem
   *  salvar, igual ao "Pular etapa" do wizard de staff. */
  function salvarGrade() {
    if (demo || !perfil) {
      avancar();
      return;
    }
    start(async () => {
      try {
        const res = await salvarDisponibilidadeJovem(grade);
        if ("error" in res) {
          toast.error(res.error);
          return;
        }
        avancar();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  /** "Entrar" do último passo — persiste o opt-in se mudou e carimba o
   *  onboarding. Falha no toggle segura a conclusão: sair do wizard sem a
   *  escolha gravada prometeria uma privacidade que não aconteceu. */
  function entrar() {
    start(async () => {
      try {
        if (!demo && perfil && compartilha !== compartilhaInicial) {
          const r = await setContatoCompartilhado(compartilha);
          if (r.error) {
            toast.error(r.error);
            return;
          }
        }
        const res = await concluirOnboarding();
        if ("error" in res) {
          toast.error(res.error);
          return;
        }
        // o layout relê getMe — onboarded_em setado devolve o shell do app
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  const titulo = (() => {
    if (ehPassoTermo) return "Seu termo de participação";
    switch (step) {
      case 0:
        return `Boas-vindas ao Realiza.vc, ${primeiroNome}!`;
      case PASSO_TOUR:
        return "O que você pode fazer aqui";
      case PASSO_GRADE:
        return "Quando dá pra você?";
      default:
        return "Seu contato tá certo?";
    }
  })();

  const hint = (() => {
    if (ehPassoTermo) {
      return "É o documento que formaliza a sua participação no programa: leia, confira seus dados e assine pra começar.";
    }
    switch (step) {
      case 0:
        return "O Programa de Mentoria Social te conecta com um mentor pra caminhar junto: encontros, planos e o que você quiser construir. Em poucos passos a gente te mostra tudo e você entra.";
      case PASSO_TOUR:
        return "O essencial do app no seu dia a dia. Toque num item pra ver a tela onde ele acontece.";
      case PASSO_GRADE:
        return "Marque os dias e períodos em que costuma ter tempo livre. A agenda cruza a sua grade com a do seu mentor pra achar horários em comum.";
      default:
        return "É por esses canais que seu mentor e a coordenação falam com você. Se algo estiver errado ou faltando, avisa a equipe.";
    }
  })();

  // fechamento: quem pulou o termo sai do wizard com o lembrete de onde
  // ele fica — a pendência permanece e o card Documentos da home resolve.
  // Mesmo desenho do corpoFechamento do OnboardingFlow
  const corpoFechamento =
    ultimo && temTermo && !termoOk ? (
      <p className="max-sm:border-t max-sm:border-border max-sm:pt-4 text-sm leading-relaxed text-muted-foreground sm:rounded-2xl sm:border sm:bg-card sm:px-4 sm:py-3">
        Falta só o termo de participação: assine quando puder pelo card
        Documentos, na sua home.
      </p>
    ) : null;

  const corpo = (() => {
    // o termo tem form próprio (AssinaturaForm dentro do PassoTermo) —
    // intercepta antes do switch; na demo a gravação é simulada (cookie
    // demo_termo) e os espelhos leem como "assinado". O documento interpola
    // o que o jovem digita e o primário fica no rodapé fixo (497)
    if (ehPassoTermo && termoIni) {
      return (
        <PassoTermo
          doc="mentorando"
          civis={civis}
          dados={civis}
          acao={
            demo
              ? (fd) => assinarTermoDemo("mentorado", fd)
              : assinarComToken.bind(null, termoIni.token)
          }
          demo={!!demo}
          formId={TERMO_FORM_ID}
          onSucesso={() => {
            setTermoOk(true);
            avancar();
          }}
          onPendingChange={setPendingTermo}
        />
      );
    }
    switch (step) {
      case 0:
        return (
          <div className="space-y-2">
            <ul className="divide-y divide-border/60 border-t border-border/60 sm:space-y-2 sm:divide-y-0 sm:border-t-0">
              {PROMESSA.map((r) => (
                <li
                  key={r.texto}
                  className="flex items-center gap-3 py-3 sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:px-4"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--role-mentorado)] text-[var(--destaque-foreground)]">
                    <r.icon size={18} weight="fill" aria-hidden />
                  </span>
                  <span className="text-sm leading-snug">{r.texto}</span>
                </li>
              ))}
            </ul>
            {/* conta errada acontece (e-mail da mãe, celular compartilhado)
                — a saída precisa existir, mas quieta */}
            <SignOutButton
              icone={false}
              iconSize={13}
              label="Não é você? Sair e voltar ao login"
              className="mt-2 flex min-h-11 w-full items-center justify-center text-xs text-muted-foreground underline transition-colors hover:text-foreground"
            />
          </div>
        );
      case PASSO_TOUR:
        return (
          <PassoRecursos
            recursos={TOUR}
            acento="var(--role-mentorado)"
            acentoTexto="var(--destaque-foreground)"
          />
        );
      case PASSO_GRADE:
        return perfil ? (
          <CampoDisponibilidade value={grade} onChange={setGrade} />
        ) : (
          <p className="max-sm:border-t max-sm:border-border max-sm:pt-4 text-sm leading-relaxed text-muted-foreground sm:rounded-2xl sm:border sm:bg-card sm:px-4 sm:py-3">
            Sua ficha ainda não foi conectada à sua conta. A coordenação faz
            esse vínculo. Quando ela estiver no lugar, você conta seus
            horários em Perfil.
          </p>
        );
      default:
        return (
          <div className="space-y-4">
            {corpoFechamento}
            <dl className="divide-y divide-border/60 border-t border-border/60 sm:space-y-2 sm:divide-y-0 sm:border-t-0">
              <div className="flex items-center gap-3 py-3 sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:px-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--role-mentorado)] text-[var(--destaque-foreground)]">
                  <WhatsappLogo size={18} weight="fill" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted-foreground">Seu WhatsApp</dt>
                  <dd className="truncate text-sm font-medium" title={whatsappTxt}>
                    {whatsappTxt}
                  </dd>
                </div>
              </div>
              <div className="flex items-center gap-3 py-3 sm:rounded-2xl sm:border sm:border-border sm:bg-card sm:px-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[var(--role-mentorado)] text-[var(--destaque-foreground)]">
                  <EnvelopeSimple size={18} weight="fill" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <dt className="text-xs text-muted-foreground">Seu e-mail</dt>
                  <dd className="truncate text-sm font-medium" title={emailTxt}>
                    {emailTxt}
                  </dd>
                </div>
              </div>
            </dl>

            {/* o mesmo toggle do /jovem/perfil (0076) — opt-in colega↔colega.
                Grava só no "Entrar" e só se mudou; na demo é visual (a
                preferência da persona é fixa, como no perfil) */}
            {perfil && (
              <div className="space-y-2">
                <label className="flex items-start gap-3 border-t border-border/60 pt-4 text-sm sm:rounded-2xl sm:border sm:bg-card sm:px-4 sm:py-3">
                  <Switch
                    checked={compartilha}
                    onCheckedChange={setCompartilha}
                    disabled={pending || !temWhatsapp}
                    aria-label="Compartilhar meu WhatsApp com os colegas"
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium">
                      Compartilhar meu WhatsApp com os colegas
                    </span>{" "}
                    <span className="text-muted-foreground">
                      {temWhatsapp
                        ? "(ligado, os colegas da sua turma que têm conta na plataforma veem seu número em Pessoas; desligado, ninguém vê)"
                        : "(seu cadastro ainda não tem WhatsApp; quando ele estiver lá, ligar aqui compartilha com os colegas)"}
                    </span>
                  </span>
                </label>
                <p className="px-1 text-xs text-muted-foreground">
                  Do outro lado é igual: um colega só mostra o WhatsApp dele
                  se escolher compartilhar.
                </p>
              </div>
            )}
          </div>
        );
    }
  })();

  return (
    // clip: o slide da Etapa passa 8px da borda e o celular alargava a
    // página (e o header); clip não quebra o sticky do tour
    <div className="min-h-[100dvh] overflow-x-clip bg-background">
      {/* header fixo: voltar circular + progresso + contador (+ pill demo);
          pt safe-area tira o header de sob o notch em standalone */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-border/60 bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-xl items-center gap-3 px-4 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]">
          {/* passo 0 fora da demo não tem pra onde voltar — o espaço fica
              reservado pra progressbar não andar de lugar entre passos. Na
              demo o botão fica: é a saída "Escolher outro papel" */}
          {step === 0 && !demo ? (
            <span aria-hidden className="size-11 shrink-0 md:size-8" />
          ) : (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => {
                // demo no passo 0: voltar sai da demo e devolve a seleção de
                // papel — troca de visão sem precisar abrir a pill
                if (step === 0) {
                  start(async () => {
                    await recomecarDemo();
                  });
                  return;
                }
                irPara(step - 1, null);
              }}
              // pendingTermo trava o Voltar no meio do submit do termo —
              // sair do passo desmontava o form com a action voando
              disabled={pending || pendingTermo}
              aria-label={
                step === 0 && demo ? "Escolher outro papel" : "Voltar um passo"
              }
              title={step === 0 && demo ? "Escolher outro papel" : undefined}
              className="shrink-0 rounded-full"
            >
              {pending && step === 0 ? (
                <CircleNotch className="animate-spin" aria-hidden />
              ) : (
                <ArrowLeft aria-hidden />
              )}
            </Button>
          )}
          <div
            role="progressbar"
            aria-valuenow={step + 1}
            aria-valuemin={1}
            aria-valuemax={total}
            aria-label={`Passo ${step + 1} de ${total}`}
            className="h-1 flex-1 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full origin-left rounded-full bg-[var(--role-mentorado)] transition-transform duration-500"
              style={{ transform: `scaleX(${(step + 1) / total})` }}
            />
          </div>
          {/* aria-hidden: o progressbar já anuncia "Passo X de Y" — o
              contador cru leria o mesmo dado duas vezes (paridade staff) */}
          <span aria-hidden className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
            {step + 1}/{total}
          </span>
          {demo}
        </div>
      </header>

      {/* coluna central — pb/pt compensam header e footer fixos. O passo do
          tour com telas reais respira em desktop (balão apertado deixava o
          print ilegível); os demais passos ficam na coluna estreita de
          conversa. pt soma o safe-area-top porque o header cresce com o
          notch (57px + inset) e 80px fixos deixariam o topo do conteúdo
          embaixo dele em retrato; pl/pr idem pros lados. Mobile ancora no
          topo (justify-center deixava espaço morto sob o header e o balão
          pulava de altura a cada passo) — o centro vertical volta a partir
          de sm, mesmo desenho do OnboardingFlow de staff */}
      <main
        className={cn(
          "mx-auto flex min-h-[100dvh] w-full max-w-xl flex-col pb-32 pt-[calc(5rem+env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:justify-center sm:px-6",
          // sem transition-[max-width]: spec 028 — a largura muda seca
          // junto do slide da etapa (max-width em transição é layout por frame)
          step === PASSO_TOUR && "sm:max-w-6xl"
        )}
      >
        <Logo size="sm" className="mb-6 self-start" />
        {/* remount por passo é deliberado (FormData por passo) — a Etapa
            com key mantém o remount e traz o slide direcional */}
        <Etapa key={step} direcao={direcao}>
          <div className="flex items-end gap-3">
            {/* a Liza abre e fecha a jornada — a cauda do balão aponta pra
                ela; nos passos do meio ela sai pra não disputar o conteúdo
                (mesma regra do OnboardingFlow) */}
            {(step === 0 || ultimo) && (
              <LizaOnboarding ultimo={ultimo} />
            )}
            <div className="min-w-0 flex-1 rounded-3xl rounded-bl-md border border-border bg-card px-5 py-4 sm:max-w-xl">
              <h1
                ref={tituloRef}
                tabIndex={-1}
                className="text-xl font-semibold leading-snug outline-none"
              >
                {titulo}
              </h1>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {hint}
              </p>
            </div>
          </div>
          <div className="mt-5">{corpo}</div>
        </Etapa>
      </main>

      {/* footer fixo: "Preencher depois" no passo da grade, "Assinar
          depois" no do termo + primário. requestSubmit não se usa nos
          passos comuns — eles não têm <form>, o gesto chama a action
          direto; no termo o primário é o submit do AssinaturaForm via
          form=id, então o "Assinar" fica sempre à vista e "Assinar
          depois" segue como saída secundária (497 — paridade com o
          OnboardingFlow) */}
      <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-xl flex-col-reverse gap-2 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:flex-row sm:items-center sm:gap-3 sm:px-6">
          {step === PASSO_GRADE && perfil && (
            <Button
              type="button"
              variant="ghost"
              onClick={avancar}
              disabled={pending}
            >
              Preencher depois
            </Button>
          )}
          {ehPassoTermo && (
            <Button
              type="button"
              variant="ghost"
              onClick={avancar}
              disabled={pending || pendingTermo}
            >
              Assinar depois
            </Button>
          )}
          {/* as keys separam os dois primários: sem elas o React reaproveita
              o nó, o "Continuar" vira submit no meio do próprio clique e o
              termo é enviado vazio */}
          {ehPassoTermo ? (
            <Button
              key="assinar"
              type="submit"
              form={TERMO_FORM_ID}
              formNoValidate
              disabled={pending || pendingTermo}
              className="min-h-12 w-full font-semibold sm:min-h-11 sm:w-auto sm:flex-1"
            >
              {pendingTermo ? (
                <CircleNotch className="animate-spin" aria-hidden />
              ) : (
                <Signature aria-hidden />
              )}
              {pendingTermo ? "Assinando…" : "Assinar eletronicamente"}
            </Button>
          ) : (
            <Button
              key="continuar"
              type="button"
              onClick={() => {
                if (ultimo) entrar();
                else if (step === PASSO_GRADE) salvarGrade();
                else avancar();
              }}
              disabled={pending}
              className="min-h-12 w-full font-semibold sm:min-h-11 sm:w-auto sm:flex-1"
            >
              {pending
                ? ultimo
                  ? "Entrando…"
                  : "Salvando…"
                : ultimo
                  ? "Entrar"
                  : "Continuar"}
              {!pending &&
                (ultimo ? (
                  <Check weight="bold" aria-hidden />
                ) : (
                  <ArrowRight aria-hidden />
                ))}
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}
