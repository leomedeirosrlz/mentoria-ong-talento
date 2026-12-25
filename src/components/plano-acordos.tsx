"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpenText, CalendarDots, Check, X, CalendarPlus } from "@phosphor-icons/react";
import {
  aplicarPassoPlano,
  aplicarSessaoPlano,
  responderPlano,
  responderPlanoComRecesso,
  type DecisaoRecesso,
} from "@/lib/actions-plano";
import { diaSemanaDe } from "@/lib/ciclo";
import {
  datasDoPasso,
  diaMes,
  estadoLeituraPlano,
  listaEncontros,
  planoContestavel,
  resumoCombinado,
  rotuloSessao,
  sessoesDoEscopo,
  sugestaoPasso,
  type PlanoCombinado,
  type SugestaoPasso,
} from "@/lib/plano-combinado";
import { DURACAO_SESSAO_MIN } from "@/lib/plano-em-dia.data";
import {
  ocupadoEmChoque,
  ocupadoReservaSugestao,
  partesSP,
  type OcupadoRotulado,
} from "@/lib/sugestoes-encontro";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AcoesMenu, type AcaoMenuItem } from "@/components/acoes-menu";
import {
  SeletorDiaHora,
  ddmm,
  type SeletorSugestoes,
} from "@/components/seletor-dia-hora";
import { AceitesPlano } from "@/components/plano-em-dia-pecas";
import {
  RecessoDecisao,
  type RecessoDaFicha,
} from "@/components/recesso-dupla-card";

/** O que o card precisa do plano — a projeção mínima comum ao embed da
 *  ficha (DuplaPlano) e ao recorte do jovem (jovem_plano), compartilhada
 *  com os banners das homes em plano-combinado. */
export type { PlanoCombinado };

/** "ter 01/12 às 19:00" de um par civil — a gramática da linha e do
 *  sucesso ("Marcado pra…"). */
const rotuloPasso = (data: string, hora: string) =>
  `${diaSemanaDe(data)} ${ddmm(data)} às ${hora}`;

/** Card do plano "ficar em dia" persistido (0219 — REALIZA-459): o
 *  combinado, não a sugestão — status, versão, ritmo e os passos com as
 *  datas combinadas. A mesma peça serve a ficha (mentor/equipe) e a
 *  agenda do jovem: responder e aplicar passo passam pelas RPCs do
 *  plano, que validam lado e janela no banco.
 *
 *  482: cada passo vira uma linha "6º encontro · sugestão ter 01/12 às
 *  19:00 [Confirmar] [Outra data]" — a sugestão (data do passo + horário
 *  do histórico, 19:00 de padrão) vem pré-preenchida e "Outra data" abre
 *  o SeletorDiaHora compartilhado com o agendar (chips, nunca
 *  datetime-local); sem `sugestoes` cai no par date+time. No sucesso a
 *  própria linha vira "Marcado pra…", sem esperar o revalidate. */
