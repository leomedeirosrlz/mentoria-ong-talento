import {
  cobertosDaDupla,
  encontrosOperacionaisComRegularizacao,
  encontroTemConteudo,
  lembreteBloqueadoAte,
  type DuplaSaude,
} from "@/lib/ciclo";
import { limboFechado } from "@/lib/agenda-minha";
import { msgsContato } from "@/lib/whatsapp-msgs";
import type { Dupla, Encontro } from "@/lib/types";
import type { Interacao } from "@/lib/interacoes";
import type { DestinatariosWA, NudgeWA } from "@/components/dupla-wa-acao";

// Regra única "Lembrar | Chamar" da linha de dupla: a lista de /duplas, a fila
// da agenda e a ficha usam a mesma mensagem, o mesmo destino e o mesmo cap de
// 48h. Devolve as props do DuplaWaAcao; o componente só apresenta.

/** Pendência de registro mais antiga: realizado sem registro, ou agendado
 *  (incl. o "remarcado" legado) cujo horário previsto já terminou — a
 *  mesma régua `limboFechado` da agenda: enquanto a chamada rola o
 *  encontro ainda não é cobrança. É o destino do "Registrar encontro N". */
export function encontroPendente(d: Dupla, hoje: Date): Encontro | undefined {
  // sessão combinada (018): o coberto já tem conteúdo via âncora — sem o
  // mapa o lembrete cobraria "Registrar encontro N" de um passo entregue.
  // O overlay marca o limbo regularizado antes da régua; realizado segue
  // fato e continua pendente de registro.
  const encontros = encontrosOperacionaisComRegularizacao(d);
  const cobertos = cobertosDaDupla(encontros);
  return [...encontros]
    .sort((a, b) => a.numero - b.numero)
    .find(
      (e) =>
        !encontroTemConteudo(e, cobertos) &&
        (e.status === "realizado" || limboFechado(e, hoje.getTime(), cobertos))
    );
}

/** ", de terça, 06/10 às 19:00," pra quem recebe saber de qual encontro se
 *  fala; "" sem data. */
function quandoFoi(e: Encontro): string {
  if (!e.data_hora) return "";
  const quando = new Date(e.data_hora);
  if (Number.isNaN(quando.getTime())) return "";
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    quando.toLocaleString("pt-BR", { ...o, timeZone: "America/Sao_Paulo" });
  const dia = fmt({ weekday: "long" }).replace("-feira", "");
  return `, de ${dia}, ${fmt({ day: "2-digit", month: "2-digit" })} às ${fmt({ hour: "2-digit", minute: "2-digit" })},`;
}

function casoLembrete(
  d: Dupla,
  s: DuplaSaude,
  hoje: Date,
  origem?: string
): string {
  // pedido de apoio do mentor responde antes da régua (mesma prioridade do
  // card do dashboard); o do jovem nem chega aqui, troca a ponta inteira
  if (s.pediuApoio)
    return "Vi seu pedido de apoio no registro. O que está acontecendo? Pode contar comigo.";
  const pendente = encontroPendente(d, hoje);
  // o texto sai pro WhatsApp e pra notificação: o link só entra ABSOLUTO
  // (sem origem, omite o trecho)
  const link =
    pendente && origem
      ? `${origem}/duplas/${d.id}#registrar-${pendente.id}`
      : null;
  const tipo = s.sinais[0]?.tipo;
  if (pendente && pendente.status !== "realizado")
    return `O ${pendente.numero}º encontro${quandoFoi(pendente)} estava agendado e já passou. Aconteceu?${
      link
        ? ` Se sim, é só registrar por aqui: ${link}`
        : " Se sim, é só registrar na página da dupla."
    }`;
  if (tipo === "registro_pendente")
    return `O último encontro aconteceu, mas ainda falta o registro. Consegue registrar quando puder?${link ? ` É por aqui: ${link}` : ""}`;
  if (tipo === "atraso")
    return "Os encontros estão atrasados. Posso ajudar a combinar novas datas?";
  if (tipo === "preventivo")
    return "O próximo encontro do calendário está perto e ainda não foi agendado. Posso ajudar a achar um horário?";
  return "Vi que o último encontro teve pontos de atenção. Posso ajudar em algo?";
}

/** Props do DuplaWaAcao pra linha de dupla. "Lembrar" quando há pendência
 *  apontável em dupla ativa (notificação + wa.me, cap de 48h); "Chamar" nas
 *  demais — o wa.me é capado igual (o clique loga nudge). Pendência
 *  operacional vai pro mentor (a operação é dever dele: o
 *  mentorado nunca é cobrado por agendar ou registrar); o pedido de apoio do
 *  JOVEM troca a ponta inteira e fala com ele. */
