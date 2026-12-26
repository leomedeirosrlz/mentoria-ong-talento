import type { Metadata } from "next";
import {
  CalendarBlank,
  CalendarPlus,
  CaretDown,
  ClockCounterClockwise,
  SunHorizon,
  WhatsappLogo,
} from "@phosphor-icons/react/dist/ssr";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Avatar } from "@/components/avatar";
import {
  type AvaliacaoFeita,
  type AvaliacaoPendente,
} from "@/components/jovem-avaliacoes";
import {
  JovemParaFazer,
  type EncontroCtx,
} from "@/components/jovem-para-fazer";
import { EncontroLinha } from "@/components/jovem-encontro-linha";
import { GuiaAoChegar } from "@/components/guia-liza";
import { JovemAgendarDialog } from "@/components/jovem-agendar-dialog";
import { JovemAgendarSugestao } from "@/components/jovem-agendar-sugestao";
import { JovemRetroativoDialog } from "@/components/jovem-retroativo-dialog";
import { PedidoJovemMesa } from "@/components/jovem-pedido-item";
import {
  JovemEspSlots,
  PedirEspecialistaDialog,
} from "@/components/pedir-especialista-dialog";
import { JovemHistorico } from "@/components/jovem-historico";
import {
  avaliacoesPendentesPorSessao,
  formatDate,
  formatMesAnoLongo,
  maxEncontros,
  numerosRegularizadosDaDupla,
  passoEsp,
  rotuloPasso,
  toDateStr,
  waLink,
} from "@/lib/ciclo";
import {
  efetivoDe,
  pedidoAbertoComEsp,
  resumoPedidoJovem,
} from "@/lib/jovem-especialista";
import { avatarPublicUrl } from "@/lib/avatar";
import {
  getJovemContatos,
  getJovemDuplas,
  getJovemEncontros,
  getJovemJornada,
  getJovemPedidosEspecialista,
  getJovemPerfil,
  getJovemPlano,
  getJovemRecessos,
} from "@/lib/queries-jovem";
import { datasOficiaisDe } from "@/lib/jornada";
import { derivarPendencias } from "@/lib/pendencias-jovem";
import {
  ocupadosDoJovem,
  sugestoesEncontroDaDupla,
} from "@/lib/sugestoes-encontro-server";
import { getSlotsLivres } from "@/lib/queries-especialista";
import { getMe } from "@/lib/queries";
import { getJovemAvaliacoes } from "@/lib/queries-avaliacao";
import type { JovemEncontro } from "@/lib/queries-jovem";
import { combinadoDoJovem } from "@/lib/plano-combinado";
import { encontrosPrevistos } from "@/lib/proximo-encontro";
import { mostrarCombinarPlanoJovem } from "@/lib/plano-gate-jovem";
import { carregarRoteirosDaDupla } from "@/lib/plano-roteiros-servico";
import { PlanoAcordosCard } from "@/components/plano-acordos";
import { CombinarPlano } from "@/components/combinar-plano";
import { RoteirosPlano } from "@/components/roteiros-plano";
import { RecessoDecisao } from "@/components/recesso-dupla-card";
import type { Disponibilidade, DuplaRegularizacao } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Agenda" };

/** Agenda do jovem (REALIZA-108 + 110) — a agenda DELE: os encontros das
 *  duplas dele, lidos por projeção explícita (RLS escopa; registros/notas
 *  do mentor nunca entram). A agenda livre é o D3: agendar/remarcar DPP e
 *  desmarcar/"não aconteceu" em qualquer trilha passam pelas RPCs definer
 *  da 0072 — nenhum write do jovem é policy. */

