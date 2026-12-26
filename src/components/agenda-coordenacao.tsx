import type { ReactNode } from "react";
import { PAINEL_AGENDA } from "@/lib/agenda-abas";
import {
  itensDaSemanaPrograma,
  numerosDaSemana,
  paraAcompanhar,
  resumosPorCronograma,
  sinteseMonitoramento,
  type MotivoAcompanhar,
} from "@/lib/agenda-coordenacao";
import {
  eventosDoCronograma,
  passosRealizadosDe,
  semanaBounds,
  totalDaTrilha,
} from "@/lib/ciclo";
import { rotuloDiaAgenda } from "@/lib/agenda-minha";
import { msgsContato } from "@/lib/whatsapp-msgs";
import type { Interacao } from "@/lib/interacoes";
import type { CicloEvento, Cronograma, Dupla } from "@/lib/types";
import { FilaAcompanhar, type LinhaFila } from "@/components/fila-acompanhar";
import { NumerosSemanaSecao } from "@/components/numeros-semana";
import { Mais } from "@/components/ui/mais";
import { SemanaDoPrograma } from "@/components/semana-do-programa";
import { lembreteDaDupla, mesLongo, semanaIso } from "@/components/agenda-partes";

/** A pessoa como a linha canônica lê — sem o e-mail, que não precisa cruzar
 *  a boundary da fila. */
function pessoaDaFila(p: {
  id: string;
  nome: string;
  nome_social?: string | null;
  avatar_path?: string | null;
  gravatar_url?: string | null;
}) {
  return {
    id: p.id,
    nome: p.nome,
    nome_social: p.nome_social ?? null,
    avatar_path: p.avatar_path ?? null,
    gravatar_url: p.gravatar_url ?? null,
  };
}

/** Visão "Monitoramento" da coordenação (REALIZA-195 · mock v8b, ordem
 *  do aceite REALIZA-176): faixa de síntese no topo (a leitura de 2s da
 *  fila), a fila operacional "Para acompanhar" em 1º — a resposta dos
 *  5s, com chips que filtram de verdade —, a faixa "Semana do
 *  programa" (os oficiais do seg–dom em cards de scroll lateral) e os
 *  "Números da semana" (cobertura honesta por turma + semáforo com o
 *  eixo azul do apoio + pulso de registro com a ★ do jovem). A
 *  coordenação NÃO agenda por ninguém: a única ação sobre dupla aqui é
 *  o nudge. Toda a derivação mora em lib/agenda-coordenacao (pura); a
 *  página é quem busca os dados — este componente só compõe e
 *  renderiza. */
