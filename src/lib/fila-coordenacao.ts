// A regra da fila "Precisa de você hoje" do Início da equipe: quem entra, por
// quê, qual a ação, em que ordem e o que já foi feito. Pura: a tela só desenha.
// A situação da dupla continua sendo a de `saudadeDaDupla`; aqui nada a muda.

import {
  paraAcompanhar,
  type ItemParaAcompanhar,
} from "@/lib/agenda-coordenacao";
import {
  DIFICULDADE_LABEL,
  formatDiaMes,
  lembreteBloqueadoAte,
  saudadeDaDupla,
  toDateStr,
  ultimoRegistro,
  type DuplaSaude,
} from "@/lib/ciclo";
import type { ChamadoDeApoio, Interacao } from "@/lib/interacoes";
import { montarPlanoEmDia } from "@/lib/plano-em-dia";
import { planoAberto } from "@/lib/plano-combinado";
import { precisaDeVoce, type ItemPrecisaDeVoce } from "@/lib/sua-semana";
import type { AlertaPedido } from "@/lib/trilhas-coord";
import type { CicloEvento, Dupla } from "@/lib/types";

/** Qual lembrete a linha manda: o mesmo caso decisório da agenda. */
export type CasoLembrete = "registro_pendente" | "limbo" | "atraso" | "sem_data";

export type AcaoFila =
  | { tipo: "apoio"; href: string }
  | { tipo: "rito" }
  | { tipo: "lembrar"; caso: CasoLembrete; bloqueadoAte: Date | null }
  | { tipo: "ficha" };

export type LinkFila = { href: string; rotulo: string };

export type LinhaFila = {
  tipo: "dupla";
  chave: string;
  dupla: Dupla;
  saude: DuplaSaude;
  /** menor sobe: 0 apoio, 1 risco ou proposta vencendo, 3 atenção, 4 rito
   *  (2 é o pedido parado) */
  rank: number;
  acao: AcaoFila;
  motivo: string;
  /** o que já foi feito: último contato e quem está com o pedido de apoio */
  memoria: string[];
  /** plano, recesso e intervenção desta dupla */
  avisos: string[];
  link: LinkFila | null;
};

export type ItemDaFila =
  | LinhaFila
  | { tipo: "pedido"; chave: string; rank: 2; alerta: AlertaPedido };

const diaMes = (iso: string) => formatDiaMes(iso).replace(/\/\d{4}$/, "");

const primeiroNome = (
  p: { nome: string; nome_social?: string | null } | null | undefined
) => (p?.nome_social || p?.nome || "").trim().split(/\s+/)[0];

/** Abrir o WhatsApp não prova que a mensagem saiu: o texto diz só o que o
 *  registro garante. */
export function memoriaDoContato(i: Interacao | undefined): string | null {
  if (!i || i.tipo === "vinculo_resposta") return null;
  const oQue =
    i.canal === "whatsapp"
      ? "WhatsApp aberto"
      : i.canal === "in_app" && i.tipo === "nudge"
        ? "Lembrete no app"
        : "Contato registrado";
  const quem = primeiroNome(i.autor);
  return `${oQue} em ${diaMes(i.created_at)}${quem ? ` por ${quem}` : ""}`;
}

export const APOIO_SEM_DONO = "Ninguém assumiu";

/** O chamado de apoio que a linha abre. Sem chamado encontrado não se afirma
 *  nada sobre quem assumiu. Havendo mais de um, o sem dono vem primeiro. */
export function apoioDaDupla(
  chamados: readonly ChamadoDeApoio[],
  duplaId: string
): { href: string; dono: string | null; semDono: boolean } {
  const daDupla = chamados.filter((c) => c.dupla_id === duplaId);
  const chamado = daDupla.find((c) => !c.atribuido_a) ?? daDupla[0];
  if (!chamado) return { href: "/chamados", dono: null, semDono: false };
  const nome = chamado.atribuido_nome?.trim().split(/\s+/)[0];
  return {
    href: `/chamados?c=${chamado.id}`,
    dono: !chamado.atribuido_a
      ? APOIO_SEM_DONO
      : nome
        ? `Com ${nome}`
        : "Alguém da equipe assumiu",
    semDono: !chamado.atribuido_a,
  };
}

/** O risco que vem do registro (e não do calendário): sinal e data, sem o
 *  texto livre de quem registrou. */