export function acaoWhatsAppDupla({
  dupla,
  saude,
  hoje,
  ultimoNudge,
  meuNome,
  tituloNudge,
  origem,
}: {
  dupla: Dupla;
  saude: DuplaSaude;
  hoje: Date;
  /** última interação `nudge` da dupla: alimenta o cap de 48h */
  ultimoNudge: Interacao | null;
  /** primeiro nome de quem opera: assina o texto */
  meuNome?: string;
  /** título da notificação do Lembrar (coord × supervisão) */
  tituloNudge: string;
  /** proto+host do deploy: monta o link absoluto dentro do texto */
  origem?: string;
}): {
  duplaId: string;
  destNome: string;
  telefone: string | null | undefined;
  mensagem: string;
  nudge: NudgeWA | undefined;
  /** `lembreteBloqueadoAte(ultimoNudge)` — chega solto porque o "Chamar"
   *  (contato livre, sem nudge) também loga nudge e entra no cap de 48h:
   *  sem pendência o `nudge.bloqueadoAte` nem existiria. */
  bloqueadoAte: Date | null;
  /** As duas pontas com texto próprio — o preview do DuplaWaAcao vira
   *  seletor "Quem recebe". A ponta default é a mesma de `mensagem`. */
  destinatarios: DestinatariosWA;
} {
  const apoioJovem =
    saude.apoio.aberto &&
    (saude.apoio.origem === "mentorado" || saude.apoio.origem === "ambos");
  const nomeMentorado = dupla.mentorado.nome_social || dupla.mentorado.nome;
  const nomeMentor = dupla.mentor.nome_social || dupla.mentor.nome;
  // apoio aberto é pendência apontável (trabalho a fazer, não falha da dupla)
  const temPendencia =
    dupla.status === "ativa" && (saude.sinais.length > 0 || saude.apoio.aberto);
  // pro mentor o caso é o operacional: sinais da régua ou o pedido DELE de
  // apoio. O apoio que partiu do jovem não vira assunto nem contexto — é o
  // canal dele, não do mentor (e o fecho "pontos de atenção" mentiria).
  const casoMentor =
    dupla.status === "ativa" && (saude.sinais.length > 0 || saude.pediuApoio)
      ? casoLembrete(dupla, saude, hoje, origem)
      : undefined;
  // a notificação do Lembrar pousa no mesmo lugar que o link do texto aponta:
  // o form do encontro pendente quando a cobrança é de registro/limbo
  const pendente = encontroPendente(dupla, hoje);
  const livres = msgsContato(
    {
      eu: meuNome,
      mentorNome: nomeMentor.split(" ")[0],
      mentoradoNome: nomeMentorado,
    },
    // sem caso: o fecho neutro "Como estão as coisas?" (contato livre)
    casoMentor ? { casoMentor } : {}
  );
  const msgMentor = livres.mentor ?? "";
  const msgMentorado = apoioJovem
    ? (msgsContato("apoio_jovem", {
        mentoradoNome: nomeMentorado,
        autorNome: meuNome,
      }).mentorado ?? "")
    : (livres.mentorado ?? "");
  const mensagem = apoioJovem ? msgMentorado : msgMentor;

  const capAte = lembreteBloqueadoAte(ultimoNudge, hoje);
  const nudge: NudgeWA | undefined = temPendencia
    ? {
        destino: apoioJovem ? "mentorado" : "mentor",
        titulo: apoioJovem ? "A equipe quer te ouvir" : tituloNudge,
        href: apoioJovem
          ? "/jovem#apoio"
          : pendente
            ? `/duplas/${dupla.id}#registrar-${pendente.id}`
            : `/duplas/${dupla.id}`,
        // responder um pedido do jovem é "Chamar", nunca cobrança
        rotulo: apoioJovem ? "Chamar" : undefined,
        bloqueadoAte: capAte,
      }
    : undefined;

  return {
    duplaId: dupla.id,
    destNome: apoioJovem ? nomeMentorado : nomeMentor,
    telefone: apoioJovem ? dupla.mentorado.whatsapp : dupla.mentor.whatsapp,
    mensagem,
    nudge,
    bloqueadoAte: capAte,
    destinatarios: {
      padrao: apoioJovem ? "mentorado" : "mentor",
      mentor: {
        nome: nomeMentor,
        telefone: dupla.mentor.whatsapp,
        mensagem: msgMentor,
      },
      mentorado: {
        nome: nomeMentorado,
        telefone: dupla.mentorado.whatsapp,
        mensagem: msgMentorado,
      },
    },
  };
}
