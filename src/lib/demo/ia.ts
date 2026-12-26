"use server";

// Assistente na /demo: sem provider nem API — mas os cards da genUI
// direta saem pelo MESMO caminho da rota real (projetarResumo/projetarFicha
// → uiDaTool) a partir do dataset evergreen, então o visitante vê a
// experiência de verdade com números de exemplo. O texto é honesto
// ("na demonstração…") e as intenções cobertas são as que o dataset
// responde; o resto cai na resposta enlatada do cliente (null).

import {
  projetarFicha,
  projetarResumo,
  projetarSintese,
} from "@/lib/ia/tools";
import type { DuplaIa } from "@/lib/ia/queries";
import {
  agregarPessoasBi,
  type DimensaoPessoasBi,
  type FiltrosPessoasBi,
  type PessoaBi,
} from "@/lib/ia/pessoas-bi";
import {
  escopoDaProposta,
  montarPlanoEmDia,
  type PlanoAplicavel,
} from "@/lib/plano-em-dia";
import { exigenciasDoCenario, simularCenariosPlano } from "@/lib/plano-cenarios";
import { montarDocCombinado } from "@/lib/plano-roteiros";
import {
  DIAS_SEMANA_LABELS,
  diaSemanaDe,
  formatDiaHora,
  gradeCombinada,
  toDateStr,
} from "@/lib/ciclo";
import { cruzarHorarios } from "@/lib/horarios-em-comum";
import type {
  AppRole,
  Disponibilidade,
  Dupla,
  DuplaPlanoEscopo,
  Trilha,
} from "@/lib/types";
import { uiDaTool, type UiBloco } from "@/lib/ia/ui";
import { leituraAderencia } from "@/lib/relatorios/leituras-aderencia";
import { resumoAderencia } from "@/lib/relatorios/operacional";
import { PERGUNTAS } from "@/lib/ajuda/conteudo";
import { assuntoDelicado } from "@/lib/liza-humor";
import { normaliza } from "@/lib/utils";
import { novoUuid } from "@/lib/uuid";
import { getDemoData } from "./data";
import { demoRole } from "./mode";
import { EXEMPLO_PASSOS_REGULARIZACAO } from "@/components/campanha/shared/fixtures";
import { demoJovemJornada } from "./forms-data";
import {
  demoCicloEventos,
  demoCronogramas,
  demoDuplas,
  demoJovemDuplas,
  demoJovemEncaminhamentos,
  demoJovemEncontros,
  demoJovemPlano,
  demoMentorados,
  demoPessoalMap,
  demoPessoas,
  demoSolicitacoesVisiveis,
} from "./queries";

type RespostaDemo = { content: string; ui: UiBloco[] };

// ---------- regularização (Deixa em dia) ----------

const REGULARIZAR_RE =
  /regulariz|n[aã]o consegui registrar|esqueci de registrar|deixa em dia|colocar em dia|p[oô]r em dia/;

/** A dupla de exemplo que a página demo do wizard aceita
 *  (/campanha/anistia/dupla-exemplo-1, só pro mentor DPP). */
const DEMO_REGULARIZACAO = {
  dupla_id: "dupla-exemplo-1",
  mentorado: "Matheus",
  turma: "T1",
} as const;

/** Payload no formato da tool regularizacao_periodo: os passos são os
 *  selecionáveis das fixtures do wizard demo (mesma régua do wizard:
 *  nem realizado nem já regularizado), então card e wizard batem. */
function regularizacaoDemo() {
  const passos = EXEMPLO_PASSOS_REGULARIZACAO.filter(
    (x) => !x.realizadoFactual && !x.jaRegularizado
  ).map((x) => x.numero);
  return {
    disponivel: passos.length > 0,
    total_duplas: passos.length > 0 ? 1 : 0,
    total_passos: passos.length,
    duplas: passos.length > 0 ? [{ ...DEMO_REGULARIZACAO, passos }] : [],
  };
}

const STAFF = ["coordenacao", "supervisor"];

const sugestoes = (itens: string[]) =>
  `\n\n\`\`\`sugestoes\n${JSON.stringify(itens)}\n\`\`\``;

// ---------- ajuda do jovem ----------

// palavras-vazia da busca do FAQ — a forma da pergunta ("o que é…",
// "como funciona…") casaria com qualquer resposta e aposentaria o
// placar; só o tema pontua
const AJUDA_VAZIAS = new Set([
  "que", "como", "qual", "quais", "quem", "onde", "quando", "funciona",
  "pra", "para", "por", "sobre", "essa", "esse", "isso", "isto", "voce",
  "você", "meu", "minha", "meus", "minhas", "uma", "uns", "ser", "sao",
  "são", "tem", "ter", "diz",
]);

// sigla → a forma por extenso que a ajuda escreve: o FAQ oficial fala
// "plano de desenvolvimento", nunca "PDM" — sem a expansão a busca não
// acha a entrada certa
const AJUDA_SIGLAS: Record<string, string[]> = {
  pdm: ["pdm", "plano", "desenvolvimento"],
};

/** FAQ oficial do jovem → card "Ajuda do Realiza" (mesmo uiDaTool da
 *  rota real): placar = termos do tema achados no texto pergunta +
 *  resposta, top 3. Null quando nada pontua — a resposta honesta assume. */