export default async function JovemAgenda() {
  const [
    encontros,
    avaliacoes,
    me,
    duplas,
    contatos,
    pedidosEsp,
    perfil,
    jornada,
    recessosJovem,
    planoJovem,
  ] = await Promise.all([
    getJovemEncontros(),
    getJovemAvaliacoes(),
    getMe(),
    getJovemDuplas(),
    getJovemContatos(),
    getJovemPedidosEspecialista(),
    getJovemPerfil(),
    // além dos passos vencidos do retroativo (0208), a RPC é a auto-cura
    // da jornada — chamar na visita já dispara a emissão devida (0123)
    getJovemJornada().catch(() => null),
    getJovemRecessos(),
    getJovemPlano().catch(() => null),
  ]);
  const agora = new Date().getTime();
  const primeiroNome = (me?.nome_social || me?.nome || "").split(" ")[0];

  // avaliação estrela (0071) por encontro — a linha realizado mostra a
  // estrela já dada ("Ver resposta"); a que falta é pendência da seção
  // "Precisa de você". A trilha vem da view jovem_duplas — a tabela
  // `duplas` não é legível pro papel mentorado.
  const trilhaPorDupla = new Map(duplas.map((d) => [d.id, d.trilha ?? "dpp"]));
  const ativaPorDupla = new Map(duplas.map((d) => [d.id, d.status === "ativa"]));
  const avalPorEncontro = new Map(avaliacoes.map((a) => [a.encontro_id, a]));
  const encPorId = new Map(encontros.map((e) => [e.id, e]));
  // a avaliação é da SESSÃO (018): a linha de um encontro coberto mostra
  // a resposta da âncora — a estrela vale pelo grupo, não pela row
  const avalDaSessao = new Map<string, (typeof avaliacoes)[number]>();
  const avalPorNumeroCoberto = new Map<string, (typeof avaliacoes)[number]>();
  for (const a of avaliacoes) {
    const enc = encPorId.get(a.encontro_id);
    if (enc?.sessao_id)
      avalDaSessao.set(`${enc.dupla_id}:${enc.sessao_id}`, a);
    for (const n of a.cobertura ?? [])
      avalPorNumeroCoberto.set(`${a.dupla_id}:${n}`, a);
  }
  const avalDe = (e: JovemEncontro): AvaliacaoFeita | null => {
    if (e.status !== "realizado") return null;
    const a =
      avalPorEncontro.get(e.id) ??
      (e.sessao_id
        ? avalDaSessao.get(`${e.dupla_id}:${e.sessao_id}`)
        : undefined) ??
      avalPorNumeroCoberto.get(`${e.dupla_id}:${e.numero}`);
    return a
      ? { ...a, trilha: trilhaPorDupla.get(a.dupla_id) ?? "dpp" }
      : null;
  };

  // CTA "Agendar encontro" — só a dupla DPP ativa entra (a RPC recusa a
  // trilha especialista). Os números livres são os sem row ainda: o Select
  // lista só o nº (a data oficial não é legível pro papel mentorado — a
  // RLS filtra o calendário a vazio); a RPC mede o teto real contra o
  // cronograma da dupla.
  const duplaDpp =
    duplas.find((d) => d.status === "ativa" && d.trilha !== "especialista") ??
    null;
  const ocupados = new Set(
    encontros.filter((e) => e.dupla_id === duplaDpp?.id).map((e) => e.numero)
  );
  // A view do jovem ainda não projeta a regularização em todas as bases;
  // quando a frente de dados a entrega, o leitor já aplica o mesmo overlay
  // sem transformar o passo em realizado nem oferecê-lo de novo no CTA.
  const regularizacaoDpp =
    (duplaDpp as (typeof duplaDpp & {
      regularizacao?: DuplaRegularizacao | null;
    }) | null)?.regularizacao ?? null;
  const passosDpp = Array.from({ length: maxEncontros("dpp") }, (_, i) => i + 1);
  const regularizadosDpp = numerosRegularizadosDaDupla(
    { regularizacao: regularizacaoDpp },
    passosDpp
  );
  const numerosLivres = duplaDpp
    ? passosDpp
        .filter((n) => !ocupados.has(n) && !regularizadosDpp.has(n))
        .map((n) => ({ numero: n }))
    : [];
  // retroativo (0207+0208): mesma lista de nº sem row, menos o último do
  // ciclo — e só passo oficial JÁ VENCIDO (a data do cronograma passou; a
  // RPC recusa os dois casos também). O cronograma chega pela jovem_jornada
  // — mesma cautela do acervo: vale se for desta mesma dupla.
  const oficiaisRetro =
    jornada != null && jornada.dupla_id === duplaDpp?.id
      ? datasOficiaisDe(jornada.cronograma)
      : [];
  const vencidosRetro = new Set(
    oficiaisRetro
      .filter((e) => e.data <= toDateStr(new Date()))
      .map((e) => e.numero)
  );
  const numerosRetro = numerosLivres
    .map((x) => x.numero)
    .filter((n) => n < maxEncontros("dpp") && vencidosRetro.has(n));

  // trilha especialista (111+112): a agenda real do especialista chega como
  // PROJEÇÃO de slots (especialista_slots_livres — timestamptz pronto) e
  // cada slot é um "pedir esse horário" — a sessão só nasce quando o
  // especialista aceita (RPC 0074). Um pedido em aberto pro mesmo
  // especialista substitui os chips: a dedup é do banco, a UI mostra a mesa.
  // o mapa cobre TODAS as trilhas de especialista (inclusive encerradas):
  // o histórico continua sendo "Sessão 3 com Sofia", não o fallback
  const duplasEsp = duplas.filter(
    (d) =>
      d.status === "ativa" && d.trilha === "especialista" && d.mentor_id != null
  );
  const slotsEsp = new Map(
    (
      await Promise.all(duplasEsp.map((d) => getSlotsLivres(d.mentor_id!)))
    ).map((slots, i) => [duplasEsp[i].id!, slots] as const)
  );
  const trilhasAtivasEsp = duplas
    .filter(
      (d) =>
        d.trilha === "especialista" &&
        (d.status === "ativa" || d.status === "pausada") &&
        d.mentor_id != null
    )
    .map((d) => d.mentor_id!);
  const equipeCoord = contatos.filter((c) => c.papel === "coordenacao");
  const nomeTela = (me?.nome_social || me?.nome || "").split(" ")[0];
  // a grade do jovem marca nos chips/slots do especialista os horários que
  // encaixam nela ("encaixa com você" — mesma régua da mesa de negociação)
  const dispJovem =
    (perfil?.disponibilidade as Disponibilidade | null | undefined) ?? null;
  const espPorDupla = new Map(
    duplas
      .filter((d) => d.trilha === "especialista" && d.mentor_id != null)
      .map((d) => {
        // a view rotula por trilha desde a 0076: na dupla esp o contato do
        // titular chega como 'especialista' ('mentor' é o papel da DPP)
        const contato = contatos.find(
          (c) =>
            c.dupla_id === d.id &&
            (c.papel === "especialista" || c.papel === "mentor")
        );
        const nome =
          contato?.nome_social ||
          contato?.nome ||
          d.mentor_nome_social ||
          d.mentor_nome ||
          null;
        const primeiro = nome?.split(" ")[0] ?? null;
        return [
          d.id!,
          {
            // `quem` entra inteiro depois de "com"/"de" — primeiro nome ou a
            // frase de fallback, nunca os dois truncados igual ("com seu")
            nome: nome ?? "seu especialista",
            primeiro,
            quem: primeiro ?? "seu especialista",
            deQuem: primeiro ? `de ${primeiro}` : "do seu especialista",
            avatar_path: contato?.avatar_path ?? d.mentor_avatar_path,
            wa: waLink(
              contato?.whatsapp,
              `Olá${primeiro ? `, ${primeiro}` : ""}! Sou ${primeiroNome}. Quero combinar nosso próximo encontro.`
            ),
          },
        ] as const;
      })
  );
  // passo da sessão = rank do encontro entre os realizados da MESMA dupla
  // (e.numero é a tentativa — a 3ª tentativa pode ser a 2ª sessão; "Sessão N"
  // é o passo do guia). Só computa pras trilhas esp — o DPP usa o oficial.
  const passoPorEncontroEsp = new Map(
    encontros
      .filter((e) => trilhaPorDupla.get(e.dupla_id) === "especialista")
      .map((e) => [
        e.id,
        passoEsp(
          e,
          encontros.filter((x) => x.dupla_id === e.dupla_id)
        ),
      ])
  );
  // o passo realizado por passo do guia — a tentativa falha que foi
  // remarcada e rolou mostra "a sessão rolou em…" na linha (o "Não
  // aconteceu" sozinho leria como buraco na trilha)
  const realizadoPorPassoEsp = new Map<string, string>();
  for (const e of encontros) {
    if (
      trilhaPorDupla.get(e.dupla_id) !== "especialista" ||
      e.status !== "realizado" ||
      e.realizado_em == null
    )
      continue;
    const passo = passoPorEncontroEsp.get(e.id);
    if (passo != null)
      realizadoPorPassoEsp.set(`${e.dupla_id}:${passo}`, e.realizado_em);
  }
  const notaSessaoCoberta = (e: JovemEncontro): string | null => {
    if (trilhaPorDupla.get(e.dupla_id) !== "especialista") return null;
    if (e.status !== "nao_aconteceu" && e.status !== "cancelado") return null;
    const quando = realizadoPorPassoEsp.get(
      `${e.dupla_id}:${passoPorEncontroEsp.get(e.id) ?? -1}`
    );
    return quando ? `a sessão rolou em ${formatDate(quando)}` : null;
  };
  // rótulo canônico da linha (492): "Sessão N com Sofia" na trilha de
  // especialista (passo do guia, nunca a tentativa), "Nº encontro" no DPP
  const rotuloDaLinha = (e: JovemEncontro): string =>
    rotuloPasso({
      esp: trilhaPorDupla.get(e.dupla_id) === "especialista",
      numero:
        trilhaPorDupla.get(e.dupla_id) === "especialista"
          ? (passoPorEncontroEsp.get(e.id) ?? e.numero)
          : e.numero,
      com:
        trilhaPorDupla.get(e.dupla_id) === "especialista"
          ? (espPorDupla.get(e.dupla_id)?.quem ?? "seu especialista")
          : null,
    });

  // "Precisa de você" (REALIZA-493): a mesma régua da home — o motor puro
  // ordena e a agenda só apresenta, com o recorte do que é da agenda
  // (encontro sem desfecho, retroativo e avaliação). Documentos/
  // combinados/avisos não entram aqui: a página não os busca.
  const nomeDaDupla = (duplaId: string, esp: boolean): string => {
    const contato = contatos.find(
      (c) =>
        c.dupla_id === duplaId &&
        (c.papel === "especialista" || c.papel === "mentor")
    );
    const dupla = duplas.find((d) => d.id === duplaId);
    const nome =
      contato?.nome_social ||
      contato?.nome ||
      dupla?.mentor_nome_social ||
      dupla?.mentor_nome ||
      "";
    return nome.split(" ")[0] || (esp ? "seu especialista" : "seu mentor");
  };

  // 481: o cartão "Próximo passo" troca o CTA de formulário vazio pela
  // recomendação do motor — o nº segue o critério da home (primeiro livre
  // depois do último realizado) e a régua de choque cobre TODAS as duplas,
  // incluindo a mesa de especialista no aceite
  const numeroAgendar =
    numerosLivres.find(
      (x) =>
        x.numero >
        Math.max(
          0,
          ...encontros
            .filter(
              (e) => e.dupla_id === duplaDpp?.id && e.status === "realizado"
            )
            .map((e) => e.numero)
        )
    )?.numero ??
    numerosLivres[0]?.numero ??
    null;
  const ocupadosRotulados = ocupadosDoJovem(encontros, duplas);
  // o mesmo pacote alimenta o cartão do agendar e as linhas do combinado
  // (482): com plano vivo e sem nº livre ainda faz falta pras linhas
  const sugestoesAgendar =
    duplaDpp?.id != null && (numeroAgendar != null || planoJovem != null)
      ? await sugestoesEncontroDaDupla({
          encontros: encontros.filter((e) => e.dupla_id === duplaDpp.id),
          plano: planoJovem,
          duplaId: duplaDpp.id,
          numero: numeroAgendar,
          agora: new Date(agora),
          ocupados: ocupadosRotulados,
        }).catch(() => null)
      : null;
  // pendente de avaliação por SESSÃO (018/0230): o grupo realizado sem
  // resposta rende um pedido só, sempre apontando a âncora — `sessao`
  // carrega os nºs pro "a sessão cobre N passos" do dialog
  const avaliacoesPendentes: AvaliacaoPendente[] =
    avaliacoesPendentesPorSessao(encontros, avaliacoes).map(
      ({ encontro: e, sessao }) => ({
        encontroId: e.id,
        numero: e.numero,
        realizado_em: e.realizado_em,
        trilha: trilhaPorDupla.get(e.dupla_id) ?? "dpp",
        duplaId: e.dupla_id,
        rotulo: rotuloDaLinha(e),
        sessao: sessao.length > 1 ? sessao : undefined,
      })
    );
  // lote da média por dupla (≥3 respostas, FR-003): a copy do toggle e do
  // form de avaliar promete média só quando ela existe de fato
  const contagemDpp = new Map<string, number>();
  for (const a of avaliacoes)
    if (trilhaPorDupla.get(a.dupla_id) !== "especialista")
      contagemDpp.set(a.dupla_id, (contagemDpp.get(a.dupla_id) ?? 0) + 1);
  const mediaPorDupla = new Map<string, boolean>(
    [...contagemDpp].map(([d, n]) => [d, n >= 3])
  );
  const ctxPorEncontro: Record<string, EncontroCtx> = Object.fromEntries(
    encontros.map((e) => [
      e.id,
      {
        e,
        ativa: ativaPorDupla.get(e.dupla_id) ?? false,
        esp: trilhaPorDupla.get(e.dupla_id) === "especialista",
      },
    ])
  );
  const oficialPorNumero = new Map(
    oficiaisRetro.map((e) => [e.numero, e.data])
  );

  // o combinado e os recessos do jovem, em forma pro card compartilhado
  // (518): o aceite único e a decisão de recesso são gestos DELE também
  // — a mesma peça da ficha, com o lado "mentorado"
  const combinadoPlano = planoJovem ? combinadoDoJovem(planoJovem) : null;

  // roteiros do plano (020): a agenda é superfície de lazy — a semana
  // devida nasce publicada na leitura (idempotente via RPC)
  const roteirosJovem =
    duplaDpp?.id != null &&
    (planoJovem?.status === "aceito" || planoJovem?.status === "ativo")
      ? await carregarRoteirosDaDupla({ duplaId: duplaDpp.id }).then((r) =>
          "ok" in r ? r : null
        )
      : null;
  const realizadosDpp = encontros
    .filter((e) => e.dupla_id === duplaDpp?.id && e.status === "realizado")
    .map((e) => e.numero);
  const mentorNome =
    contatos
      .find(
        (c) =>
          c.papel === "mentor" &&
          (c.dupla_id === duplaDpp?.id || c.dupla_id == null)
      )
      ?.nome?.split(" ")[0] ?? "Seu mentor";
  const recessosDaAgenda = recessosJovem.map((r) => ({
    cicloEventoId: r.ciclo_evento_id,
    titulo: "Recesso do programa",
    inicio: r.data,
    fim: r.data_fim ?? r.data,
    // tri-estado 518: null = a dupla ainda não decidiu — pergunta aberta
    usa: r.usa,
    declaradoEm: r.declarado_em,
    autorNome: null,
  }));
  // id da dupla DPP estreito — o recorte do jovem pode vir sem ele
  const duplaDppId = duplaDpp?.id ?? null;

  const mostrarCombinarPlano = mostrarCombinarPlanoJovem({
    dupla: duplaDpp,
    jornada,
    encontros,
    recessos: recessosJovem,
    regularizacao: regularizacaoDpp,
    hoje: new Date(agora),
  });

  const pendencias = derivarPendencias({
    hoje: toDateStr(new Date()),
    agora: new Date(agora).toISOString(),
    encontros: encontros.map((e) => {
      const sessao = trilhaPorDupla.get(e.dupla_id) === "especialista";
      return {
        id: e.id,
        numero: sessao
          ? (passoPorEncontroEsp.get(e.id) ?? e.numero)
          : e.numero,
        status: e.status,
        dataHora: e.data_hora,
        sessao,
        comQuem: nomeDaDupla(e.dupla_id, sessao),
      };
    }),
    avaliacoes: avaliacoesPendentes.map((p) => ({
      id: p.encontroId,
      rotulo: p.rotulo,
      realizadoEm: p.realizado_em,
      sessao: p.trilha === "especialista",
      cobre: p.sessao?.length,
    })),
    documentos: [],
    combinados: [],
    sugestoes: [],
    avisos: [],
    retro: numerosRetro.map((numero) => ({
      numero,
      duplaId: duplaDpp?.id ?? null,
      dataOficial: oficialPorNumero.get(numero) ?? null,
    })),
    chamados: [],
  });

  // futuros = a régua única do "próximo encontro" (QA 25/11): por data,
  // com fila por dupla — a pendência do 5º da DPP não marca a sessão do
  // especialista; o adiantado sai marcado em vez de ler fora de ordem.
  // O resto é histórico (inclui agendado já passado — "estava marcado e
  // não rolou" é histórico, não futuro)
  const futuros = encontrosPrevistos(encontros, new Date(agora), {
    fila: (e) => e.dupla_id,
    numerosOficiais: (fila) =>
      jornada?.dupla_id === fila
        ? datasOficiaisDe(jornada.cronograma).map((o) => o.numero)
        : [],
  });
  const futurosIds = new Set(futuros.map((e) => e.id));
  const passados = encontros
    .filter((e) => !futurosIds.has(e.id))
    .sort(
      (a, b) =>
        new Date(b.realizado_em ?? b.data_hora ?? 0).getTime() -
        new Date(a.realizado_em ?? a.data_hora ?? 0).getTime()
    );

  return (
    <div className="space-y-6">
      <GuiaAoChegar
        guia="jovem-agenda"
        fatos={{
          encontrosRealizados: encontros.filter((e) => e.status === "realizado")
            .length,
          encontrosMarcados: encontros.length,
          avaliacoes: avaliacoes.length,
        }}
      />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Agenda</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Seus encontros com o mentor e especialistas. As datas vocês combinam aqui.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* o formulário vazio só sobra de rede de segurança: quando o
              motor não acha dia viável o cartão não promete e o diálogo
              antigo cobre o caminho raro */}
          {duplaDpp?.id &&
            numerosLivres.length > 0 &&
            !sugestoesAgendar?.principal && (
              <JovemAgendarDialog
                duplaId={duplaDpp.id}
                numeroPadrao={numeroAgendar ?? undefined}
                numeros={numerosLivres}
                atual={null}
              />
            )}
          {/* 530: sempre visível ao lado do Agendar — sem passo elegível
              o dialog abre o empty-state que explica a fronteira (o que
              falta é passo não-vencido ou o encerramento, que é do mentor) */}
          {duplaDpp?.id && numerosRetro.length > 0 && (
            <JovemRetroativoDialog
              duplaId={duplaDpp.id}
              numeros={numerosRetro}
              primeiroNome={primeiroNome}
              temMedia={mediaPorDupla.get(duplaDpp.id) ?? false}
              trigger={
                <Button variant="outline" size="sm">
                  <ClockCounterClockwise size={15} aria-hidden />
                  Registrar encontro já realizado
                </Button>
              }
            />
          )}
        </div>
      </header>

      {/* 481: a sugestão concreta é o próximo passo da página — um toque
          marca; "Escolher outro dia" abre o seletor de chips */}
      {duplaDpp?.id != null &&
        numeroAgendar != null &&
        sugestoesAgendar?.principal && (
          <JovemAgendarSugestao
            duplaId={duplaDpp.id}
            numero={numeroAgendar}
            numeros={numerosLivres.map((x) => x.numero)}
            comQuem={nomeDaDupla(duplaDpp.id, false)}
            sugestoes={sugestoesAgendar}
            retro={
              numerosRetro.length > 0 ? (
                <JovemRetroativoDialog
                  duplaId={duplaDpp.id}
                  numeros={numerosRetro}
                  primeiroNome={primeiroNome}
                  temMedia={mediaPorDupla.get(duplaDpp.id) ?? false}
                  trigger={
                    <Button variant="ghost" size="sm">
                      <ClockCounterClockwise size={15} aria-hidden />
                      Registrar encontro já realizado
                    </Button>
                  }
                />
              ) : null
            }
          />
        )}

      {/* Próximos encontros logo abaixo do Próximo passo */}
      {encontros.length > 0 && futuros.length > 0 && (
        <section aria-labelledby="agenda-proximos" className="space-y-2">
          <h2 id="agenda-proximos" className="text-base font-semibold">
            Próximos
          </h2>
          <Card mobileFlat="section">
            <CardContent className="divide-y divide-border/60 p-0">
              {futuros.map((e) => (
                <EncontroLinha
                  key={e.id}
                  e={e}
                  futuro
                  agora={agora}
                  duplaAtiva={ativaPorDupla.get(e.dupla_id) ?? false}
                  trilha={trilhaPorDupla.get(e.dupla_id) ?? "dpp"}
                  rotulo={rotuloDaLinha(e)}
                  adiantado={e.adiantado}
                  sugestoes={
                    e.dupla_id === duplaDpp?.id ? sugestoesAgendar : null
                  }
                />
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      {/* o que a agenda pede do jovem — a mesma lista da home, no recorte
          daqui (sem desfecho, retroativo, avaliação). Some quando não há
          pedido: a agenda segue sendo consulta */}
      {pendencias.length > 0 && (
        <JovemParaFazer
          titulo="Precisa de você"
          id="precisa-titulo"
          pendencias={pendencias}
          encontros={ctxPorEncontro}
          pendentes={avaliacoesPendentes}
          retro={{ duplaId: duplaDpp?.id ?? null, numeros: numerosRetro }}
          primeiroNome={primeiroNome}
          mediaPorDupla={mediaPorDupla}
        />
      )}

      {/* decisão de recesso da dupla (518 tri-estado): pendente vira
          pergunta na agenda dele — o jovem também é lado e responde pela
          dupla (a RPC é a mesma do mentor) */}
      {recessosDaAgenda.length > 0 && duplaDpp?.id != null && (
        <Card mobileFlat="section">
          <CardContent className="space-y-3 p-4">
            <div className="flex items-start gap-3">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"
              >
                <SunHorizon size={16} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  {recessosDaAgenda.length > 1
                    ? "Recessos do programa"
                    : "Recesso do programa"}
                </p>
                {!recessosDaAgenda.every(
                  (r) => r.declaradoEm != null && r.usa != null
                ) && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Vocês decidem juntos se pausam os encontros ou seguem
                    se encontrando. Qualquer um dos dois pode responder
                    pela dupla.
                  </p>
                )}
              </div>
            </div>
            <RecessoDecisao
              duplaId={duplaDpp.id}
              recessos={recessosDaAgenda}
              podeDeclarar
            />
          </CardContent>
        </Card>
      )}

      {/* o combinado do plano "ficar em dia" (459/518): chega pela
          jovem_plano, o recorte definer — aceitar e confirmar datas são
          gestos dele aqui, pela mesma RPC do mentor. Sem combinado
          aberto e a dupla devendo (mesmo portão do planner da ficha:
          devido, limbo ou não-acontecido no caminho), o jovem também
          abre o "Combinar o plano" — qualquer um dos quatro papéis
          propõe (US4) */}
      {(combinadoPlano != null || mostrarCombinarPlano) && (
        <Card id="plano" mobileFlat="section" className="scroll-mt-20">
          <CardContent className="space-y-3 p-4">
            <h2 className="text-base font-semibold">Pra ficar em dia</h2>
            {combinadoPlano ? (
              <>
                <p className="text-sm text-muted-foreground">
                  {combinadoPlano.status === "contestado"
                    ? "O plano anterior não funcionou. Vocês podem montar outro juntos."
                    : "Os próximos passos pra colocar os encontros em dia."}
                </p>
                <PlanoAcordosCard
                  plano={combinadoPlano}
                  duplaId={duplaDpp?.id ?? undefined}
                  podeResponder
                  podeAplicar
                  meuLado="mentorado"
                  nomes={{
                    mentor: mentorNome,
                    mentorado: primeiroNome || "Você",
                  }}
                  realizados={realizadosDpp}
                  recessos={recessosDaAgenda}
                  sugestoes={sugestoesAgendar}
                  combinadoHref="/jovem/combinado"
                  agruparSecundarias
                />
                {(combinadoPlano.status === "aceito" ||
                  combinadoPlano.status === "ativo") &&
                  roteirosJovem &&
                  (() => {
                    const roteirosDoPlano = roteirosJovem.roteiros.filter(
                      (r) =>
                        r.plano_id === combinadoPlano.id &&
                        r.status !== "substituido"
                    );
                    if (roteirosDoPlano.length === 0) return null;
                    return (
                      <details className="group/roteiros border-t border-foreground/10 pt-2">
                        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-sm font-semibold underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden">
                          <span>
                            Roteiros do plano ({roteirosDoPlano.length})
                          </span>
                          <CaretDown
                            aria-hidden
                            size={14}
                            className="transition-transform group-open/roteiros:rotate-180"
                          />
                        </summary>
                        <div className="pt-2">
                          <RoteirosPlano
                            roteiros={roteirosDoPlano}
                            planoVersao={combinadoPlano.versao}
                            hrefDe={(n) => `/jovem/roteiro/${n}`}
                            semCabecalho
                          />
                        </div>
                      </details>
                    );
                  })()}
                {combinadoPlano.status === "contestado" &&
                  duplaDppId != null && (
                    <CombinarPlano
                      duplaId={duplaDppId}
                      lado="mentorado"
                      variante="outline"
                    />
                  )}
              </>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">
                  A agenda apertou? Vocês podem montar um plano pra ficar em dia
                  em poucas perguntas.
                </p>
                {duplaDppId != null && (
                  <CombinarPlano duplaId={duplaDppId} lado="mentorado" />
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {duplasEsp.length > 0 && (
        <section aria-labelledby="agenda-esp" className="space-y-2">
          <h2
            id="agenda-esp"
            className="text-base font-semibold"
          >
            Mentoria especializada
          </h2>
          <div className="grid gap-3">
            {duplasEsp.map((d) => {
              const esp = espPorDupla.get(d.id!)!;
              const slots = slotsEsp.get(d.id!) ?? [];
              // a dedup do banco é por par — se já tem pedido em aberto pra
              // esse especialista, a mesa aparece no lugar dos chips
              const pedido = pedidoAbertoComEsp(
                pedidosEsp.solicitacoes,
                d.mentor_id
              );
              return (
                <Card key={d.id} mobileFlat="section">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex flex-wrap items-center gap-3">
                      <Avatar
                        nome={esp.nome}
                        src={
                          esp.avatar_path
                            ? avatarPublicUrl(esp.avatar_path)
                            : null
                        }
                        size={40}
                      />
                      <div className="min-w-0 flex-1 basis-40">
                        <p className="truncate text-sm font-medium">
                          Horários {esp.deQuem}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Sessões de 1h. Escolha um horário e envie o
                          pedido. Quando {esp.quem} aceitar, a sessão
                          aparece na sua agenda.
                        </p>
                      </div>
                      {esp.wa && (
                        <a
                          href={esp.wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Chamar ${esp.nome} no WhatsApp`}
                          className={cn(
                            buttonVariants({ variant: "outline", size: "sm" }),
                            "min-h-11 min-w-11 shrink-0 md:pointer-fine:min-h-7 md:pointer-fine:min-w-0"
                          )}
                        >
                          <WhatsappLogo size={15} aria-hidden />
                          <span className="hidden sm:inline">WhatsApp</span>
                          <span className="sr-only"> (abre em nova aba)</span>
                        </a>
                      )}
                    </div>
                    {pedido ? (
                      <div className="space-y-2 border-t border-border/60 pt-3">
                        <p className="text-xs text-muted-foreground">
                          {resumoPedidoJovem(efetivoDe(pedido), esp.primeiro)}
                        </p>
                        <PedidoJovemMesa
                          s={pedido}
                          propostas={pedidosEsp.propostas[pedido.id] ?? []}
                          slots={slots}
                          meuId={me?.id ?? ""}
                          equipe={equipeCoord}
                          nomeJovem={nomeTela}
                          disponibilidade={dispJovem}
                          ocupados={ocupadosRotulados}
                        />
                      </div>
                    ) : slots.length === 0 ? (
                      <div className="space-y-2">
                        <p className="text-sm text-muted-foreground">
                          {esp.primeiro ?? "Seu especialista"} ainda não
                          abriu horários livres. Envie o pedido por aqui pra
                          combinarem um horário
                          {esp.wa ? ", ou chame no WhatsApp" : ""}.
                        </p>
                        <PedirEspecialistaDialog
                          especialistas={pedidosEsp.catalogo}
                          trilhasAtivas={trilhasAtivasEsp}
                          slotsPorEsp={{ [d.mentor_id!]: slots }}
                          preEspId={d.mentor_id}
                          trigger={
                            <Button variant="outline" size="sm">
                              <CalendarPlus size={15} aria-hidden />
                              Pedir sessão com {esp.quem}
                            </Button>
                          }
                        />
                      </div>
                    ) : (
                      <details className="group/slots">
                        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8 [&::-webkit-details-marker]:hidden">
                          <span>Ver horários {esp.deQuem}</span>
                          <CaretDown
                            aria-hidden
                            size={14}
                            className="text-muted-foreground transition-transform group-open/slots:rotate-180"
                          />
                        </summary>
                        <div className="mt-3">
                          <JovemEspSlots
                            espId={d.mentor_id!}
                            slots={slots}
                            especialistas={pedidosEsp.catalogo}
                            trilhasAtivas={trilhasAtivasEsp}
                            slotsPorEsp={{ [d.mentor_id!]: slots }}
                            disponibilidade={dispJovem}
                            ocupados={ocupadosRotulados}
                          />
                        </div>
                      </details>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>
      )}

      {encontros.length === 0 ? (
        <Card mobileFlat="section">
          <CardContent className="flex flex-col items-center gap-2.5 py-10 text-center text-sm text-muted-foreground">
            <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
              <CalendarBlank size={18} aria-hidden />
            </span>
            <p>
              Nenhum encontro por aqui ainda. Quando a dupla marcar o
              primeiro, ele aparece aqui.
            </p>
          </CardContent>
        </Card>
      ) : (
        passados.length > 0 && (
          <section aria-labelledby="agenda-historico" className="space-y-2">
              <h2
                id="agenda-historico"
                className="text-base font-semibold"
              >
                Histórico
              </h2>
              {/* 488: denso e por mês — os 5 mais recentes + "ver
                  histórico completo"; chips de origem só quando as duas
                  trilhas convivem na lista */}
              <JovemHistorico
                itens={passados.map((e) => {
                  const quando =
                    e.status === "realizado" && e.realizado_em
                      ? e.realizado_em
                      : e.data_hora;
                  return {
                    id: e.id,
                    trilha: trilhaPorDupla.get(e.dupla_id) ?? "dpp",
                    mes: quando
                      ? formatMesAnoLongo(quando)
                      : "Sem data",
                    node: (
                      <EncontroLinha
                        e={e}
                        aval={avalDe(e)}
                        agora={agora}
                        duplaAtiva={
                          ativaPorDupla.get(e.dupla_id) ?? false
                        }
                        trilha={trilhaPorDupla.get(e.dupla_id) ?? "dpp"}
                        rotulo={rotuloDaLinha(e)}
                        nota={notaSessaoCoberta(e)}
                        meId={me?.id ?? null}
                        temMedia={mediaPorDupla.get(e.dupla_id) ?? false}
                        sugestoes={
                          e.dupla_id === duplaDpp?.id
                            ? sugestoesAgendar
                            : null
                        }
                      />
                    ),
                  };
                })}
                rodape={
                  /* retroativo só com passo elegível (QW1): sem candidato
                     o link prometia um gesto que a RPC recusaria */
                  duplaDpp?.id && numerosRetro.length > 0 ? (
                    <div className="px-4 py-1.5 sm:px-5">
                      <JovemRetroativoDialog
                        duplaId={duplaDpp.id}
                        numeros={numerosRetro}
                        primeiroNome={primeiroNome}
                        temMedia={mediaPorDupla.get(duplaDpp.id) ?? false}
                        trigger={
                          <Button
                            variant="ghost"
                            size="sm"
                            className="-ml-2.5"
                          >
                            <ClockCounterClockwise size={15} aria-hidden />
                            Registrar encontro já realizado
                          </Button>
                        }
                      />
                    </div>
                  ) : null
                }
              />
            </section>
          )
      )}
    </div>
  );
}