export function motivoDoRegistro(d: Dupla, saude: DuplaSaude): string | null {
  if (!saude.sinais.some((s) => s.tipo === "avaliacao_baixa_dificuldade"))
    return null;
  const registro = ultimoRegistro(d);
  const dificuldade = registro?.dificuldade;
  if (!registro || !dificuldade) return null;
  const qual =
    dificuldade === "outro"
      ? "outra dificuldade"
      : dificuldade === "comportamental"
        ? "dificuldade comportamental"
        : `dificuldade de ${DIFICULDADE_LABEL[dificuldade] ?? dificuldade}`;
  const encontro = d.encontros.find((e) => e.registro?.id === registro.id);
  const quando = encontro?.realizado_em ?? encontro?.data_hora;
  // o último registro pode não ser do último encontro que aconteceu: a frase
  // diz qual foi
  const data = quando ? diaMes(quando) : null;
  const onde =
    d.trilha === "especialista"
      ? data
        ? `na sessão de ${data}`
        : "em uma sessão"
      : `no ${encontro?.numero}º encontro${data ? `, em ${data}` : ""}`;
  return `Avaliação baixa e ${qual} ${onde}`;
}

/** O motivo da dupla, o principal primeiro. É o mesmo no Início, em Duplas e na
 *  Agenda: o risco que vem do registro e depois o que a pôs na fila. */
export function motivoDaFila(
  d: Dupla,
  saude: DuplaSaude,
  item: ItemParaAcompanhar | undefined
): string {
  const registro = motivoDoRegistro(d, saude);
  const sinalRegistro = saude.sinais.find(
    (s) => s.tipo === "avaliacao_baixa_dificuldade"
  )?.texto;
  const partes = item ? item.contextoPartes : registro ? [] : [saude.motivo];
  return [registro, ...partes.filter((p) => p !== sinalRegistro)]
    .filter(Boolean)
    .join(" · ");
}

/** A ficha mostra o cartão do plano em dia? Só os passos já vencidos contam:
 *  eles não dependem da disponibilidade, que o Início não carrega. Com plano
 *  vivo o cartão pode virar só uma âncora vazia. */
export function temCartaoDoPlano(
  d: Dupla,
  eventos: CicloEvento[],
  hoje: Date
): boolean {
  if (d.status !== "ativa") return false;
  if (d.planos?.some((p) => planoAberto(p.status))) return false;
  const plano = montarPlanoEmDia({ dupla: d, eventos, hoje });
  if (!plano.aplicavel || plano.emDia) return false;
  const hojeStr = toDateStr(hoje);
  return (
    plano.passos.filter((p) => p.acao !== "travado" && p.dataOficial <= hojeStr)
      .length >= 2
  );
}