export function AgendaCoordenacao({
  duplas,
  eventos,
  cronogramas,
  nudges,
  encerramentosPendentes,
  meuNome,
  hoje,
  agora: agoraMs,
  abas,
  seletorContexto,
  contextoTurma,
}: {
  /** Duplas do recorte da página (RLS da coordenação × turma em foco). */
  duplas: Dupla[];
  eventos: CicloEvento[];
  /** Cronogramas do recorte — com turma em foco a página manda só os dela. */
  cronogramas: Cronograma[];
  /** getUltimasInteracoes — a lib filtra a tipo 'nudge' pro cap de 48h. */
  nudges: Record<string, Interacao>;
  /** dupla_ids com rito de encerramento aberto (getEncerramentosPendentes)
   *  — a dupla concluída vira linha "concluir na ficha" na fila. */
  encerramentosPendentes: ReadonlySet<string>;
  meuNome?: string;
  /** "YYYY-MM-DD" de hoje em São Paulo. */
  hoje: string;
  /** epoch ms do mesmo "agora" da page — semáforo/limbo/cap ancoram no
   *  snapshot do request, não num segundo `new Date()` do RSC. */
  agora: number;
  /** Barra de modos da página (AbasAgenda) — uma por página, no header. */
  abas?: ReactNode;
  /** Seletor de contexto de turma (REALIZA-73) — encosta à direita do h1,
   *  como na home. */
  seletorContexto?: ReactNode;
  /** Faixa "Mostrando: Turma N · ver todas" — sob o header quando há foco. */
  contextoTurma?: ReactNode;
}) {
  const agora = new Date(agoraMs);
  const resumos = resumosPorCronograma(duplas, cronogramas, eventos, agora);
  const acompanhar = paraAcompanhar(
    duplas,
    eventos,
    nudges,
    agora,
    encerramentosPendentes
  );
  const programa = itensDaSemanaPrograma(
    eventos,
    cronogramas,
    agora,
    // meta "N duplas — cada uma marca a sua": a coorte inteira que o
    // RLS da coordenação enxerga
    duplas
  );
  const numeros = numerosDaSemana(
    duplas,
    acompanhar,
    cronogramas,
    eventos,
    agora,
    agoraMs
  );
  const duplasPorId = new Map(duplas.map((d) => [d.id, d]));
  const apoioAberto = sinteseMonitoramento(
    acompanhar,
    resumos,
    duplas,
    eventos,
    agora
  ).apoioAberto;
  // as linhas saem daqui já prontas pra boundary client da fila: destino,
  // rótulo, texto do lembrete e telefone resolvem no server — a Dupla
  // cruza inteira (o ⋯ real e o "Quem recebe" precisam dela); CicloEvento
  // fica do lado de cá
  const linhas: LinhaFila[] = acompanhar.flatMap((item) => {
    const dupla = duplasPorId.get(item.duplaId);
    if (!dupla) return [];
    // o caso que assina a mensagem: registro > limbo > atraso > sem data —
    // prioridade própria do lembrete, não a ordem que a lib escolheu
    const caso: MotivoAcompanhar = item.motivos.includes("registro_pendente")
      ? "registro_pendente"
      : item.motivos.includes("limbo")
        ? "limbo"
        : item.motivos.includes("atraso")
          ? "atraso"
          : "sem_data";
    // pedido de apoio que partiu do JOVEM: o domínio diz "chamar o jovem,
    // nunca o mentor" — pode ser sobre o próprio mentor. Destino, rótulo
    // ("Chamar", não cobrança), texto e telefone trocam de ponta.
    const apoioDoJovem =
      item.saude.apoio.aberto &&
      (item.saude.apoio.origem === "mentorado" ||
        item.saude.apoio.origem === "ambos");
    // encerramento pendente: a pendência é da coordenação — a fila desenha
    // o CTA "Concluir rito" (link pra ficha) no lugar do LembreteButton
    const acaoFicha = item.motivos.includes("encerramento");
    // as duas pontas do preview "Quem recebe": o mentor leva o lembrete
    // operacional do caso (sempre há motivo operacional na fila — apoio
    // não põe a dupla nela sozinho); o jovem recebe a resposta do pedido
    // de apoio dele ou o check-in neutro — nunca a cobrança do mentor
    const lembreteMentor = acaoFicha
      ? null
      : lembreteDaDupla(dupla, caso, eventos, meuNome, agora);
    const nomeJovem =
      dupla.mentorado?.nome_social || dupla.mentorado?.nome || "Jovem";
    const msgMentorado = apoioDoJovem
      ? (msgsContato("apoio_jovem", {
          mentoradoNome: nomeJovem,
          autorNome: meuNome,
        }).mentorado ?? "")
      : (msgsContato({
          eu: meuNome,
          mentorNome: (
            dupla.mentor?.nome_social ||
            dupla.mentor?.nome ||
            ""
          ).split(" ")[0],
          mentoradoNome: nomeJovem,
        }).mentorado ?? "");
    return [{
      item,
      dupla,
      destino: apoioDoJovem ? "mentorado" : "mentor",
      rotulo: apoioDoJovem ? "Chamar" : item.rotuloLembrete,
      lembrete: acaoFicha
        ? { titulo: "", corpo: "" } // sem nudge — o CTA é o link da ficha
        : apoioDoJovem
          ? {
              titulo: "A equipe quer te ouvir",
              corpo: msgMentorado,
            }
          : (lembreteMentor ?? { titulo: "Lembrete da equipe", corpo: "" }),
      destinatarios: acaoFicha
        ? undefined
        : {
            padrao: apoioDoJovem ? ("mentorado" as const) : ("mentor" as const),
            mentor: {
              nome: dupla.mentor?.nome_social || dupla.mentor?.nome || "mentor",
              telefone: dupla.mentor?.whatsapp ?? null,
              mensagem: lembreteMentor?.corpo ?? "",
            },
            mentorado: {
              nome: nomeJovem,
              telefone: dupla.mentorado?.whatsapp ?? null,
              mensagem: msgMentorado,
            },
          },
      telefone: apoioDoJovem
        ? (dupla?.mentorado?.whatsapp ?? null)
        : (dupla?.mentor?.whatsapp ?? null),
      acao: acaoFicha ? ("ficha" as const) : ("lembrete" as const),
      // a mesma linha canônica de /duplas: pessoas, progresso n/total e a
      // esperada até hoje (fila sempre ativa, exceto o rito de encerramento)
      mentor: pessoaDaFila(dupla.mentor),
      mentorado: pessoaDaFila(dupla.mentorado),
      progresso: {
        total: totalDaTrilha(
          dupla.trilha,
          eventosDoCronograma(eventos, dupla.cronograma_id)
        ),
        realizados: passosRealizadosDe(dupla),
        sessao: dupla.trilha === "especialista",
        esperado: acaoFicha ? null : item.saude.esperado,
        legenda: acaoFicha ? "jornada fechada" : `esperado ${item.saude.esperado}`,
      },
    }];
  });

  return (
    <div className="space-y-6">
      {/* header compartilhado com a aba Calendário: trocar de aba não
          reescreve o h1 nem o contexto da semana */}
      <CabecalhoCoordenacao hoje={hoje} seletor={seletorContexto} />

      {contextoTurma}

      {abas}

      <div id={PAINEL_AGENDA} role="tabpanel" className="space-y-6">
        {/* a fila operacional é a 1ª seção: quem pede ação. O placar dela
            filtra; Lembrar é o único gesto sobre dupla aqui */}
        <section
          aria-label="Para acompanhar"
          title="Sem agendamento ou atrasadas. Lembrar envia um aviso à dupla (notificação + WhatsApp se houver). A coordenação não marca o encontro por ela."
        >
          {acompanhar.length === 0 ? (
            <>
              <h2 className="text-lg font-semibold tracking-tight">Para acompanhar</h2>
              <p className="mt-3 rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
                Tudo em dia. Nenhuma dupla pede atenção.
              </p>
            </>
          ) : (
            <FilaAcompanhar linhas={linhas} apoioAberto={apoioAberto} />
          )}
        </section>

        {/* ---- Semana do programa (v8b): os oficiais do seg–dom em cards
            de scroll lateral — tema, instrumentos e "o que cobre" atrás de
            <details>; "Abrir chamada" só no dia da formação (gate no card) ---- */}
        <SemanaDoPrograma
          itens={programa}
          hoje={hoje}
          modo="coord"
          // "Abrir chamada" é dela — o painel de presença só existe no
          // calendário da coordenação (ehCoord)
          podeChamada
          titulo="Semana do programa"
          ariaLabel="Semana do programa"
        />

        {/* ---- Números da semana (v8b): cobertura honesta por encontro +
            situação das duplas (a mesma de /duplas) + pulso com a ★ do jovem.
            O toggle T1/T2/Todas é estado próprio da seção ---- */}
        <Mais rotulo="Números da semana" resumo="cobertura e registros">
          <NumerosSemanaSecao opcoes={numeros.opcoes} agregados={numeros.agregados} />
        </Mais>
      </div>
    </div>
  );
}

/** Header do monitoramento — o mesmo na aba Calendário da coordenação (a
 *  página monta esse calendário com a superfície de equipe). Fora do
 *  componente pra que as duas abas leiam um h1 só. */
export function CabecalhoCoordenacao({
  hoje,
  seletor,
}: {
  hoje: string;
  /** Seletor de contexto de turma — encosta à direita do header quando a
   *  página manda (multi-turma, REALIZA-73). */
  seletor?: ReactNode;
}) {
  const { seg, dom } = semanaBounds(new Date(`${hoje}T12:00:00Z`));
  const rotuloHoje = rotuloDiaAgenda(hoje);
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          Agenda do programa
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Semana {semanaIso(hoje)} · {Number(seg.slice(8, 10))} a{" "}
          {Number(dom.slice(8, 10))} de {mesLongo(dom)} · hoje,{" "}
          {rotuloHoje.charAt(0).toLowerCase() + rotuloHoje.slice(1)}
        </p>
      </div>
      {seletor}
    </header>
  );
}