export function PlanoAcordosCard({
  plano: planoProp,
  duplaId,
  podeResponder,
  podeAplicar,
  meuLado = null,
  nomes,
  realizados = [],
  recessos = [],
  sugestoes,
  reservaHero,
  combinadoHref,
  whatsappHref,
  agruparSecundarias = false,
}: {
  plano: PlanoCombinado;
  /** id da dupla pra revalidar a ficha — o jovem não tem, e não
   *  precisa: a RPC valida pelo plano. */
  duplaId?: string;
  /** mentor/jovem respondem; equipe só acompanha */
  podeResponder: boolean;
  /** aplicar passo = agendar data combinada — mentor e jovem */
  podeAplicar: boolean;
  /** Lado de quem lê (518): um aceite da dupla ativa o combinado, então
   *  "falta o seu" vs "você foi avisado" são estados diferentes. Sem ele
   *  o card não oferece responder (só lê). */
  meuLado?: "mentor" | "mentorado" | null;
  /** Primeiros nomes dos dois lados — os chips nomeiam quem respondeu
   *  e quem foi avisado. */
  nomes?: { mentor: string; mentorado: string };
  /** Números já realizados da dupla — a régua separa "feito" de
   *  "só tem data". */
  realizados?: readonly number[];
  /** Recessos no caminho do combinado (518, US3.5): na proposta a dupla
   *  pode repensar a resposta aqui — o aceite leva as decisões novas e
   *  recalcula se as datas mudarem. */
  recessos?: RecessoDaFicha[];
  /** Pacote do motor (perfil/grade/ocupados) — alimenta a sugestão da
   *  linha e os chips do "Outra data". Sem ele, date+time de step 900. */
  sugestoes?: SeletorSugestoes | null;
  /** Sugestão exposta no cartão "Agendar encontro" — enquanto visível,
   *  reserva o instante pros passos do plano (menos pro próprio nº). */
  reservaHero?: { numero: number; data: string; hora: string } | null;
  /** Rota do documento do combinado (020) — "Ler o combinado" no card */
  combinadoHref?: string;
  /** deep link wa.me com template dinâmico (518) — sem provider */
  whatsappHref?: string | null;
  /** Na Agenda do Jovem, agrupa ações secundárias (Ler o plano, Avisar por
   *  WhatsApp, Não serve pra mim) no ⋯ mantendo Confirmar data em 1 clique. */
  agruparSecundarias?: boolean;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [erroPasso, setErroPasso] = useState<{
    numero: number;
    texto: string;
  } | null>(null);
  const [editando, setEditando] = useState<number | null>(null);
  const [datas, setDatas] = useState<
    Record<number, { dia: string; hora: string }>
  >({});
  const [seletor, setSeletor] = useState<{
    numero: number;
    sessao: number;
    /** números da sessão combinada (018) — quando existe, o gesto
     *  carimba o grupo inteiro de uma vez */
    grupo?: number[];
  } | null>(null);
  const [marcados, setMarcados] = useState<
    Record<number, { data: string; hora: string }>
  >({});
  // respostas de recesso dadas nesta sessão — ganham da prop no aceite
  // (o revalidate demora um tiquinho e o gesto não pode viajar velho)
  const [decisaoLocal, setDecisaoLocal] = useState<Record<string, boolean>>(
    {}
  );
  // aceite/contestação atualizam a leitura no mesmo instante — o card não
  // espera o refresh pra sair do estado "falta responder"
  const [respostaLocal, setRespostaLocal] = useState<{
    acao: "aceitar" | "contestar";
    status?: string;
  } | null>(null);
  const [confirmandoContestacao, setConfirmandoContestacao] = useState(false);
  // na proposta a pessoa está decidindo se aceita: todas as datas à vista
  const [verTodas, setVerTodas] = useState(planoProp.status === "proposto");
  const plano = useMemo<PlanoCombinado>(() => {
    if (!respostaLocal) return planoProp;
    if (respostaLocal.acao === "contestar")
      return { ...planoProp, status: "contestado" };
    const aceites = {
      mentor:
        (planoProp.aceites?.mentor ??
          planoProp.aprovado_lado === "mentor") ||
        meuLado === "mentor",
      mentorado:
        (planoProp.aceites?.mentorado ??
          planoProp.aprovado_lado === "mentorado") ||
        meuLado === "mentorado",
    };
    return {
      ...planoProp,
      status:
        respostaLocal.status ??
        (planoProp.status === "proposto" ? "aceito" : planoProp.status),
      aprovado_lado: planoProp.aprovado_lado ?? meuLado,
      aceites,
    };
  }, [planoProp, respostaLocal, meuLado]);
  const resumo = resumoCombinado(plano, realizados);
  const aberto = resumo.aberto;
  // a data do passo cruzou o número (QA 25/11): a tag explica a ordem
  // em vez de ler como lista fora de ordem
  const adiantadoPorNumero = new Map(
    resumo.passos.map((x) => [x.numero, x.adiantado])
  );
  const aplicados = new Map(
    (plano.passos ?? []).map((p) => [p.numero, p])
  );
  // 018: os grupos de sessão combinada marcados no escopo — número →
  // números do grupo. O primeiro é a âncora, que carrega o gesto.
  const grupoPorNumero = new Map<number, number[]>();
  for (const nums of sessoesDoEscopo(plano.escopo?.passos ?? []).values())
    for (const n of nums) grupoPorNumero.set(n, nums);
  /** o grupo inteiro ainda sem data — só aí o gesto é da sessão; com um
   *  membro já marcado (não devia acontecer: a RPC carimba junto), cada
   *  pendente volta ao caminho individual */
  const grupoLivre = (g: readonly number[] | undefined): g is number[] =>
    g != null && g.every((n) => !aplicados.has(n) && !marcados[n]);
  const janela = plano.janela ?? plano.escopo?.janela ?? null;
  const hoje = sugestoes?.hoje ?? partesSP(new Date())?.data ?? "";
  // leitura 518 do plano por quem abre: proposta da equipe esperando a
  // dupla ("falta o seu"), combinado valendo sem o seu carimbo ("você
  // foi avisado") ou seguindo — um aceite ativa, nunca "faltam os dois"
  const estado = estadoLeituraPlano({
    status: plano.status,
    meuLado,
    aceites: resumo.aceites,
  });
  const nomeOutro =
    meuLado === "mentor"
      ? (nomes?.mentorado ?? "seu jovem")
      : (nomes?.mentor ?? "seu mentor");
  // 519: a contestação vale até um encontro do escopo acontecer de fato —
  // o botão some junto com a janela real em vez de prometer o que o
  // banco recusa
  const contestavel = planoContestavel(plano.escopo?.passos, realizados);
  const propostaPor =
    plano.proposto_via === "liza" ? "A Liza" : "A equipe";
  // suposição de recesso da equipe (0245): viaja no jsonb do escopo
  // (origem "proposta", ou o carimbo `assumido` nos itens sem origem) —
  // nunca em nome da dupla. A projeção mínima não declara os campos, a
  // leitura tolera as duas formas e só conta recesso visível no card
  const escopoMarcado = plano.escopo as
    | {
        assumido?: boolean;
        decisoes?: {
          recessos?: {
            cicloEventoId: string;
            usa: boolean;
            origem?: "dupla" | "proposta";
          }[];
        };
      }
    | null
    | undefined;
  const recessosVisiveis = new Set(recessos.map((r) => r.cicloEventoId));
  const assumidos = (escopoMarcado?.decisoes?.recessos ?? []).filter(
    (d) =>
      recessosVisiveis.has(d.cicloEventoId) &&
      (d.origem === "proposta" ||
        (d.origem == null && escopoMarcado?.assumido === true))
  );
  const suposicaoAceite = (() => {
    if (assumidos.length === 0) return null;
    const recTxt = assumidos.length > 1 ? "nos recessos" : "no recesso";
    const pausaN = assumidos.filter((d) => d.usa).length;
    const segueN = assumidos.length - pausaN;
    if (segueN === 0)
      return `Este plano foi montado prevendo pausa ${recTxt}. Antes de aceitar, confirmem a pausa ou escolham seguir se encontrando.`;
    if (pausaN === 0)
      return `Este plano foi montado prevendo encontros ${recTxt}. Antes de aceitar, confirmem os encontros ou escolham pausar.`;
    return `Este plano foi montado prevendo pausa em ${
      pausaN === 1 ? "um recesso" : `${pausaN} recessos`
    } e encontros ${
      segueN === 1 ? "no outro" : "nos demais"
    }. Antes de aceitar, confirmem essas escolhas ou ajustem o recesso.`;
  })();
  const statusTexto: Record<string, string> = {
    proposto: "Proposto, falta um aceite da dupla",
    aceito: "Valendo",
    ativo: "Em andamento",
    concluido: "Concluído",
    expirado: "Expirado",
    contestado: "Encerrado",
  };

  const responder = (acao: "aceitar" | "contestar") => {
    setErro(null);
    // o aceite leva só o que a pessoa repensou aqui — reenviar a resposta
    // vigente regravaria declarado_por/em no banco e roubaria a autoria
    // de quem decidiu antes (519)
    const decisoes: DecisaoRecesso[] = recessos
      .filter(
        (r) =>
          decisaoLocal[r.cicloEventoId] != null &&
          decisaoLocal[r.cicloEventoId] !== r.usa
      )
      .map((r) => ({
        cicloEventoId: r.cicloEventoId,
        usa: decisaoLocal[r.cicloEventoId]!,
      }));
    iniciar(async () => {
      const r =
        acao === "aceitar" && decisoes.length > 0 && duplaId
          ? await responderPlanoComRecesso(
              plano.id,
              acao,
              decisoes,
              duplaId
            )
          : await responderPlano(plano.id, acao, undefined, duplaId);
      if ("error" in r) {
        setErro(r.error);
        return;
      }
      setRespostaLocal({ acao, status: r.status });
      if (r.novaVersao)
        toast.success("Versão recalculada já vale.");
      else
        toast.success(
          acao === "aceitar"
            ? "Plano aceito."
            : "Plano encerrado. A equipe foi avisada."
        );
      router.refresh();
    });
  };

  // a sugestão dos outros passos pendentes reserva o instante (QA 25/11):
  // o chip marca indisponível no seletor e o Confirmar avisa em vez de
  // gravar em cima do que a tela ofereceu a outro passo
  const ocupadosSugs = (excluir: readonly number[]): OcupadoRotulado[] =>
    [...sugs.entries()]
      .filter(([n, s]) => s != null && !excluir.includes(n))
      .map(([n, s]) => ({
        inicio: `${s!.data}T${s!.hora}:00-03:00`,
        rotulo: `sugestão do ${n}º encontro`,
        rotuloArtigo: `a sugestão do ${n}º encontro`,
      }));

  // choque com os passos do próprio plano e com a agenda (QA 25/11): o
  // seletor marca o slot ocupado, mas o Confirmar direto e o par
  // date+time aceitavam o instante oferecido a outro passo sem aviso.
  // `numeros` = quem está sendo marcado (a sessão combina o grupo).
  const choquePasso = (
    numeros: readonly number[],
    data: string,
    hora: string,
    duracaoMin?: number
  ): string | null => {
    const c = ocupadoEmChoque(
      new Date(`${data}T${hora}:00-03:00`),
      [
        ...ocupadosRotulados,
        ...ocupadoReservaSugestao(
          reservaHero,
          numeros.includes(reservaHero?.numero ?? -1)
            ? reservaHero?.numero
            : null
        ),
        ...ocupadosSugs(numeros),
      ],
      duracaoMin ?? 60
    );
    if (!c) return null;
    return c.rotuloArtigo
      ? `Esse horário choca com ${c.rotuloArtigo}. Escolha outra data ou horário.`
      : "Esse horário já está ocupado. Escolha outra data ou horário.";
  };

  const aplicar = (numero: number, data: string, hora: string) => {
    setErroPasso(null);
    const choque = choquePasso([numero], data, hora, sugestoes?.duracaoMin);
    if (choque) {
      setErroPasso({ numero, texto: choque });
      return;
    }
    iniciar(async () => {
      const r = await aplicarPassoPlano(
        plano.id,
        numero,
        `${data}T${hora}:00-03:00`,
        undefined,
        undefined,
        duplaId
      );
      if ("error" in r) {
        setErroPasso({ numero, texto: r.error });
        return;
      }
      setMarcados((m) => ({ ...m, [numero]: { data, hora } }));
      setEditando(null);
      setSeletor(null);
      router.refresh();
    });
  };

  // 018: a sessão combinada é um gesto só — todos os passos do grupo
  // ganham a mesma data/hora e o mesmo sessao_id numa RPC
  const aplicarSessao = (numeros: number[], data: string, hora: string) => {
    setErroPasso(null);
    const choque = choquePasso(numeros, data, hora, DURACAO_SESSAO_MIN);
    if (choque) {
      setErroPasso({ numero: numeros[0], texto: choque });
      return;
    }
    iniciar(async () => {
      const r = await aplicarSessaoPlano(
        plano.id,
        numeros,
        `${data}T${hora}:00-03:00`,
        DURACAO_SESSAO_MIN,
        undefined,
        undefined,
        duplaId
      );
      if ("error" in r) {
        setErroPasso({ numero: numeros[0], texto: r.error });
        return;
      }
      setMarcados((m) => {
        const n = { ...m };
        for (const x of numeros) n[x] = { data, hora };
        return n;
      });
      setEditando(null);
      setSeletor(null);
      router.refresh();
    });
  };

  const aplicarOuSessao = (numero: number, data: string, hora: string) => {
    const g = grupoPorNumero.get(numero);
    if (grupoLivre(g)) aplicarSessao(g, data, hora);
    else aplicar(numero, data, hora);
  };

  // instantes já comprometidos: ocupados do motor + passos aplicados +
  // os confirmados nesta sessão (que o refresh ainda não devolveu) — um
  // passo pendente nunca reoferece um instante desses (507)
  const ocupadosBase = [
    ...(sugestoes?.ocupados.map((o) => o.inicio) ?? []),
    ...(plano.passos ?? []).map((p) => p.data_nova),
    ...Object.values(marcados).map((m) => `${m.data}T${m.hora}:00-03:00`),
  ];
  // dedup entre pendentes: percorridos na ordem da lista, cada sugestão
  // entregue entra como ocupada pro seguinte — dois passos com a mesma
  // data combinada (o clamp os iguala no min) não propõem o mesmo instante
  const sugs = new Map<number, SugestaoPasso | null>();
  {
    const sugeridos: string[] = [];
    for (const p of plano.escopo?.passos ?? []) {
      if (aplicados.has(p.numero) || marcados[p.numero]) {
        sugs.set(p.numero, null);
        continue;
      }
      const g = grupoPorNumero.get(p.numero);
      const sessao = grupoLivre(g);
      // o grupo é um instante só: a âncora carrega a sugestão de 2h, os
      // outros membros esperam por ela (sem CTA nem horário próprio)
      if (sessao && g[0] !== p.numero) {
        sugs.set(p.numero, null);
        continue;
      }
      const sug = sugestaoPasso({
        dataPasso: p.data,
        hoje,
        janela,
        perfil: sugestoes?.perfil,
        disponibilidade: sugestoes?.disponibilidade,
        ocupados: [
          ...ocupadosBase,
          ...ocupadoReservaSugestao(reservaHero, p.numero).map((o) => o.inicio),
          ...sugeridos,
        ],
        duracaoMin: sessao
          ? (p.duracao_min ?? DURACAO_SESSAO_MIN)
          : sugestoes?.duracaoMin,
      });
      sugs.set(p.numero, sug);
      if (sug) sugeridos.push(`${sug.data}T${sug.hora}:00-03:00`);
    }
  }
  // os mesmos instantes pro choque do seletor, já com o rótulo do chip
  const ocupadosRotulados: OcupadoRotulado[] = [
    ...(sugestoes?.ocupados ?? []),
    ...(plano.passos ?? []).map((p) => ({
      inicio: p.data_nova,
      rotulo: `${p.numero}º encontro`,
      rotuloArtigo: `o ${p.numero}º encontro`,
    })),
    ...Object.entries(marcados).map(([numero, m]) => ({
      inicio: `${m.data}T${m.hora}:00-03:00`,
      rotulo: `${numero}º encontro`,
      rotuloArtigo: `o ${numero}º encontro`,
    })),
  ];

  const passoSeletor = seletor
    ? (plano.escopo?.passos ?? []).find((p) => p.numero === seletor.numero)
    : null;
  const sugSeletor = passoSeletor
    ? (sugs.get(passoSeletor.numero) ?? null)
    : null;

  // os encontros já na agenda chegam rotulados ("6º encontro", "6º
  // encontro com Ana") no mesmo pacote que alimenta o seletor
  const marcadoNaAgenda = (numeros: readonly number[]) => {
    for (const o of sugestoes?.ocupados ?? []) {
      const numero = Number(/^(\d+)º encontro/.exec(o.rotulo)?.[1]);
      if (numeros.includes(numero)) return { numero, inicio: o.inicio };
    }
    return null;
  };

  const passosEscopo = plano.escopo?.passos ?? [];
  const realizadosSet = new Set(realizados);
  const indiceProximo = Math.max(
    0,
    passosEscopo.findIndex(
      (p) =>
        !realizadosSet.has(p.numero) &&
        !aplicados.has(p.numero) &&
        !marcados[p.numero]
    )
  );

  const itensSecundarios: AcaoMenuItem[] = [];
  if (agruparSecundarias) {
    if (combinadoHref) {
      itensSecundarios.push({
        id: "ler-plano",
        rotulo: "Ler o plano",
        icone: (
          <BookOpenText
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground"
          />
        ),
        onEscolher: () => router.push(combinadoHref),
      });
    }
    if (whatsappHref) {
      itensSecundarios.push({
        id: "whatsapp",
        rotulo: "Avisar por WhatsApp",
        href: whatsappHref,
      });
    }
    if (
      aberto &&
      podeResponder &&
      contestavel &&
      (estado === "proposto_staff_falta_meu" ||
        estado === "ativo_sem_minha_ciencia" ||
        estado === "ativo")
    ) {
      itensSecundarios.push({
        id: "contestar",
        rotulo: "Não serve pra mim",
        icone: (
          <X aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        ),
        onEscolher: () => setConfirmandoContestacao(true),
      });
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <span className="rounded-full bg-[var(--destaque)]/15 px-2.5 py-0.5 text-xs font-semibold">
            {statusTexto[plano.status] ?? plano.status}
          </span>
          <span className="text-xs text-muted-foreground">
            {[
              plano.versao > 1 && `versão ${plano.versao}`,
              plano.escopo?.ritmo != null &&
                (plano.escopo.ritmo === 1
                  ? "1 encontro por semana"
                  : `até ${plano.escopo.ritmo} encontros por semana`),
              janela && `de ${ddmm(janela.inicio)} a ${ddmm(janela.fim)}`,
              aberto &&
                resumo.total > 0 &&
                `${resumo.feitos} de ${resumo.total} feitos`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </div>
        {agruparSecundarias && itensSecundarios.length > 0 && (
          <AcoesMenu
            label="Ações do plano"
            itens={itensSecundarios}
            className="-mr-1 -mt-1"
          />
        )}
      </div>

      {!agruparSecundarias && (combinadoHref || whatsappHref) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {combinadoHref && (
            <Link
              href={combinadoHref}
              className="inline-flex min-h-11 items-center gap-1 rounded-sm text-xs font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <BookOpenText size={13} aria-hidden />
              Ler o plano
            </Link>
          )}
          {whatsappHref && (
            <a
              href={whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8"
            >
              Avisar por WhatsApp
            </a>
          )}
        </div>
      )}

      {/* a leitura da proposta muda por lado: quem ainda não respondeu
          vê o pedido; quem já carimbou vê que um aceite da dupla basta */}
      {estado === "proposto_staff_falta_meu" && (
        <p className="text-sm text-muted-foreground">
          {propostaPor} propôs esse plano. Um aceite da dupla põe o
          plano pra valer. O outro lado recebe o aviso.
        </p>
      )}
      {estado === "proposto_staff_falta_outro" && meuLado != null && (
        <p className="text-sm text-muted-foreground">
          Você já respondeu. Um aceite da dupla põe o plano pra
          valer.
        </p>
      )}
      {estado === "ativo_sem_minha_ciencia" && (
        <p className="text-sm text-muted-foreground">
          {nomeOutro} combinou o plano pra vocês.
          {resumo.propostoEm &&
            ` Você foi avisado em ${diaMes(resumo.propostoEm.slice(0, 10))}.`}
        </p>
      )}

      {plano.status === "proposto" && (
        <AceitesPlano
          resumo={resumo}
          mentor={nomes?.mentor ?? "Mentor"}
          jovem={nomes?.mentorado ?? "Jovem"}
        />
      )}

      <ol className="space-y-3">
        {passosEscopo.map((p, indice) => {
          const aplicado = aplicados.get(p.numero);
          const confirmado = marcados[p.numero];
          const sug = sugs.get(p.numero) ?? null;
          // 018: membro de sessão combinada carrega o rótulo do grupo;
          // a âncora (o 1º do grupo) cobre todos numa linha só com o
          // gesto "Marcar sessão"
          const grupo = grupoPorNumero.get(p.numero);
          const sessaoLivre = grupoLivre(grupo);
          const ehAncora = sessaoLivre && grupo[0] === p.numero;
          const tagSessao = grupo ? rotuloSessao(p.numero, grupo) : null;
          const durSessao = p.duracao_min ?? DURACAO_SESSAO_MIN;
          // confirmar um passo que já tem encontro marcado muda o dia dele
          // (plano_aplicar_passo): dizer antes
          const jaMarcado = marcadoNaAgenda(
            ehAncora ? grupo : [p.numero]
          );
          const mudaData =
            jaMarcado != null &&
            sug != null &&
            Date.parse(jaMarcado.inicio) !==
              Date.parse(`${sug.data}T${sug.hora}:00-03:00`);
          // o próximo passo fica à vista; o resto só a um toque. O que
          // acabou de ser marcado não some, é a confirmação do gesto
          const visivel = verTodas || indice === indiceProximo || !!confirmado;
          return (
            <li key={p.numero} hidden={!visivel} className="text-sm">
              <div className="flex flex-col items-start gap-1">
                <span className="font-medium">
                  {ehAncora
                    ? `${listaEncontros(grupo)} encontros`
                    : p.titulo
                      ? `${p.numero}º encontro · ${p.titulo}`
                      : `${p.numero}º encontro`}
                </span>
                {adiantadoPorNumero.get(p.numero) && (
                  <span className="text-xs text-muted-foreground">
                    adiantado
                  </span>
                )}
                {aplicado ? (
                  <span className="text-muted-foreground">
                    {tagSessao ? `${tagSessao} · ` : ""}marcado pra{" "}
                    {rotuloAplicado(aplicado.data_nova)}
                  </span>
                ) : confirmado ? (
                  <span
                    role="status"
                    className="inline-flex items-center gap-1 text-[var(--ok-text)]"
                  >
                    <Check size={14} weight="bold" aria-hidden />
                    {tagSessao ? `${tagSessao} · ` : ""}Marcado pra{" "}
                    {rotuloPasso(confirmado.data, confirmado.hora)}
                  </span>
                ) : sessaoLivre && !ehAncora ? (
                  <span className="text-muted-foreground">{tagSessao}</span>
                ) : (
                  <>
                    <span className="text-muted-foreground">
                      {ehAncora
                        ? `sessão de ${rotuloDuracao(durSessao)} · `
                        : tagSessao
                          ? `${tagSessao} · `
                          : ""}
                      sugestão{" "}
                      {sug ? rotuloPasso(sug.data, sug.hora) : ddmm(p.data)}
                    </span>
                    {aberto &&
                      podeAplicar &&
                      plano.status !== "proposto" &&
                      sug && (
                        <>
                        {mudaData && (
                          <p className="text-sm text-[var(--warn-text)]">
                            O {jaMarcado.numero}º encontro já está marcado para{" "}
                            {rotuloAplicado(jaMarcado.inicio)}. Se confirmar essa
                            data, ele muda de dia.
                          </p>
                        )}
                        <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Button
                            variant="outline"
                            size="lg"
                            disabled={pendente}
                            onClick={() =>
                              aplicarOuSessao(p.numero, sug.data, sug.hora)
                            }
                          >
                            <CalendarPlus aria-hidden />
                            {ehAncora ? "Marcar sessão" : "Confirmar data"}
                          </Button>
                          <Button
                            variant="ghost"
                            size="lg"
                            disabled={pendente}
                            onClick={() => {
                              setErroPasso(null);
                              if (sugestoes) {
                                setEditando(null);
                                setSeletor((s) => ({
                                  numero: p.numero,
                                  sessao: (s?.sessao ?? 0) + 1,
                                  grupo: ehAncora ? grupo : undefined,
                                }));
                              } else {
                                setDatas((d) => ({
                                  ...d,
                                  [p.numero]: d[p.numero] ?? {
                                    dia: sug.data,
                                    hora: sug.hora,
                                  },
                                }));
                                setEditando((e) =>
                                  e === p.numero ? null : p.numero
                                );
                              }
                            }}
                          >
                            <CalendarDots aria-hidden />
                            Outra data
                          </Button>
                        </span>
                        </>
                      )}
                  </>
                )}
              </div>
              {editando === p.numero && (
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <Input
                    type="date"
                    aria-label={`Outro dia do ${p.numero}º encontro`}
                    className="w-40 text-base sm:text-xs"
                    min={sug?.min}
                    max={sug?.max ?? undefined}
                    value={datas[p.numero]?.dia ?? ""}
                    onChange={(e) =>
                      setDatas((d) => ({
                        ...d,
                        [p.numero]: {
                          dia: e.target.value,
                          hora: d[p.numero]?.hora ?? "19:00",
                        },
                      }))
                    }
                  />
                  <Input
                    type="time"
                    step={900}
                    aria-label={`Outro horário do ${p.numero}º encontro`}
                    className="w-28 text-base sm:text-xs"
                    value={datas[p.numero]?.hora ?? ""}
                    onChange={(e) =>
                      setDatas((d) => ({
                        ...d,
                        [p.numero]: {
                          dia: d[p.numero]?.dia ?? "",
                          hora: e.target.value,
                        },
                      }))
                    }
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={
                      pendente ||
                      !datas[p.numero]?.dia ||
                      !datas[p.numero]?.hora
                    }
                    onClick={() => {
                      const v = datas[p.numero];
                      if (v?.dia && v?.hora)
                        aplicarOuSessao(p.numero, v.dia, v.hora);
                    }}
                  >
                    Confirmar
                  </Button>
                </div>
              )}
              {erroPasso?.numero === p.numero && (
                <p role="alert" className="mt-1 text-sm text-destructive">
                  {erroPasso.texto}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      {passosEscopo.length > 1 && (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="px-0"
          aria-expanded={verTodas}
          onClick={() => setVerTodas((v) => !v)}
        >
          {verTodas
            ? "Mostrar só o próximo"
            : `Ver todas as datas (${passosEscopo.length})`}
        </Button>
      )}

      {/* repensar o recesso antes do aceite (518, US3.5): a decisão é
          da dupla, e se a resposta nova mudar as datas o combinado
          recalcula no mesmo gesto. Quando a proposta saiu com suposição
          da equipe (0245), a frase diz o que ela considera — o aceite
          confirma ou troca, nada vale como resposta dela antes */}
      {aberto &&
        podeResponder &&
        meuLado != null &&
        duplaId &&
        recessos.length > 0 &&
        plano.status === "proposto" && (
          <div className="space-y-1.5 rounded-lg bg-muted/50 px-3.5 py-3 shadow-[var(--shadow-inset)]">
            <p className="text-xs font-semibold text-foreground">
              {recessos.length > 1
                ? "Os recessos no caminho"
                : "O recesso no caminho"}
            </p>
            {suposicaoAceite && (
              <p className="text-xs font-medium text-foreground">
                {suposicaoAceite}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              {suposicaoAceite
                ? "Se as datas mudarem, o plano recalcula junto."
                : "Podem repensar a resposta antes de aceitar. Se as datas mudarem, o plano recalcula junto."}
            </p>
            <RecessoDecisao
              duplaId={duplaId}
              recessos={recessos}
              podeDeclarar
              onDecisao={(cicloEventoId, usa) =>
                setDecisaoLocal((d) => ({ ...d, [cicloEventoId]: usa }))
              }
            />
          </div>
        )}

      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}

      {aberto && podeResponder && estado === "proposto_staff_falta_meu" && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" disabled={pendente} onClick={() => responder("aceitar")}>
            <Check aria-hidden />
            Aceitar
          </Button>
          {!agruparSecundarias && contestavel && (
            <Button
              size="sm"
              variant="outline"
              disabled={pendente}
              onClick={() => setConfirmandoContestacao(true)}
            >
              <X aria-hidden />
              Não serve pra mim
            </Button>
          )}
        </div>
      )}
      {aberto && podeResponder && estado === "ativo_sem_minha_ciencia" && (
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" disabled={pendente} onClick={() => responder("aceitar")}>
            <Check aria-hidden />
            Estou ciente
          </Button>
          {!agruparSecundarias && contestavel && (
            <Button
              size="sm"
              variant="outline"
              disabled={pendente}
              onClick={() => setConfirmandoContestacao(true)}
            >
              <X aria-hidden />
              Não serve pra mim
            </Button>
          )}
        </div>
      )}
      {!agruparSecundarias &&
        aberto &&
        podeResponder &&
        estado === "ativo" &&
        contestavel && (
        <div className="space-y-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            disabled={pendente}
            onClick={() => setConfirmandoContestacao(true)}
          >
            <X aria-hidden />
            Não serve pra mim
          </Button>
        </div>
      )}

      {/* QA 25/11: contestar encerra o plano — confirmação explícita
          antes do POST, no padrão dos diálogos do app */}
      <Dialog
        open={confirmandoContestacao}
        onOpenChange={setConfirmandoContestacao}
      >
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Encerrar este plano?</DialogTitle>
          </DialogHeader>
          <DialogDescription className="leading-relaxed">
            O plano deixa de valer e a equipe é avisada. Depois, um plano
            novo pode nascer da conversa de vocês.
          </DialogDescription>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setConfirmandoContestacao(false)}
            >
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={pendente}
              onClick={() => {
                setConfirmandoContestacao(false);
                responder("contestar");
              }}
            >
              Encerrar plano
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {seletor && passoSeletor && sugSeletor && sugestoes && (
        <SeletorDiaHora
          key={`${seletor.numero}:${seletor.sessao}`}
          aberto
          onAberto={(o) => {
            if (!o) setSeletor(null);
          }}
          numero={passoSeletor.numero}
          descricao={
            seletor.grupo
              ? `${listaEncontros(seletor.grupo)} encontros · sessão combinada de ${rotuloDuracao(passoSeletor.duracao_min ?? DURACAO_SESSAO_MIN)}`
              : `${passoSeletor.numero}º encontro · passo do plano`
          }
          rotuloConfirmar={seletor.grupo ? "Marcar sessão" : "Confirmar data"}
          inicial={{
            data: sugSeletor.data,
            hora: sugSeletor.hora,
            origem: "passo_do_plano",
          }}
          sugestoes={{
            ...sugestoes,
            duracaoMin: seletor.grupo
              ? (passoSeletor.duracao_min ?? DURACAO_SESSAO_MIN)
              : sugestoes.duracaoMin,
            datas: datasDoPasso({
              dataPasso: passoSeletor.data,
              hoje,
              janela,
              ritmo: plano.escopo?.ritmo,
              perfil: sugestoes.perfil,
              disponibilidade: sugestoes.disponibilidade,
              ocupados: ocupadosBase,
              duracaoMin: seletor.grupo
                ? (passoSeletor.duracao_min ?? DURACAO_SESSAO_MIN)
                : sugestoes.duracaoMin,
            }),
            ocupados: [
              ...ocupadosRotulados,
              ...ocupadoReservaSugestao(reservaHero, passoSeletor.numero),
              ...ocupadosSugs(seletor.grupo ?? [passoSeletor.numero]),
            ],
            janela,
          }}
          pending={pendente}
          aviso={erroPasso?.numero === passoSeletor.numero ? erroPasso.texto : null}
          onAviso={(a) =>
            setErroPasso(a ? { numero: passoSeletor.numero, texto: a } : null)
          }
          onConfirmar={(data, hora) =>
            seletor.grupo
              ? aplicarSessao(seletor.grupo, data, hora)
              : aplicar(passoSeletor.numero, data, hora)
          }
        />
      )}
    </div>
  );
}

/** "2h" / "1h30" / "45min" — a duração da sessão combinada na linha e na
 *  descrição do seletor. */
function rotuloDuracao(min: number): string {
  if (min % 60 === 0) return `${min / 60}h`;
  if (min > 60) return `${Math.floor(min / 60)}h${min % 60}`;
  return `${min}min`;
}

/** "ter 24/11 às 19:00" de um ISO aplicado — as partes civis do fuso do
 *  programa, como na linha. */
function rotuloAplicado(iso: string): string {
  const p = partesSP(new Date(iso));
  return p ? `${p.diaSemana} ${ddmm(p.data)} às ${p.horaMin}` : iso;
}