function uiAjuda(pergunta: string): UiBloco | null {
  // quebra em tudo que não é letra/dígito: "pdm?" precisa virar "pdm"
  const termos = normaliza(pergunta)
    .split(/[^a-z0-9]+/)
    .flatMap((t) => AJUDA_SIGLAS[t] ?? [t])
    .filter((t) => t.length > 2 && !AJUDA_VAZIAS.has(t));
  const ranqueadas = PERGUNTAS.filter((x) => x.papeis.includes("mentorado"))
    .map((x) => ({
      x,
      score: termos.filter((t) =>
        normaliza(`${x.pergunta} ${x.resposta}`).includes(t)
      ).length,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  if (!ranqueadas.length) return null;
  return uiDaTool("ajuda_faq", {
    respostas: ranqueadas.map(({ x }) => ({
      pergunta: x.pergunta,
      resposta: x.resposta,
    })),
  });
}

// primeiro nome normalizado pra casar com o texto da pergunta — "Kauã" e
// "kaua" viram a mesma chave; o length>1 nos callers evita inicial solta
/** Cartão de confirmação igual ao da vida real, com o Confirmar simulado: o
 *  visitante sente o gesto inteiro sem nada ser gravado. */
const confirmacaoDemo = (
  tool: string,
  resumo: string,
  textos?: { rotulo: string; texto: string }[]
): UiBloco => ({
  kind: "confirmacao",
  confirmacao_id: novoUuid(),
  tool,
  args: {},
  resumo,
  textos,
  expira_em_minutos: 10,
  simulada: true,
});

const nomeDe = (x: { nome: string; nome_social: string | null } | null | undefined) =>
  x?.nome_social ?? x?.nome ?? null;

const NAO_ACONTECEU_RE =
  /n[aã]o (aconteceu|rolou|apareceu|veio|teve encontro)|faltou/;
const PEDE_COMBINADO_RE =
  /(anota|cria|adiciona|registra|combina)\w*\b.*(combinado|que (?:el[ea]|[ao]) |vai )|^\s*(novo )?combinado\b.*:/;
const PEDE_HORARIOS_RE =
  /hor[aá]rios? .*(bat|comum|livre|jovem)|quando (d[aá]|posso|podemos).*(marcar|encontr)|que dia .*(?<!\p{L})(marcar|encontrar|bate|d[aá] (?:pra|para)|livre|pode)(?!\p{L})|(?:quando|que horas) .*(?<!\p{L})(pode|livre)(?!\p{L})/u;
// "a marca" e "minha agenda" são nome, não pedido; "desmarca" é o contrário
const PEDE_AGENDA_RE =
  /(?<!\p{L})(?:(?<!(?<!\p{L})(?:a|na|da|minha|sua|nossa) )(?:re)?(?:marca|agenda)|(?:re)?(?:marcar|marque|agendar|agende))(?!\p{L})/u;
const DIA_RE =
  /\d{1,2}\/\d{1,2}|(?<!\p{L})(segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo|hoje|amanh[aã])(?!\p{L})/u;
// o dia vem colado: "pode me mostrar a agenda de quinta" não é disponibilidade
const PODE_NO_DIA_RE =
  /(?<!\p{L})(pode|consegue|(?:t[aá]|est[aá]) livre) (?:(?:na|no) )?(segunda|ter[cç]a|quarta|quinta|sexta|s[aá]bado|domingo)/u;

/** A data pedida (YYYY-MM-DD): dd/mm, hoje, amanhã ou o próximo dia da
 *  semana com esse nome. */
function diaPedido(p: string, hoje: string): string | null {
  const somar = (n: number) =>
    toDateStr(new Date(Date.parse(`${hoje}T12:00:00-03:00`) + n * 86_400_000));
  const numerica = p.match(/(\d{1,2})\/(\d{1,2})/);
  if (numerica) {
    const [d, m] = [numerica[1].padStart(2, "0"), numerica[2].padStart(2, "0")];
    const ano = Number(hoje.slice(0, 4));
    // 05/01 pedido em dezembro é do ano que vem
    const data = `${`${ano}-${m}-${d}` < hoje ? ano + 1 : ano}-${m}-${d}`;
    return Number.isNaN(Date.parse(data)) ? null : data;
  }
  const semAcento = normaliza(p);
  if (/\bdepois de amanha\b/.test(semAcento)) return somar(2);
  if (/\bamanha\b/.test(semAcento)) return somar(1);
  if (/\bhoje\b/.test(semAcento)) return hoje;
  const nomes = ["domingo", "segunda", "terca", "quarta", "quinta", "sexta", "sabado"];
  const alvo = nomes.findIndex((n) => new RegExp(`\\b${n}\\b`).test(semAcento));
  if (alvo < 0) return null;
  for (let i = 1; i <= 7; i++) {
    const data = somar(i);
    if (new Date(`${data}T12:00:00Z`).getUTCDay() === alvo) return data;
  }
  return null;
}

/** "19h", "19h30", "14:30" e "às 19" → HH:mm. */
function horaPedida(p: string): string | null {
  const m =
    p.match(/(?<![\d/])(\d{1,2})\s*(?:h|:)\s*(\d{2})?/) ??
    p.match(/(?<!\p{L})[àa]s (\d{1,2})(?![\d/])/u) ??
    p.match(/(?<![\d/])(\d{1,2})(?= d[ae] (?:manh[aã]|tarde|noite))/);
  if (!m || Number(m[1]) > 23 || Number(m[2] ?? 0) > 59) return null;
  // "7 da noite" é 19h
  const h = Number(m[1]);
  const hora = h < 12 && /d[ae] (tarde|noite)/.test(p) ? h + 12 : h;
  return `${String(hora).padStart(2, "0")}:${m[2] ?? "00"}`;
}

/** O que foi combinado, sem o comando em volta. Vazio quando a frase só pede
 *  pra criar. */
function textoDoCombinado(pergunta: string): string {
  // a escolha da dupla devolve a frase com "(Nome)" no fim
  const frase = pergunta.replace(/\s*\([^)]*\)\s*$/, "");
  const achado =
    // o espaço depois dos dois-pontos separa do horário "19:30"
    frase.match(/combinado[^:]{0,40}:\s+(.+)$/i) ??
    frase.match(/(?<!\p{L})que\s+(.+)$/iu) ??
    frase.match(
      /combinado(?:\s+(?:pr[ao]|para\s+[ao]|d[ao]|com(?:\s+[ao])?)\s+\p{L}+)?[\s,]+(?!(?:pr[ao]|para|d[ao]|com)(?!\p{L}))(.+)$/iu
    );
  return (achado?.[1] ?? "")
    .replace(/^de\s+/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
}

/** Pedidos em que a pessoa manda a Liza FAZER ou preparar algo da dupla. Vem
 *  antes dos blocos de consulta: "marca que não aconteceu" tem a palavra
 *  encontro, mas não é pedido de agenda. */
function acaoDaDuplaDemo(
  pergunta: string,
  role: AppRole,
  duplas: DuplaIa[],
  eventos: ReturnType<typeof demoCicloEventos>
): RespostaDemo | null {
  const p = pergunta.toLowerCase();
  const ehMentor = role === "mentor_dpp";
  const ehMentorDeAlguem = ehMentor || role === "mentor_especialista";
  // a ordem importa: "marca que o encontro de quinta não aconteceu" também
  // casa com agendar, e "o jovem não veio" também fala de encontro
  const intencao =
    ehMentorDeAlguem && NAO_ACONTECEU_RE.test(p)
      ? "nao_aconteceu"
      : /s[ií]ntese|sintetiz|evolu[ií]|resum\w* (?:d?os )?encontros|prepar\w* (?:pr[ao]|o) (?:pr[oó]ximo )?encontro/.test(p)
        ? "sintese"
        : ehMentorDeAlguem && PEDE_COMBINADO_RE.test(p)
          ? "combinado"
          : ehMentor && PEDE_HORARIOS_RE.test(p)
            ? "horarios"
            : ehMentor && PEDE_AGENDA_RE.test(p) && DIA_RE.test(p)
              ? "agendar"
              : ehMentor && PODE_NO_DIA_RE.test(p)
                ? "horarios"
                : null;
  if (!intencao) return null;

  // o jovem pode ter dupla nas duas trilhas, com o mesmo nome: vale a DPP, e a
  // especialista só quando não há outra (lá horário sai da sessão)
  const dpp = duplas.filter((d) => d.trilha !== "especialista");
  const opcoes =
    dpp.length || intencao === "horarios" || intencao === "agendar" ? dpp : duplas;
  if (!opcoes.length) return null;
  const alvo =
    resolverDuplaNomeada(pergunta, opcoes) ?? (opcoes.length === 1 ? opcoes[0] : null);
  if (!alvo) {
    return {
      content: `\`\`\`escolha\n${JSON.stringify({
        pergunta: "De qual dupla?",
        opcoes: opcoes.slice(0, 5).map((d) => {
          const nome = nomeDe(d.mentorado) ?? "Dupla";
          return {
            rotulo: nome,
            detalhe: STAFF.includes(role) ? `com ${nomeDe(d.mentor)}` : d.turma,
            valor: `${pergunta.replace(/[?.!]+$/, "")} (${nome})`,
          };
        }),
      })}\n\`\`\``,
      ui: [],
    };
  }
  const jovem = nomeDe(alvo.mentorado) ?? "o jovem";
  const curto = jovem.split(" ")[0];
  const agora = new Date();

  if (intencao === "sintese") {
    const encs = alvo.encontros as unknown as Dupla["encontros"];
    const registros = encs.flatMap((e) =>
      e.registro
        ? [
            {
              atividades: e.registro.atividades ?? [],
              avaliacao: e.registro.avaliacao,
              dificuldade: e.registro.dificuldade,
              precisa_apoio: e.registro.precisa_apoio,
              proximo_passo: e.registro.proximo_passo ?? null,
              created_at: e.realizado_em ?? "",
              encontro: {
                numero: e.numero,
                data_hora: e.data_hora,
                realizado_em: e.realizado_em,
              },
            },
          ]
        : []
    );
    const combinados = (
      (alvo as unknown as Dupla).encaminhamentos ?? []
    ) as unknown as Parameters<typeof projetarSintese>[2];
    const dados = projetarSintese(
      projetarFicha(alvo, eventos),
      registros as Parameters<typeof projetarSintese>[1],
      combinados,
      toDateStr(agora)
    );
    const ui = uiDaTool("sintese_encontros", dados);
    const falta = dados.encontros.sem_registro;
    const partes = [
      `${curto} já fez ${dados.encontros.realizados} encontros${dados.pedidos_de_apoio ? ` e pediu apoio em ${dados.pedidos_de_apoio}` : ""}.`,
      falta.length
        ? `Falta o registro do ${falta.map((n) => `${n}º`).join(" e do ")}: com ele a síntese fica completa.`
        : dados.combinados.pendentes
          ? "Vale abrir a próxima conversa pelos combinados que seguem abertos."
          : "Está tudo registrado.",
      "O que você escreveu nos registros fica só na ficha.",
    ];
    return {
      content: `${partes.join(" ")}${sugestoes(ehMentor ? [`Que horários batem com ${curto}?`, "Escreva um lembrete pra dupla"] : ["Resumo da semana"])}`,
      ui: ui ? [ui] : [],
    };
  }

  if (intencao === "horarios") {
    const base = getDemoData();
    const cheia = base.duplas.find((d) => d.id === alvo.id);
    const r = cruzarHorarios({
      mentor:
        base.mentorProfiles.find((m) => m.profile_id === cheia?.mentor.id)
          ?.disponibilidade ?? null,
      jovem: cheia?.mentorado.disponibilidade ?? null,
      agora,
      dias: 7,
      marcados: base.duplas
        .filter((d) => d.mentor.id === cheia?.mentor.id)
        .flatMap((d) => d.encontros),
    });
    const ui = uiDaTool("horarios_em_comum", {
      dupla_id: alvo.id,
      mentorado: jovem,
      ...r,
    });
    return {
      content: r.janelas.some((j) => !j.ocupada)
        ? `Toque em um horário e eu preparo o encontro.${sugestoes(["Próximos encontros"])}`
        : `Posso escrever a mensagem pra vocês combinarem.${sugestoes(["Próximos encontros"])}`,
      ui: ui ? [ui] : [],
    };
  }

  if (intencao === "agendar") {
    const dia = diaPedido(p, toDateStr(agora));
    const hora = horaPedida(p);
    // remarcar muda o encontro que está marcado, não abre o seguinte
    const marcado = /remar[cq]/.test(p)
      ? alvo.encontros
          .filter(
            (e) =>
              (e.status === "agendado" || e.status === "remarcado") &&
              e.data_hora != null &&
              e.data_hora >= agora.toISOString()
          )
          .sort((a, b) => String(a.data_hora).localeCompare(String(b.data_hora)))[0]
      : undefined;
    const proximo =
      Math.max(
        0,
        ...alvo.encontros
          .filter((e) => e.status !== "cancelado")
          .map((e) => e.numero)
      ) + 1;
    if (!hora || !dia) {
      // "amanhã" não é período da manhã
      const horas = /(?<!\p{L})manh[aã](?!\p{L})/u.test(p)
        ? [9, 10, 11]
        : /tarde/.test(p)
          ? [14, 15, 16]
          : [18, 19, 20];
      return {
        content: `\`\`\`escolha\n${JSON.stringify({
          pergunta: "Que horas fica melhor?",
          opcoes: horas.map((h) => ({
            rotulo: `${h}h`,
            valor: `${pergunta.replace(/[?.!]+$/, "")}, às ${h}h`,
          })),
        })}\n\`\`\``,
        ui: [],
      };
    }
    const iso = `${dia}T${hora}:00-03:00`;
    const linkMarcado = getDemoData()
      .duplas.flatMap((d) => d.encontros)
      .find((e) => e.id === marcado?.id)?.link;
    const semana = DIAS_SEMANA_LABELS[diaSemanaDe(dia)].toLowerCase();
    return {
      content: `Confira e confirme no cartão. ${curto} recebe o aviso na hora.`,
      ui: [
        confirmacaoDemo(
          "agendar_encontro",
          marcado
            ? `Remarcar o ${marcado.numero}º encontro com ${jovem}, de ${formatDiaHora(marcado.data_hora!)} para ${semana}, ${formatDiaHora(iso)}${linkMarcado ? `\nLink da chamada: continua o mesmo (${linkMarcado}).` : ""}`
            : `Agendar o ${proximo}º encontro com ${jovem} em ${semana}, ${formatDiaHora(iso)}`
        ),
      ],
    };
  }

  if (intencao === "nao_aconteceu") {
    const vencido = alvo.encontros
      .filter(
        (e) =>
          (e.status === "agendado" || e.status === "remarcado") &&
          e.data_hora != null &&
          e.data_hora < agora.toISOString()
      )
      .sort((a, b) => String(b.data_hora).localeCompare(String(a.data_hora)))[0];
    if (!vencido) {
      return {
        content: `${curto} não tem encontro vencido esperando resposta: todos os que passaram já estão resolvidos.${sugestoes(["Próximos encontros"])}`,
        ui: [],
      };
    }
    return {
      content: `Separei o encontro que passou. Depois de confirmar, posso procurar um novo horário.${sugestoes([`Que horários batem com ${curto}?`])}`,
      ui: [
        confirmacaoDemo(
          "marcar_nao_aconteceu",
          `Marcar que o ${vencido.numero}º encontro com ${jovem}, de ${formatDiaHora(vencido.data_hora!)}, não aconteceu`
        ),
      ],
    };
  }

  const texto = textoDoCombinado(pergunta);
  if (!texto) {
    return {
      content: `O que ficou combinado com ${curto}? Escreva assim: "anota o combinado de ${curto}: refazer o currículo".`,
      ui: [],
    };
  }
  const feitos = alvo.encontros.filter((e) => e.status === "realizado");
  const numero = Math.max(1, ...feitos.map((e) => e.numero));
  return {
    content: `Confira se ficou como vocês combinaram. ${curto} vê na página de início.`,
    ui: [
      confirmacaoDemo(
        "criar_combinado",
        `Criar combinado pra ${jovem}, no ${numero}º encontro`,
        [
          {
            rotulo: "Combinado",
            texto: `${texto.charAt(0).toUpperCase()}${texto.slice(1)}`,
          },
        ]
      ),
    ],
  };
}

const primeiroNome = (nome: string | null | undefined) =>
  normaliza((nome ?? "").split(" ")[0]);

/** "a dupla da Bia" / "a do Ricardo" → a dupla cujo primeiro nome do
 *  mentorado (nome_social primeiro) ou do mentor aparece no pedido. O
 *  mentorado desempata (é como a equipe nomeia a dupla); null quando
 *  nenhum nome casa — o chamador decide o fallback. */
function resolverDuplaNomeada(
  pergunta: string,
  duplas: DuplaIa[]
): DuplaIa | null {
  const pn = normaliza(pergunta);
  const nomeia = (nome: string | null | undefined) => {
    const n = primeiroNome(nome);
    // palavra inteira: "Ana" não está em "semana"
    return n.length > 1 && new RegExp(`(?<![a-z0-9])${n}(?![a-z0-9])`).test(pn);
  };
  return (
    duplas.find((d) => nomeia(d.mentorado?.nome_social ?? d.mentorado?.nome)) ??
    duplas.find((d) => nomeia(d.mentor?.nome_social ?? d.mentor?.nome)) ??
    null
  );
}

/** Universo do BI no recorte que a persona enxerga — a mesma montagem do
 *  getPessoasBiIa real, só que sobre as queries demo (que já escopam por
 *  papel e devolvem o mapa pessoal vazio fora da coordenação). O jovem
 *  conta pela ficha de mentorado, nunca pela conta de login. */
function pessoasBiDemo(role: AppRole): PessoaBi[] {
  const pessoalProf = demoPessoalMap(role, "profiles_pessoal");
  const pessoalMent = demoPessoalMap(role, "mentorados_pessoal");
  const trilhas = new Map<string, Set<Trilha>>();
  const add = (id: string | null | undefined, t: Trilha | null | undefined) => {
    if (!id || (t !== "dpp" && t !== "especialista")) return;
    const s = trilhas.get(id) ?? new Set<Trilha>();
    s.add(t);
    trilhas.set(id, s);
  };
  for (const d of demoDuplas(role)) {
    if (d.status !== "ativa" && d.status !== "pausada") continue;
    add(d.mentor?.id, d.trilha);
    add(d.mentorado?.id, d.trilha);
  }
  const pessoas: PessoaBi[] = [];
  for (const p of demoPessoas(role)) {
    // conta de jovem fora — ela existe só porque a ficha em mentorados a
    // representa; inativas ficam pro filtro incluir_inativas (a demo não
    // pergunta por elas)
    if (p.role === "mentorado" || !p.ativo) continue;
    const efetivos = new Set(
      [p.role, ...(p.papeis ?? [])].filter((r): r is AppRole => r != null)
    );
    const vivas = new Set<Trilha>(trilhas.get(p.id) ?? []);
    if (efetivos.has("mentor_dpp")) vivas.add("dpp");
    if (efetivos.has("mentor_especialista")) vivas.add("especialista");
    const sens = pessoalProf.get(p.id);
    pessoas.push({
      id: p.id,
      nome: (p.nome_social || p.nome || "Sem nome").trim(),
      papel: p.role,
      papeis: [...efetivos],
      trilhas: [...vivas],
      uf: p.uf?.toUpperCase() ?? null,
      genero: sens?.genero ?? null,
      data_nascimento: sens?.data_nascimento ?? null,
    });
  }
  for (const m of demoMentorados(role)) {
    if ((m.situacao ?? "ativo") !== "ativo") continue;
    const sens = pessoalMent.get(m.id);
    pessoas.push({
      id: m.id,
      nome: (m.nome_social || m.nome || "Sem nome").trim(),
      papel: "mentorado",
      papeis: ["mentorado"],
      trilhas: [...(trilhas.get(m.id) ?? [])],
      uf: m.uf?.toUpperCase() ?? null,
      genero: sens?.genero ?? null,
      data_nascimento: sens?.data_nascimento ?? null,
    });
  }
  return pessoas;
}

export async function responderDemoIa(
  pergunta: string
): Promise<RespostaDemo | null> {
  const role = await demoRole();
  if (!role) return null;
  const p = pergunta.toLowerCase();
  const duplas = demoDuplas(role).filter((d) =>
    ["ativa", "pausada"].includes(d.status)
  ) as unknown as DuplaIa[];
  const eventos = demoCicloEventos();

  // assunto delicado vem antes de qualquer cartão: "ele quer desistir da
  // dupla" não é pedido de ficha
  if (assuntoDelicado(pergunta)) {
    return role === "mentorado"
      ? {
          content: `Sinto muito que você esteja passando por isso, e que bom que você contou. Você não precisa resolver sozinho(a): quem acompanha você no programa pode ajudar.\n\n[Pedir ajuda agora](/jovem/ajuda)\n\nSe houver risco imediato, ligue **188** (CVV, 24 horas, de graça) ou **192** (SAMU).`,
          ui: [],
        }
      : {
          content: `Obrigada por trazer isso. Agora o mais importante é a pessoa não ficar sozinha com o problema:\n\n1. **Escute sem julgar** e sem prometer solução.\n2. **Avise a equipe hoje**, mesmo na dúvida: o apoio é dela, não só seu.\n3. **Combine quando vocês se falam de novo.**\n\n[Pedir apoio à equipe](/chamados)\n\nSe houver risco imediato, ligue **188** (CVV, 24 horas, de graça) ou **192** (SAMU).${sugestoes(["Escreva uma mensagem de acolhimento"])}`,
          ui: [],
        };
  }

  if (role !== "mentorado") {
    const acao = acaoDaDuplaDemo(pergunta, role, duplas, eventos);
    if (acao) return acao;
  }

  // templates do cap. 14 (REALIZA-388): mesmo desenho da rota real — sem
  // a dupla nomeada no pedido a escolha vem primeiro; com ela, o rascunho
  // sai com os dados demo da dupla (nomes e números de exemplo). O gatilho
  // é o slug no pedido ("personalizar o template mensagem-…"): palavra
  // solta tipo "encaminhamento" não basta
  const slugDemo = /mensagem-preparacao|preparac|preparaç/.test(p)
    ? "mensagem-preparacao"
    : /mensagem-indicadas|indicad/.test(p)
      ? "mensagem-indicadas"
      : /mensagem-encaminhamento|encaminhamento/.test(p)
        ? "mensagem-encaminhamento"
        : null;
  if (
    role !== "mentorado" &&
    slugDemo &&
    /template|personaliz|modelo|pedido|pede/.test(p)
  ) {
    const d =
      resolverDuplaNomeada(pergunta, duplas) ??
      (duplas.length === 1 ? duplas[0] : null);
    const rotuloTemplate =
      slugDemo === "mensagem-preparacao"
        ? "mensagem de preparação"
        : slugDemo === "mensagem-indicadas"
          ? "mensagem pras pessoas indicadas"
          : "mensagem de encaminhamento";
    if (!d) {
      return {
        content:
          `Na demonstração a Liza perguntaria qual dupla antes de montar o texto, como faria com os seus dados.\n\n` +
          `\`\`\`escolha\n${JSON.stringify({
            pergunta: `Pra qual dupla eu monto a ${rotuloTemplate}?`,
            opcoes: duplas.slice(0, 5).map((x) => ({
              rotulo: `${x.mentorado?.nome_social ?? x.mentorado?.nome ?? "dupla"} · ${x.mentor?.nome_social ?? x.mentor?.nome ?? "mentor"}`,
              detalhe: x.turma,
              valor: `pedido: personaliza a ${rotuloTemplate} pra dupla d${
                primeiroNome(x.mentorado?.nome_social ?? x.mentorado?.nome).endsWith("a")
                  ? "a"
                  : "o"
              } ${primeiroNome(x.mentorado?.nome_social ?? x.mentorado?.nome)}`,
            })),
          })}\n\`\`\`${sugestoes(["Como está minha dupla?", "Resumo da semana"])}`,
        ui: [],
      };
    }
    const jovem = d.mentorado?.nome_social ?? d.mentorado?.nome ?? "jovem";
    const jovemPrimeiro = jovem.split(" ")[0];
    const mentor = d.mentor?.nome_social ?? d.mentor?.nome ?? "seu mentor";
    const numero = d.mentorado?.whatsapp ?? null;
    const proximo = d.encontros
      .filter(
        (e) =>
          (e.status === "agendado" || e.status === "remarcado") &&
          e.data_hora &&
          e.data_hora > new Date().toISOString()
      )
      .sort((a, b) => String(a.data_hora).localeCompare(String(b.data_hora)))[0];
    const fmtDiaHora = (iso: string | null | undefined) =>
      iso
        ? new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "America/Sao_Paulo",
          }).format(new Date(iso))
        : null;
    const fmtDia = (iso: string | null | undefined) =>
      iso
        ? new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            timeZone: "America/Sao_Paulo",
          }).format(new Date(iso))
        : null;
    // a ficha demo veio como DuplaIa (projeção mínima da IA) — os
    // encaminhamentos completos ficam no Dupla original do dataset
    const pendente = ((d as unknown as Dupla).encaminhamentos ?? []).find(
      (e) => e.status === "pendente"
    );
    const texto =
      slugDemo === "mensagem-preparacao"
        ? `${jovemPrimeiro}, seja muito bem-vindo(a) à mentoria!\n\nMuito prazer, meu nome é ${mentor} e vou ser seu(sua) mentor(a) ao longo do ciclo, com 16 encontros. Estou animado com essa jornada.\n\nPara o nosso primeiro encontro, preciso de três coisas:\n\n1. Os nomes e contatos de pelo menos três amigos e três familiares (e três colegas de trabalho, se você estiver trabalhando). Vou enviar a cada uma um link pra responder duas perguntas rápidas sobre você. Avise essas pessoas de que o link vai chegar.\n2. Um resumo da sua história de vida, pessoal e profissional, em ordem cronológica. Não precisa me enviar: guarde pra conversarmos no encontro.\n3. A sua Roda da Vida respondida na plataforma.\n\nFaça as tarefas com calma. Tudo o que você compartilhar comigo é confidencial. Qualquer dúvida, é só me chamar. Até logo!`
        : slugDemo === "mensagem-indicadas"
          ? `Prezada Maria,\n\nMeu nome é ${mentor}. ${jovemPrimeiro} está participando do Programa de Mentoria Social do Instituto Realiza.vc e eu sou o(a) mentor(a) que vai acompanhá-lo(a) nessa jornada.\n\nPara ajudar nesse trabalho, peço a sua colaboração respondendo a duas perguntas rápidas pelo link: https://realiza.vc/t/exemplo. Se puder, até a próxima semana.\n\nO seu nome foi indicado pelo(a) próprio(a) ${jovemPrimeiro}. Não há obrigação de responder, mas a sua contribuição ajuda muito. As respostas serão lidas apenas por mim e, ao comentá-las, não indicarei quem disse o quê.\n\n1. O que você considera pontos fortes d${jovemPrimeiro.endsWith("a") ? "a" : "o"} ${jovemPrimeiro}, na vida pessoal e profissional?\n2. Em quais aspectos ele(a) precisaria melhorar pra obter mais resultados?`
          : `${jovemPrimeiro},\n\nGostei muito da nossa conversa. A sua abertura vai fazer diferença no nosso trabalho.\n\nSempre que a conversa gerar alguma reflexão, anote e traga no próximo encontro. Se for algo urgente, me chame antes.\n\nPróxima tarefa: ${pendente?.descricao ?? "revisar os combinados do último encontro"}. Prazo: ${fmtDia(pendente?.prazo) ?? "até o próximo encontro"}.\n\nNosso próximo encontro: ${fmtDiaHora(proximo?.data_hora) ?? "a combinar"}, já agendado na plataforma.\n\nAbraço!`;
    return {
      content:
        `Na demonstração os dados são de exemplo: com os seus dados a Liza usa nomes, contatos${slugDemo === "mensagem-indicadas" ? " e os links de cada indicada" : ", tarefas e agenda"} da própria plataforma.\n\n` +
        `\`\`\`rascunho\n${JSON.stringify({
          canal: "whatsapp",
          para:
            slugDemo === "mensagem-indicadas"
              ? `Maria (pessoa indicada d${jovemPrimeiro.endsWith("a") ? "a" : "o"} ${jovemPrimeiro}, exemplo)`
              : `${jovem} (mentorado)`,
          ...(numero && slugDemo !== "mensagem-indicadas" ? { numero } : {}),
          texto,
        })}\n\`\`\`${sugestoes(["Como está minha dupla?", "Próximos encontros"])}`,
      ui: [],
    };
  }

  // o rascunho é fala de staff pra dupla ("Oi, pessoal!") — pro mentorado
  // cai no bloco próprio abaixo em vez de um texto sem sentido pra ele
  if (role !== "mentorado" && /mensagem|lembrete|escrev|rascunho|convite/.test(p)) {
    const d = duplas[0];
    const jovem = d?.mentorado?.nome?.split(" ")[0] ?? "pessoal";
    return {
      content: `Montei um rascunho de exemplo pra você ajustar e enviar.\n\n\`\`\`rascunho\n${JSON.stringify(
        {
          canal: "whatsapp",
          para: d?.mentorado?.nome ?? "a dupla",
          texto: `Oi, ${jovem}! Passando pra lembrar do nosso próximo encontro. Se precisar remarcar, me avisa por aqui que a gente acha outro horário. Até lá!`,
        }
      )}\n\`\`\`${sugestoes(["Próximos encontros", "Como está minha dupla?"])}`,
      ui: [],
    };
  }

  // emitir link de instrumento (527): na vida real a escrita passa pelo
  // card de confirmação e o "feito" mostra o link com Copiar + WhatsApp
  // (repasse pro mentor quando o jovem não tem número). Na demo não há
  // token — o texto conta o gesto em vez de inventar URL
  if (
    role !== "mentorado" &&
    /emit|link/.test(p) &&
    /roda|vis[aã]o|pdm|metas|instrumento|formul[aá]rio/.test(p)
  ) {
    return {
      content: `Na demonstração o link sairia pelo card de confirmação: depois do "sim" ele já mostra o link pronto com Copiar e o botão de WhatsApp pra enviar direto pra pessoa (ou pro mentor repassar quando ela não tem número cadastrado).${sugestoes(["Como está minha dupla?", "Próximos encontros"])}`,
      ui: [],
    };
  }

  // regularização (Deixa em dia, Wave B): mesmo projetor da rota real
  // (uiDaTool → card "regularizacao"). Só o mentor DPP da demo: a página
  // demo do wizard só abre a dupla de exemplo dele; pra outra persona o
  // card prometeria um wizard que dá 404. Roda antes do "ficar em dia",
  // que casaria com "colocar em dia".
  if (role === "mentor_dpp" && REGULARIZAR_RE.test(p)) {
    const ui = uiDaTool("regularizacao_periodo", regularizacaoDemo());
    if (ui) {
      const n = ui.kind === "regularizacao" ? ui.total_passos : 0;
      return {
        content: `Na demonstração, a dupla do ${DEMO_REGULARIZACAO.mentorado} tem **${n} passos** que dá pra regularizar. Use o botão do card pra abrir o passo a passo.${sugestoes(["Como minha dupla fica em dia?", "O que falta registrar?"])}`,
        ui: [ui],
      };
    }
  }

  // catch-up (REALIZA-397): o plano sai do mesmo planner da ficha — roda
  // antes do branch de agenda, que casaria com "adiantar encontros". A
  // dupla nomeada no pedido ("e a dupla do Caio?") resolve antes de
  // iterar: mostrar a primeira atrasada de outra seria atribuição errada,
  // e quem já está em dia ou fora do "ficar em dia" ganha resposta honesta
  // em vez do plano emprestado
  if (
    role !== "mentorado" &&
    /fi(?:car|ca|co|camos) em dia|atrasad|recupera|adiant|plano d[ae] recupera|plano pra ficar/.test(p)
  ) {
    // mesmo payload da tool plano_em_dia (src/lib/ia/tools.ts): grade,
    // recessos pendentes e o rascunho do combinado saem dos mesmos dados
    // do contextoPlano — o card demo mostra o bloqueio e o documento de
    // verdade (527)
    const gradeDe = (d: DuplaIa) => {
      const gM =
        ((d.mentor as { disponibilidade?: Disponibilidade | null } | null)
          ?.disponibilidade ?? null) as Disponibilidade | null;
      const gJ =
        ((d.mentorado as { disponibilidade?: Disponibilidade | null } | null)
          ?.disponibilidade ?? null) as Disponibilidade | null;
      // mesma régua do contextoPlano: interseção só com os DOIS lados
      const comuns = gradeCombinada(gM, gJ)?.celulas ?? [];
      return {
        gM,
        gJ,
        combinada: comuns.length ? { celulas: comuns } : null,
        diasComuns: new Set(comuns.map((c) => c.dia)).size,
      };
    };
    const uiPlano = (d: DuplaIa, r: PlanoAplicavel) => {
      const g = gradeDe(d);
      // mesma matriz de cenários da rota real: o card do demo abre pelo
      // caminho viável em vez de mandar pra coordenação (1126)
      const matriz = simularCenariosPlano({
        dupla: d as unknown as Dupla,
        eventos,
        hoje: new Date(),
        disponibilidade: g.combinada,
      });
      const hojeStr = toDateStr(new Date());
      const e =
        r.estado === "recuperacao" ? escopoDaProposta(r, hojeStr) : null;
      const pendenteIds = new Set(
        r.recessosPendentes.map((x) => x.cicloEventoId)
      );
      const evPorId = new Map(eventos.map((ev) => [ev.id, ev]));
      const passoPayload = (p2: (typeof r.passos)[number]) => ({
        numero: p2.numero,
        titulo: p2.titulo,
        acao: p2.acao,
        encontro_id: p2.encontroId,
        data_sugerida: p2.data,
        data_oficial: p2.dataOficial,
        vence_no_caminho: p2.venceNoCaminho === true,
        precondicao: p2.precondicao ?? null,
        aviso: p2.aviso ?? null,
      });
      return uiDaTool("plano_em_dia", {
        dupla_id: d.id,
        mentor: d.mentor?.nome_social ?? d.mentor?.nome ?? null,
        mentorado: d.mentorado?.nome_social ?? d.mentorado?.nome ?? null,
        trilha: d.trilha,
        // quem pergunta (0245) — o mesmo campo que a tool real devolve
        lado: STAFF.includes(role) ? "staff" : "mentor",
        aplicavel: true,
        em_dia: r.emDia,
        estado: r.estado,
        nivel: r.nivel,
        ritmo: r.ritmo,
        sugestao: r.sugestao,
        plano: null,
        grade: {
          mentor: g.gM != null,
          jovem: g.gJ != null,
          dias_comuns: g.diasComuns,
          sem_grade: false,
        },
        recessos_pendentes: r.recessosPendentes.map((x) => ({
          ciclo_evento_id: x.cicloEventoId,
          titulo: x.titulo,
          inicio: x.inicio,
          fim: x.fim,
        })),
        doc:
          e && "escopo" in e
            ? montarDocCombinado({
                status: "proposto",
                versao: 1,
                quemPropos: STAFF.includes(role) ? "A equipe" : "Vocês",
                escopo: e.escopo as DuplaPlanoEscopo,
                recessos: [
                  ...r.recessosPendentes.map((x) => ({
                    titulo: x.titulo,
                    inicio: x.inicio,
                    fim: x.fim,
                    usa: null as boolean | null,
                  })),
                  ...(d.recessos ?? [])
                    .filter((rec) => {
                      if (pendenteIds.has(rec.ciclo_evento_id)) return false;
                      const ev = evPorId.get(rec.ciclo_evento_id);
                      return (
                        ev != null &&
                        (ev.data_fim ?? ev.data ?? "") >= hojeStr
                      );
                    })
                    .map((rec) => {
                      const ev = evPorId.get(rec.ciclo_evento_id)!;
                      return {
                        titulo: ev.titulo,
                        inicio: ev.data ?? "",
                        fim: ev.data_fim ?? ev.data ?? "",
                        usa: rec.usa as boolean | null,
                      };
                    }),
                ],
              })
            : null,
        pendencias_registro: r.pendenciasRegistro.map((p2) => ({
          encontro_id: p2.encontroId,
          numero: p2.numero,
          estado: p2.estado,
          data_hora: p2.dataHora,
        })),
        passos: r.passos.map(passoPayload),
        cenarios: matriz.cenarios,
        melhor: matriz.melhor,
        caminho: matriz.menorFriccao
          ? {
              ...matriz.menorFriccao.cenario,
              exigencias: exigenciasDoCenario(matriz.menorFriccao.cenario),
              passos: matriz.menorFriccao.passos.map(passoPayload),
            }
          : null,
        data_recuperacao: r.dataRecuperacao,
        data_projetada: r.dataProjetada,
        cabem_ate_encerramento: r.cabemAteEncerramento,
        alternativa_ritmo: r.alternativaRitmo,
        alternativa_recesso: r.alternativaRecesso,
        encerramento: r.encerramento,
        avisos: r.avisos,
      });
    };
    const textoPlano = `Na demonstração o plano é de exemplo, calculado pela mesma conta da ficha da dupla. A sequência com as datas sugeridas tá acima: dois encontros por semana quando couber, respeitando os intervalos do guia. Quem agenda é a dupla, na ficha.${sugestoes(["Resumo da semana", "Escreva um lembrete pra dupla"])}`;
    let ui: UiBloco | null = null;
    let content: string;
    const nomeada = resolverDuplaNomeada(pergunta, duplas);
    if (nomeada) {
      const r = montarPlanoEmDia({
        dupla: nomeada as unknown as Dupla,
        eventos,
        disponibilidade: gradeDe(nomeada).combinada,
        hoje: new Date(),
      });
      if (!r.aplicavel) {
        // trilha de especialista, pausa ou falta de calendário: o motivo
        // do planner já é a resposta honesta da rota real
        content = `Na demonstração vale o mesmo motivo que a ficha mostraria: ${r.motivo}${sugestoes(["Resumo da semana"])}`;
      } else {
        ui = uiPlano(nomeada, r);
        const jovem = (
          nomeada.mentorado?.nome_social ??
          nomeada.mentorado?.nome ??
          "a dupla"
        ).split(" ")[0];
        const rotulo =
          jovem === "a dupla"
            ? jovem
            : `d${jovem.endsWith("a") ? "a" : "o"} ${jovem}`;
        const matriz = simularCenariosPlano({
          dupla: nomeada as unknown as Dupla,
          eventos,
          disponibilidade: gradeDe(nomeada).combinada,
          hoje: new Date(),
        });
        content = r.emDia
          ? `Na demonstração a dupla ${rotulo} já está em dia, então não existe plano de recuperação pra ela.${ui ? " O card acima faz a mesma conta da ficha e mostra os encontros marcados." : " Com os seus dados a ficha faz essa mesma conta."}${sugestoes(["Resumo da semana"])}`
          : r.estado === "conversa" && matriz.menorFriccao
            ? `Na demonstração a dupla ${rotulo} fica em dia em ${matriz.menorFriccao.cenario.data ? new Date(`${matriz.menorFriccao.cenario.data}T12:00:00`).toLocaleDateString("pt-BR") : "data a definir"} ${matriz.menorFriccao.cenario.rotulo}. O card acima mostra o que muda e os ${matriz.menorFriccao.passos.length} encontros.${sugestoes(["Resumo da semana"])}`
            : ui
              ? textoPlano
              : `Na demonstração a conta da dupla ${rotulo} não fecha antes do encerramento. ${r.sugestao ?? "Nem com 1 encontro por dia o plano fecha."}${sugestoes(["Resumo da semana"])}`;
      }
    } else {
      for (const d of duplas) {
        const r = montarPlanoEmDia({
          dupla: d as unknown as Dupla,
          eventos,
          disponibilidade: gradeDe(d).combinada,
          hoje: new Date(),
        });
        if (r.aplicavel && !r.emDia && r.passos.length) {
          ui = uiPlano(d, r);
          break;
        }
      }
      content = ui
        ? textoPlano
        : `Na demonstração nenhuma dupla está atrasada o bastante pra um plano de recuperação. Com os seus dados a Liza monta o plano pela mesma conta do card "Para ficar em dia".${sugestoes(["Resumo da semana"])}`;
    }
    return { content, ui: ui ? [ui] : [] };
  }

  if (/agenda|encontro|próxim|proxim/.test(p) && role !== "mentorado") {
    const agora = Date.now();
    const desde = agora - 3 * 86_400_000;
    const ate = agora + 14 * 86_400_000;
    const encontros = duplas
      .flatMap((d) =>
        d.encontros
          .filter((e) => {
            const t = e.data_hora ? Date.parse(e.data_hora) : NaN;
            return t >= desde && t <= ate;
          })
          .map((e) => ({
            dupla_id: d.id,
            mentor: d.mentor?.nome ?? null,
            mentorado: d.mentorado?.nome ?? null,
            numero: e.numero,
            status: e.status,
            data_hora: e.data_hora,
          }))
      )
      .sort((a, b) => String(a.data_hora).localeCompare(String(b.data_hora)));
    const ui = uiDaTool("agenda_do_periodo", {
      desde: new Date(desde).toISOString(),
      ate: new Date(ate).toISOString(),
      total: encontros.length,
      encontros,
    });
    return {
      content: ui
        ? `Na demonstração a agenda é de exemplo. Os encontros já marcados estão acima; vale confirmar com as duplas os desta semana.${sugestoes(["Resumo da semana", "Escreva um lembrete pra dupla"])}`
        : `Na demonstração não há encontros nas próximas duas semanas.${sugestoes(["Resumo da semana"])}`,
      ui: ui ? [ui] : [],
    };
  }

  // ---------- mentorado: os branches dele saem das mesmas funções demo
  // do shell /jovem, projetados pelo uiDaTool igual à rota real ----------
  if (role === "mentorado") {
    // pergunta conceitual ("o que é…", "como funciona…") vai pra ajuda
    // oficial, não pros cards de dados — a mesma régua da tool ajuda_faq:
    // conceito do programa sai do FAQ, dado pessoal das outras tools.
    // Vem primeiro: "o que é o PDM?" não é pedido de progresso e "como
    // funciona o especialista?" não é a lista de pedidos
    if (
      /\bo que (é|e|sao|são|significa)|como funciona|pra que|o que diz\b/.test(
        p
      )
    ) {
      const ui = uiAjuda(p);
      return {
        content: ui
          ? `Na demonstração a resposta sai da ajuda oficial, igual ao card acima. Com os seus dados a Liza também consulta os guias do programa.${sugestoes(["Como tá minha jornada?", "O que tenho pra fazer?"])}`
          : `Na demonstração a Liza responde dúvidas do programa com a ajuda oficial. Com os seus dados ela também consulta os guias.${sugestoes(["Quem é meu mentor?"])}`,
        ui: ui ? [ui] : [],
      };
    }
    // o combinado do plano "ficar em dia" (459): a rota real chama
    // meu_plano (o recorte do jovem, sem semáforo) — a demo projeta o
    // MESMO card a partir do plano do dataset, não de um payload fixo
    // "combinado" sozinho continua caindo nos combinados/tarefas — o
    // branch dele vem depois; aqui só plano/ficar em dia
    if (/plano|ficar em dia/.test(p)) {
      const plano = demoJovemPlano(role);
      const ui = plano ? uiDaTool("meu_plano", plano) : null;
      return {
        content: plano
          ? `Na demonstração o plano é de exemplo — é o recorte do "ficar em dia" que o jovem vê, sem os detalhes internos da equipe. Aceitar e confirmar datas valem pra você e pro seu mentor.${sugestoes(["Quando é o próximo encontro?", "O que tenho pra fazer?"])}`
          : `Na demonstração a dupla ainda não tem um plano "ficar em dia". Ele aparece quando a equipe propõe e alguém da dupla aceita.${sugestoes(["Como tá minha jornada?"])}`,
        ui: ui ? [ui] : [],
      };
    }
    // retroativo (461): "nos encontramos sem agendar" — a rota real chama
    // encontros_retroativo e prepara o registro com o card de confirmação;
    // a demo conta o caminho sem escrever (mutação demo é DEMO_MSG mesmo)
    if (
      /sem agendar|por fora|nos encontramos|a gente se encontr|encontramos sem|esquec|fora da plataforma|já rolou/.test(
        p
      )
    ) {
      return {
        content: `Na demonstração a Liza perguntaria qual encontro do guia a sessão cobriu e prepararia o registro pra você confirmar no card — ele já nasce realizado e o seu mentor é avisado pra contar como foi. Com os seus dados vale pra passo oficial que já venceu; o último encontro e os da trilha de especialista seguem com o mentor.${sugestoes(["Quando é o próximo encontro?", "O que tenho pra fazer?"])}`,
        ui: [],
      };
    }
    if (/agenda|encontro|próxim|proxim|quando|tive|teve|rolou/.test(p)) {
      const agoraMs = Date.now();
      const agora = new Date(agoraMs).toISOString();
      // "tive encontro essa semana?" pergunta do que rolou: os realizados
      // recentes entram na lista junto dos marcados — o card mostra a
      // pill de cada status
      const passado = /tive|teve|rolou|já foi|ja foi|aconteceu/.test(p);
      const desdePassado = new Date(agoraMs - 14 * 86_400_000).toISOString();
      const proximos = demoJovemEncontros(role)
        .filter(
          (e) =>
            ((e.status === "agendado" || e.status === "remarcado") &&
              (e.data_hora == null || e.data_hora >= agora)) ||
            (passado &&
              e.status === "realizado" &&
              e.data_hora != null &&
              e.data_hora >= desdePassado)
        )
        .slice(0, 8);
      // mentor por dupla, igual à tool real (DPP e especialista convivem)
      const nomes = new Map(
        demoJovemDuplas(role).map((d) => [d.id, d.mentor_nome_social ?? d.mentor_nome])
      );
      const ui = proximos.length
        ? uiDaTool("minha_agenda", {
            proximos: proximos.map((e) => ({
              dupla_id: e.dupla_id,
              mentor: nomes.get(e.dupla_id) ?? null,
              numero: e.numero,
              data_hora: e.data_hora,
              status: e.status,
              link: e.link,
            })),
          })
        : null;
      return {
        content: ui
          ? passado
            ? `Na demonstração a agenda é de exemplo. O que rolou e os próximos estão acima; se algum não aconteceu, combina outro dia com seu mentor na mesma semana.${sugestoes(["Quando é o próximo encontro?", "O que tenho pra fazer?"])}`
            : `Na demonstração a agenda é de exemplo. Seus próximos encontros estão acima; se não der pra ir, avisa seu mentor com antecedência.${sugestoes(["O que tenho pra fazer?", "Como tá minha jornada?"])}`
          : `Na demonstração não há encontro marcado. Quem marca é você com seu mentor: combina com ele.${sugestoes(["Quem é meu mentor?"])}`,
        ui: ui ? [ui] : [],
      };
    }
    if (/combinado|tarefa|pra fazer|falta|dever|lição|licao/.test(p)) {
      const lista = demoJovemEncaminhamentos(role);
      const ui = lista.length
        ? uiDaTool("meus_combinados", {
            pendentes: lista
              .filter((c) => c.status === "pendente")
              .map((c) => ({ texto: c.descricao, prazo: c.prazo })),
            feitos_recentes: lista
              .filter((c) => c.status !== "pendente")
              .slice(0, 5)
              .map((c) => ({ texto: c.descricao })),
          })
        : null;
      return {
        content: ui
          ? `Na demonstração os combinados são de exemplo. Os pendentes estão acima. Fez algum? Marca na sua página ou conversa com seu mentor.${sugestoes(["Quando é o próximo encontro?", "Como tá minha jornada?"])}`
          : `Na demonstração não há combinado pendente.${sugestoes(["Como tá minha jornada?"])}`,
        ui: ui ? [ui] : [],
      };
    }
    if (/jornada|progresso|instrumento|pdm|roda da vida|metas|visão|visao|atrasad/.test(p)) {
      const j = demoJovemJornada(role);
      const ui = j
        ? uiDaTool("meu_progresso", {
            dupla_id: j.dupla_id,
            instrumentos: (j.instrumentos ?? []).map((i) => {
              const minhas = (i.entregas ?? []).filter(
                (e) => e.destino === "mentorado"
              );
              return {
                sistema: i.sistema,
                titulo: i.titulo ?? i.sistema,
                respondidos: minhas.filter((e) => e.status === "respondido").length,
                pendentes: minhas.filter((e) => e.status === "pendente").length,
              };
            }),
            total_respondidos: 0,
            total_pendentes: 0,
          })
        : null;
      // total sai do recorte real — recalcula depois do projetor
      const uiOk =
        ui?.kind === "jornada"
          ? {
              ...ui,
              total_respondidos: ui.instrumentos.reduce((a, i) => a + i.respondidos, 0),
              total_pendentes: ui.instrumentos.reduce((a, i) => a + i.pendentes, 0),
            }
          : ui;
      return {
        content: uiOk
          ? `Na demonstração o progresso é de exemplo. A esteira acima mostra o que já foi e o que falta responder. Tá em dúvida em algum?${sugestoes(["O que tenho pra fazer?", "Quem é meu mentor?"])}`
          : `Na demonstração a jornada ainda não começou.${sugestoes(["Quem é meu mentor?"])}`,
        ui: uiOk ? [uiOk] : [],
      };
    }
    if (/dupla|mentor|supervisor|com quem|quem /.test(p)) {
      // demoJovemDuplas/jovemEncontros: o mesmo recorte da view jovem_* —
      // demoDuplas(role) filtra por mentor.id e devolve [] pro mentorado
      const jovemDuplas = demoJovemDuplas(role);
      // a DPP é "a dupla" pro jovem — a de especialista é trilha (null=dpp)
      const d = jovemDuplas.find((x) => x.trilha !== "especialista") ?? jovemDuplas[0];
      const encontros = d
        ? demoJovemEncontros(role).filter((e) => e.dupla_id === d.id)
        : [];
      const ui = d
        ? uiDaTool("minha_dupla", {
            dupla_id: d.id,
            trilha: d.trilha,
            status: d.status,
            turma: d.turma,
            iniciada_em: d.iniciada_em,
            demanda: d.demanda,
            mentor: d.mentor_nome_social ?? d.mentor_nome,
            supervisor: d.supervisor_nome_social ?? d.supervisor_nome,
            encontros: encontros.map((e) => ({
              numero: e.numero,
              status: e.status,
              data_hora: e.data_hora,
            })),
          })
        : null;
      return {
        content: ui
          ? `Na demonstração a dupla é de exemplo. Mentor e supervisor estão no card acima. O próximo passo é manter os encontros marcados.${sugestoes(["Quando é o próximo encontro?", "O que tenho pra fazer?"])}`
          : `Na demonstração ainda não há dupla formada.${sugestoes(["O que é o PDM?"])}`,
        ui: ui ? [ui] : [],
      };
    }
    if (/especialista|pedido|pedi/.test(p)) {
      const pedidos = demoSolicitacoesVisiveis(role);
      const ui = pedidos.length
        ? uiDaTool("meus_pedidos", {
            pedidos: pedidos.map((s) => ({
              especialista: s.especialista?.nome ?? null,
              sobre: s.demanda ?? s.motivo ?? null,
              status: s.status_efetivo ?? s.status,
              criado_em: s.created_at,
            })),
          })
        : null;
      return {
        content: ui
          ? `Na demonstração os pedidos são de exemplo. O andamento de cada um tá acima. Quem destrava é a coordenação.${sugestoes(["Como tá minha jornada?"])}`
          : `Na demonstração não há pedido de especialista.${sugestoes(["Como tá minha jornada?"])}`,
        ui: ui ? [ui] : [],
      };
    }
  }

  // BI demográfico (onda 5): a demo agrega o dataset evergreen pelo
  // mesmo caminho da tool (pessoasBiDemo → agregarPessoasBi → uiDaTool),
  // então o card sai igual ao da rota real
  const perguntaBi = /quantas pessoas|quantos jovens|por estado|por sexo|por g[êe]nero|faixa de idade|por idade|por papel|por trilha/.test(p);
  if (perguntaBi && !STAFF.includes(role)) {
    return {
      content: `Essa visão é da coordenação. Eu não mostro contagem de pessoas por estado, gênero ou idade pra outros papéis.${sugestoes(role === "mentorado" ? ["Quem é meu mentor?"] : ["Como está minha dupla?"])}`,
      ui: [],
    };
  }
  if (perguntaBi) {
    // mesma fronteira da tool real: gênero e idade são visão da
    // coordenação; o auxiliar agrega estado, papel e trilha no recorte dele
    if (role !== "coordenacao" && /sexo|g[êe]nero|idade/.test(p)) {
      return {
        content: `Na demonstração os números são de exemplo. Gênero e faixa de idade são visão da coordenação; no seu recorte eu consigo agregar por estado, papel ou trilha.${sugestoes(["Quantas pessoas por estado?", "Como está minha dupla?"])}`,
        ui: [],
      };
    }
    const dimensao: DimensaoPessoasBi = /estado|\buf\b/.test(p)
      ? "estado"
      : /sexo|g[êe]nero/.test(p)
        ? "genero"
        : /idade/.test(p)
          ? "faixa_idade"
          : /trilha/.test(p)
            ? "trilha"
            : // "quantas pessoas/jovens" genérico lê a composição por papel
              "papel";
    const filtros: FiltrosPessoasBi = {};
    if (/jovens|mentorad/.test(p)) filtros.papel = "mentorado";
    const ufM = p.match(
      /\b(sp|rj|mg|es|ba|pr|rs|sc|pe|ce|df|go|mt|ms|ma|pb|rn|al|se|pi|pa|am|to|ro|ac|ap|rr)\b/
    );
    if (ufM) filtros.uf = ufM[1].toUpperCase();
    const out = agregarPessoasBi(pessoasBiDemo(role), dimensao, filtros, 8);
    const ui = uiDaTool("pessoas_agregado", out);
    const top = out.grupos
      .slice(0, 3)
      .map((g) => `${g.rotulo} com ${g.pessoas}`)
      .join(", ");
    const content = `Na demonstração os números são de exemplo, contando só pessoas ativas${out.recorte ? ` no recorte ${out.recorte}` : ""}. ${
      top
        ? `${out.titulo}: ${top}${out.outros ? ` e mais ${out.outros.pessoas}` : ""}.`
        : "Ninguém entra nesse recorte."
    } Jovens contam pela ficha de mentorado, sem duplicar a conta de login. Idade sai só em faixas; contato, data de nascimento e dados civis não entram na resposta.`;
    return {
      content: content + sugestoes(["Quantas pessoas por trilha?", "Resumo da semana"]),
      ui: ui ? [ui] : [],
    };
  }

  // leitura de aderência (REALIZA-465): "e a adesão?" também na demo, com
  // os números do dataset evergreen e o mesmo recorte de papel (as duplas
  // que a persona enxerga). Sem card, como na tool real.
  if (
    role !== "mentorado" &&
    /ades[ãa]o|m[eé]trica|indicador|insight/.test(p)
  ) {
    const achados = leituraAderencia(
      resumoAderencia(duplas as unknown as Dupla[], eventos, demoCronogramas())
    );
    const principal = achados[0];
    return {
      content: `Na demonstração os números são de exemplo. **${principal.titulo}**: ${principal.metrica}. Próximo passo: ${principal.intervencao}.${sugestoes(["Quem está em risco?", "Encontros desta semana"])}`,
      ui: [],
    };
  }

  if (STAFF.includes(role) && /resumo|semana|risco|aten|como est|duplas|apoio/.test(p)) {
    // as fechadas contam na partição do resumo, como no getFechadasIa real
    const fechadas = demoDuplas(role).filter((d) =>
      ["concluida", "encerrada"].includes(d.status)
    ) as unknown as DuplaIa[];
    const ui = uiDaTool(
      "resumo_semana",
      projetarResumo(duplas, eventos, fechadas)
    );
    const pedem = ui?.kind === "saude" ? ui.pedem_acao : 0;
    return {
      content: `Na demonstração os números são de exemplo. ${
        pedem
          ? `${pedem === 1 ? "Uma dupla pede" : `${pedem} duplas pedem`} ação agora: comece por quem pediu apoio e depois pelas em risco.`
          : "Nenhuma dupla pede ação agora."
      }${sugestoes(["Encontros desta semana", "Escreva um lembrete pra dupla"])}`,
      ui: ui ? [ui] : [],
    };
  }

  if (/minha dupla|como est|dupla/.test(p) && duplas[0]) {
    const ficha = projetarFicha(duplas[0], eventos);
    // o jovem não vê a situação calculada (instrumento da equipe) — o
    // projetor omite quando a tool não manda semáforo, igual à rota real
    const dados =
      role === "mentorado"
        ? {
            dupla_id: ficha.dupla_id,
            trilha: ficha.trilha,
            status: ficha.status,
            turma: ficha.turma,
            mentor: ficha.mentor,
            mentorado: ficha.mentorado,
            supervisor: ficha.supervisor,
            encontros: ficha.encontros,
            proximo_encontro: ficha.proximo_encontro,
          }
        : ficha;
    const ui = uiDaTool("ficha_dupla", dados);
    return {
      content: `Na demonstração a dupla é de exemplo. O resumo está acima; o próximo passo é manter o encontro marcado e o registro em dia.${sugestoes(["Próximos encontros", "Escreva um lembrete pra dupla"])}`,
      ui: ui ? [ui] : [],
    };
  }

  return null;
}