function textoDoPlano(item: ItemPrecisaDeVoce): string {
  const { motivo, texto } = item.motivo;
  if (motivo.tipo === "decisao" && motivo.detalhe === "aceite")
    return "Plano proposto, esperando aceite";
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function planoDaDupla(d: Dupla, eventos: CicloEvento[], hoje: Date) {
  // uma dupla por vez: a lista pronta vem cortada e perderia motivos
  return precisaDeVoce({ duplas: [d], eventos, hoje: toDateStr(hoje) }).itens[0];
}

function casoDoLembrete(motivos: readonly string[]): CasoLembrete {
  return (
    (["registro_pendente", "limbo", "atraso"] as const).find((m) =>
      motivos.includes(m)
    ) ?? "sem_data"
  );
}

export function montarFila({
  duplas,
  eventos,
  hoje,
  nudges,
  contatos = {},
  chamados = [],
  encerramentos = new Set<string>(),
  alertas = [],
}: {
  duplas: Dupla[];
  eventos: CicloEvento[];
  hoje: Date;
  /** último `nudge` por dupla: a régua das 48h */
  nudges: Record<string, Interacao>;
  /** último contato de qualquer tipo por dupla: a memória da linha */
  contatos?: Record<string, Interacao>;
  chamados?: readonly ChamadoDeApoio[];
  encerramentos?: ReadonlySet<string>;
  alertas?: AlertaPedido[];
}): ItemDaFila[] {
  const acompanhar = paraAcompanhar(duplas, eventos, nudges, hoje, encerramentos);
  const itemPorDupla = new Map(acompanhar.map((it) => [it.duplaId, it]));
  const ordemFila = new Map(acompanhar.map((it, n) => [it.duplaId, n]));
  const linhas: { linha: LinhaFila; ordem: number[] }[] = [];

  for (const d of duplas) {
    const saude = saudadeDaDupla(d, eventos, hoje);
    const item = itemPorDupla.get(d.id);
    const pedeApoio = saude.apoio.aberto;
    const encerra = item?.motivos.includes("encerramento") ?? false;
    const pedeAcao =
      saude.semaforo === "risco" || (item != null && saude.semaforo !== "ok");
    if (!pedeApoio && !encerra && !pedeAcao) continue;

    const apoio = pedeApoio ? apoioDaDupla(chamados, d.id) : null;
    const bloqueadoAte = lembreteBloqueadoAte(nudges[d.id], hoje);
    const acao: AcaoFila = apoio
      ? { tipo: "apoio", href: apoio.href }
      : encerra
        ? { tipo: "rito" }
        : item
          ? { tipo: "lembrar", caso: casoDoLembrete(item.motivos), bloqueadoAte }
          : { tipo: "ficha" };

    const motivo = motivoDaFila(d, saude, item);

    const plano = planoDaDupla(d, eventos, hoje);
    const intervencao = d.intervencoes
      ?.filter((i) => i.status === "sugerida")
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const avisos = [
      plano ? textoDoPlano(plano) : null,
      intervencao
        ? `Intervenção sugerida em ${diaMes(intervencao.created_at)}`
        : null,
    ].filter((t): t is string => t != null);
    const link: LinkFila | null = plano
      ? { href: plano.href, rotulo: plano.acao }
      : temCartaoDoPlano(d, eventos, hoje)
        ? { href: `/duplas/${d.id}#plano-em-dia`, rotulo: "Ver como ficar em dia" }
        : null;

    // a proposta some no prazo: não pode esperar atrás do "Ver mais"
    const expira = plano?.motivo.motivo.tipo === "expira";
    const rank = apoio
      ? 0
      : expira || (saude.semaforo === "risco" && !encerra)
        ? 1
        : encerra
          ? 4
          : 3;
    linhas.push({
      linha: {
        tipo: "dupla",
        chave: `d-${d.id}`,
        dupla: d,
        saude,
        rank,
        acao,
        motivo,
        memoria: [memoriaDoContato(contatos[d.id]), apoio?.dono ?? null].filter(
          (t): t is string => t != null
        ),
        avisos,
        link,
      },
      // dentro do nível: pedido sem dono, risco antes de atenção, quem nunca foi lembrado, o lembrete
      // mais antigo (vale mesmo depois das 48h), o plano mais urgente e então a ordem da agenda
      ordem: [
        rank,
        apoio && !apoio.semDono ? 1 : 0,
        saude.semaforo === "risco" ? 0 : 1,
        nudges[d.id] ? new Date(nudges[d.id].created_at).getTime() : 0,
        plano?.motivo.rank ?? Number.MAX_SAFE_INTEGER,
        ordemFila.get(d.id) ?? Number.MAX_SAFE_INTEGER,
      ],
    });
  }

  const pedidos = [...alertas]
    .sort((a, b) => b.diasParado - a.diasParado)
    .map((alerta) => ({
      linha: {
        tipo: "pedido",
        chave: `p-${alerta.solicitacaoId}`,
        rank: 2,
        alerta,
      } as const,
      ordem: [2],
    }));

  return [...linhas, ...pedidos]
    .sort((a, b) => {
      for (let i = 0; i < Math.min(a.ordem.length, b.ordem.length); i++)
        if (a.ordem[i] !== b.ordem[i]) return a.ordem[i] - b.ordem[i];
      return 0;
    })
    .map((x) => x.linha);
}

/** Plano e recesso das duplas que não têm linha na fila: uma dupla, uma linha. */
export function planosForaDaFila(
  fila: readonly ItemDaFila[],
  duplas: Dupla[],
  eventos: CicloEvento[],
  hoje: Date
) {
  const naFila = new Set(
    fila.flatMap((i) => (i.tipo === "dupla" ? [i.dupla.id] : []))
  );
  return precisaDeVoce({
    duplas: duplas.filter((d) => !naFila.has(d.id)),
    eventos,
    hoje: toDateStr(hoje),
  });
}
