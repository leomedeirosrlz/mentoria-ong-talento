// Transporte interno da camada de IA (sdd §3): a sessão cookie é a auth —
// /api/ia/* NÃO entra na lista pública do proxy, então sem sessão o POST
// vira redirect pra /login antes de chegar aqui (o 401 abaixo cobre sessão
// quebrada/expirada que passou).
//
// Resposta SSE (REALIZA-244): todos os gates respondem JSON ANTES do stream
// abrir — status e header ficam comprometidos depois do primeiro byte, então
// auth/provider/rate-limit/body continuam NextResponse.json (o e2e lê esse
// contrato). Abrido o stream, tudo vira evento data: {type} — o cliente lê
// com getReader + TextDecoder:
//   {"type":"status","t":"Abrindo a agenda…"}   → tool rodando (rótulo por tool)
//   {"type":"ui","b":UiBloco}                   → card direto da tool (lib/ia/ui.ts)
//   {"type":"token","c":"…"}                    → trecho de resposta
//   {"type":"reset"}                            → descarta o parcial da bolha
//   {"type":"done","tools":[…],"tools_tentadas":[…],"tools_negadas":[…]}
//                                                 → fim normal + auditoria das tools
//   {"type":"error","e":"…"}                    → falha pós-stream
// Sem plano_em_dia na mesa a rodada digita ao vivo; se terminar em tool,
// um reset descarta o preâmbulo antes da consulta. Depois de um plano, a
// rodada volta a ser bufferizada e validada — data inventada não aparece
// nem por um frame. Provider que não fala SSE (ou stream que quebra no
// meio) refaz a rodada via chamarModelo JSON, com reset antes de trocar
// um parcial que já chegou à tela.
//
// Sem transcript: a rota é stateless e nada de conversa vai pro banco — só
// ia_eventos registra o que aconteceu (a ação, não a fala): uma linha por
// mensagem recebida (alimenta o rate limit, gravada na reserva) + uma por
// tool call + o resumo 'resposta' — esses dois últimos vão juntos numa
// escrita só no fim do stream (registrar_ia_eventos_lote).

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  chamarModelo,
  chamarModeloStream,
  providerConfigurado,
} from "@/lib/ia/provider";
import type { MsgChat, UsoIa } from "@/lib/ia/provider";
import { systemPromptIa } from "@/lib/ia/prompts";
import {
  esforcoDoTier,
  fallbacksDoTier,
  getIaConfig,
  modeloDoTier,
} from "@/lib/ia/config";
import {
  papelDecisivo,
  perguntaDeContinuacao,
  rotearTier,
  tarefaDaPergunta,
  temDominioOperacional,
} from "@/lib/ia/roteador";
import { contextoELimiteIa } from "@/lib/ia/rate-limit";
import type { FonteIa } from "@/lib/ia/fontes";
import {
  executarTool,
  type EventoIa,
  type ResultadoTool,
} from "@/lib/ia/tools";
import { STATUS_TOOL, uiDaTool, uiDosInstrumentos } from "@/lib/ia/ui";
import {
  fatosParaCorrecao,
  respostaDeterministica,
  validarRespostaPlano,
} from "@/lib/ia/plano-guarda";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
// loop de tools (≤6 rodadas) + streaming pode passar do default da
// plataforma — mesmo patamar dos jobs (vercel lê o export). O stream se
// limita a STREAM_BUDGET_MS pra sobrar tempo de emitir o evento de
// erro antes de a função morrer aos 60s
export const maxDuration = 60;

// teto de iterações do loop COM tools — depois dele a rota ainda faz uma
// síntese final sem schema de ferramentas pra responder com o que já tem
const MAX_ITERACOES = 6;
// uma rodada pode pedir dezenas de tools e estourar o orçamento de 55s
// (a auditoria viu 19 numa mensagem); o excedente recebe um tool-result
// explícito pra próxima rodada sintetizar com o que já tem
const MAX_TOOLS_RODADA = 8;

// orçamento total do stream (REALIZA-304): a plataforma encerra a função
// aos 60s sem avisar — se o teto por rodada fosse o único limite, uma
// rodada lenta morria no meio e nenhum evento de erro chegava ao cliente.
// 55s a partir da abertura do stream deixa ~5s pros gates pré-stream e
// pro lote de telemetria (awaited antes do close). O teto de tokens subiu
// junto (REALIZA-397): resposta de 12000 tokens precisa de mais janela
const STREAM_BUDGET_MS = 55_000;

// espelha o teto do registrar_ia_eventos_lote (0160)
const MAX_EVENTOS_LOTE = 50;

const MSG_FALHA =
  "Não consegui concluir essa consulta agora. Tente perguntar de outra forma.";

const MsgBody = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().min(1).max(4000),
  })
  .strict();

const Body = z
  .object({
    messages: z.array(MsgBody).min(1).max(20),
    // rota em que a pessoa está (só o path) — o prompt usa pra entender
    // "esta dupla"/"esta semana"; query e hash ficam no cliente
    pagina: z
      .string()
      .max(200)
      .regex(/^\/[\w\-/]*$/)
      .optional(),
    // override de modelo — SÓ vale com o header x-ia-eval-key batendo o env
    // IA_EVAL_KEY (evals do /ia). Sem a chave o campo é ignorado: um usuário
    // qualquer não escolhe o modelo que queima o plano
    modelo: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[\w.\-/:]+$/)
      .optional(),
    // origem do gesto que enviou a mensagem (spec 026, FR-014): "pill" =
    // chip do empty state. Viaja FORA de messages — nunca entra no
    // histórico nem no prompt — e sai no args do evento 'resposta' pra
    // ia_eventos distinguir sugestão clicada de texto digitado
    origem: z.literal("pill").optional(),
    // instante da última ação confirmada na aba: troca a chave da memória
    // curta de leituras. A confirmação roda noutra rota, às vezes noutra
    // instância, e limpar o cache de lá não alcança o daqui
    confirmou: z.number().int().positive().optional(),
  })
  .strict();

/** Divide o payload do plano sem mexer no original: a UI lê o completo;
 *  modelo e guarda leem a versão enxuta, que mantém caminho/cenários/fatos
 *  mas não duplica os passos-base nem carrega o doc quando o caminho
 *  efetivo já carrega os passos que o card mostra. */
function separarDadosPlano(dados: unknown): {
  paraUi: unknown;
  paraModelo: unknown;
} {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    return { paraUi: dados, paraModelo: dados };
  }
  const completo = dados as Record<string, unknown>;
  const caminho = completo.caminho;
  const passosCaminho =
    caminho && typeof caminho === "object" && !Array.isArray(caminho)
      ? (caminho as { passos?: unknown }).passos
      : null;
  const caminhoEfetivo =
    completo.em_dia !== true &&
    Array.isArray(passosCaminho) &&
    passosCaminho.length > 0;
  if (!caminhoEfetivo) return { paraUi: dados, paraModelo: dados };
  const paraModelo: Record<string, unknown> = { ...completo, passos: [] };
  delete paraModelo.doc;
  return { paraUi: dados, paraModelo };
}

export async function POST(req: Request) {
  // a rota mora atrás da MESMA flag da bolha (IA_BOLHA, gate dos dois
  // layouts): sem ela o endpoint nem existe — 404 antes de autenticar ou
  // gastar limite. O modo demo não passa por aqui (responderDemoIa roda
  // no cliente), então o gate não muda nada pra ele
  if (process.env.IA_BOLHA !== "1") {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  }
  const supabase = await createClient();
  // getClaims valida o JWT local — getUser era uma RTT remota redundante
  // (o middleware já revalidou a sessão pra chegar até aqui)
  const { data: claims } = await supabase.auth.getClaims();
  const sub = claims?.claims?.sub;
  if (!sub) {
    return NextResponse.json(
      { error: "Sessão expirada — entre de novo." },
      { status: 401 }
    );
  }
  if (!providerConfigurado()) {
    return NextResponse.json(
      { error: "O assistente está indisponível no momento." },
      { status: 503 }
    );
  }
  // body antes da identidade+limite: request malformado não gasta slot
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json(
      { error: "Pedido inválido." },
      { status: 400 }
    );
  }

  // identidade + limite numa RPC (ia_contexto_e_limite, 0160): profile
  // ativo, papel e papéis efetivos + a reserva atômica do slot 'mensagem'
  // sob advisory lock (sdd D3). Identidade = JWT, sempre: getMe() respeitava
  // o cookie demo_role (persona fake derrubava o rate limit e mentia o
  // papel no prompt). O request_id correla os eventos desta request.
  // A config viva (ia_config) vem em paralelo — sem RTT extra.
  const [ctx, iaCfg] = await Promise.all([
    contextoELimiteIa(supabase, { n_mensagens: body.data.messages.length }),
    getIaConfig(supabase),
  ]);
  if (ctx.status === "sem_cadastro") {
    return NextResponse.json(
      { error: "Cadastro não encontrado." },
      { status: 401 }
    );
  }
  if (ctx.status === "negado") {
    return NextResponse.json(
      { error: "Muitas mensagens seguidas — aguarde um instante." },
      { status: 429 }
    );
  }
  const requestId = ctx.requestId;

  const papeis = ctx.papeis.length ? ctx.papeis : ctx.role ? [ctx.role] : [];
  const system = systemPromptIa(papeis, body.data.pagina);
  const historico: MsgChat[] = [
    { role: "system", content: system },
    ...body.data.messages.map((m) => ({ ...m, content: m.content })),
  ];
  // hash curto do prompt montado: permite comparar métricas antes/depois
  // de mexer no prompt sem versionar o texto inteiro nos eventos
  const promptV = createHash("sha256").update(system).digest("hex").slice(0, 8);

  // tier da pergunta (REALIZA-329/299): roteador determinístico —
  // tarefa derivada do formato da mensagem × papel efetivo (staff faz
  // análise no forte; mentor/jovem capam no balanceado); desligado na
  // config = sempre balanceado. tarefa e papelDecisivo saem daqui já
  // calculados porque o evento 'resposta' grava os mesmos valores em
  // args.roteador — uma derivação só, auditável sem coluna nova.
  // Slug ausente cai no IA_MODEL do ambiente, então config vazia não
  // quebra nada
  const ultimaPergunta =
    [...body.data.messages].reverse().find((m) => m.role === "user")
      ?.content ?? "";
  // follow-up depois de uma resposta: a conversa já teve turno do
  // assistente, então "e a adesão" é continuação, não saudação solta. O
  // piso vira síntese e a rodada nunca desce pro raso (REALIZA-465)
  const temHistorico = body.data.messages
    .slice(0, -1)
    .some((m) => m.role === "assistant" && m.content.trim().length > 0);
  const posTool = perguntaDeContinuacao(ultimaPergunta, { temHistorico });
  const tarefa = tarefaDaPergunta(ultimaPergunta, { posTool });
  const papelRota = papelDecisivo(papeis);
  const tier = iaCfg.roteamento
    ? rotearTier(ultimaPergunta, { papel: papeis, tarefa, posTool })
    : "balanceado";
  // eval (0164): o runner do /ia manda x-ia-eval-key + modelo e mede aquele
  // slug — a cadeia de fallback sai do caminho senão a métrica mente (o
  // 'resposta' grava o modelo REAL usado, mas um fallback esconderia a
  // falha do modelo testado). Sem a chave o campo nem é lido.
  const evalKey = req.headers.get("x-ia-eval-key");
  const evalOverride =
    process.env.IA_EVAL_KEY && evalKey === process.env.IA_EVAL_KEY
      ? body.data.modelo
      : undefined;
  // plano/proposta é resposta longa (várias partes + card); no esforço
  // baixo o teto de 1.600 tokens cortava o plano e pedia continuação.
  // Sobe só esse caso para médio (6.000); forte continua alto.
  const esforcoBase = esforcoDoTier(iaCfg, tier);
  const pedePlano =
    /plano|ficar em dia|recesso|proposta|propor|recupera/i.test(ultimaPergunta);
  const esforco =
    pedePlano && esforcoBase === "baixo" ? "medio" : esforcoBase;
  const chamada = {
    modelo: evalOverride ?? modeloDoTier(iaCfg, tier),
    esforco,
    fallbacks: evalOverride ? [] : fallbacksDoTier(iaCfg, tier),
    // REALIZA-333: o payload de tools sai filtrado por papel — não anunciar
    // pro modelo o que ele não pode rodar (ele papagaiava a descrição das
    // tools coord-only ao explicar a negação). Tier rapido (saudação pura,
    // nunca consulta dados) sai SEM tools: ~2k tokens de schema economizados
    // por rodada. Pergunta com domínio operacional nunca perde os papéis,
    // mesmo que o roteador a tenha classificado como saudação (REALIZA-465)
    papeis:
      tier === "rapido" && !temDominioOperacional(ultimaPergunta) ? [] : papeis,
  };

  // sessão estável por usuário — o provider Go exige pra rotear/cachear;
  // profile_id é pseudônimo e não revela nada além do que a sessão já diz
  const sessao = ctx.profileId;
  const dedupKey = body.data.confirmou
    ? `${sessao}@${body.data.confirmou}`
    : sessao;
  // teto por rodada — o orçamento do stream (STREAM_BUDGET_MS) capa
  // esse valor a cada iteração, então na prática o que manda é o que
  // ainda falta pro prazo
  const timeoutRound = Number(process.env.IA_TIMEOUT_MS ?? 45_000) * 4;

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      let fechado = false;
      const send = (obj: unknown) => {
        if (fechado) return;
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(obj)}\n\n`));
        } catch {
          fechado = true; // cliente desconectou — para de produzir
        }
      };
      // primeiro byte cedo: comentário SSE vence o buffer de 1KB do Safari
      // e confirma o canal antes da primeira rodada do provider
      try {
        controller.enqueue(enc.encode(": ok\n\n"));
      } catch {
        return;
      }

      // o evento 'mensagem' já foi gravado pela reserva do limite
      // (ia_contexto_e_limite) — regravar aqui duplicaria a contagem
      const toolsUsadas: string[] = [];
      const toolsTentadas: string[] = [];
      const toolsNegadas: string[] = [];
      // auditoria das tools fica em memória e sai no lote do fim
      const eventos: EventoIa[] = [];
      // teto do lote na RPC é 50: acima disso o insert inteiro falharia,
      // então o excedente de tools cai fora e o resumo sempre entra
      const coletarEvento = (ev: EventoIa) => {
        if (eventos.length < MAX_EVENTOS_LOTE - 1) eventos.push(ev);
      };
      // fontes que a guia_consulta trouxe — sobem no done pra UI renderizar
      // a fileira "Fontes" (dedupe por guia+secao)
      const fontes = new Map<string, FonteIa>();
      let concluido = false;
      // telemetria da request (sdd D4): tokens/custo somados das rodadas;
      // modelo = slug que produziu a resposta (último vencedor da cadeia —
      // quando o fallback aciona, o primário não é o que respondeu)
      const t0 = Date.now();
      const uso = {
        in: 0, out: 0, reasoning: 0, cache: 0,
        custo: 0, allowance: 0, listCost: 0,
        billing: undefined as string | undefined,
      };
      let modeloUsado: string | undefined;
      const somarUso = (u?: UsoIa, modelo?: string) => {
        if (modelo) modeloUsado = modelo;
        if (!u) return;
        uso.in += u.prompt_tokens ?? u.opencode?.tokens?.input ?? 0;
        uso.out += u.completion_tokens ?? u.opencode?.tokens?.output ?? 0;
        uso.reasoning += u.opencode?.tokens?.reasoning ?? 0;
        uso.cache += u.opencode?.tokens?.cache_read ?? 0;
        uso.custo += u.cost ?? 0;
        uso.allowance += u.opencode?.allowance ?? 0;
        uso.listCost += u.opencode?.list_cost ?? 0;
        if (u.opencode?.billing_source) uso.billing = u.opencode.billing_source;
      };
      let erroEmitido = false;
      // a resposta final saiu cortada mesmo com a continuação interna do
      // provider — vai na telemetria do 'resposta' pra medir quanto o
      // teto de tokens ainda aperta
      let truncouFinal = false;
      const sendErro = (e: string, dormindo?: boolean, demorou?: boolean) => {
        // dormindo: falha do provider (429/cota/5xx) → o cliente mostra a
        // Liza dormindo; demorou: estourou o tempo → "demorou para
        // responder" com tentar de novo (não é cota)
        send({
          type: "error",
          e,
          ...(dormindo ? { dormindo: true } : {}),
          ...(demorou ? { demorou: true } : {}),
        });
        erroEmitido = true;
      };
      // o último resultado do provider decide a cara do erro de orçamento
      // esgotado: provider lento/atolado dorme, ferramenta nossa lenta não
      let dormindoUltimo = false;
      let demorouUltimo = false;
      let guiaChamado = false;
      // payloads de plano_em_dia desta resposta: viram a única fonte de
      // data permitida no texto (guarda numérica)
      const planos: Record<string, unknown>[] = [];
      // texto que veio antes de uma tool_call: fica retido até sabermos
      // que nenhuma resposta posterior vai substituí-lo — soltar antes faz
      // a rodada pós-tool reescrever e a pessoa ler a mesma coisa duas vezes
      let preambuloPendente: { texto: string; truncado: boolean } | null = null;
      // todo resultado de tool desta resposta: entra na whitelist de datas
      // (a resposta pode citar a agenda, o card da dupla etc.)
      const resultadosTool: unknown[] = [];
      const prazo = Date.now() + STREAM_BUDGET_MS;
      let iteracoes = 0;

      // guarda numérico do plano: se o texto inventa data (ou chama de
      // "único" uma lista com vários caminhos), refaz a redação uma vez
      // com os FATOS na mão; se ainda assim escorregar, entrega a versão
      // determinística do payload — nunca a data errada
      const garantirRespostaPlano = async (
        texto: string
      ): Promise<{ texto: string; deterministico: boolean }> => {
        const ultimo = planos[planos.length - 1];
        const fatos = { ...ultimo, payloads: [...planos, ...resultadosTool] };
        if (validarRespostaPlano(texto, fatos).ok) {
          return { texto, deterministico: false };
        }
        const restante = Math.min(prazo - Date.now() - 1_500, 12_000);
        if (restante > 3_000) {
          try {
            const pedido: MsgChat = {
              role: "user",
              content: [
                "Sua resposta sobre o plano cita números que não existem no payload.",
                "Reescreva no mesmo tom, usando SÓ as datas dos FATOS abaixo (dd/mm/aaaa), sem recalcular nada e sem chamar ferramentas.",
                "Não chame nenhum caminho de 'único' se houver mais de um viável; não diga que não fecha se houver caminho viável; não diga que dois caminhos dão a mesma data se as datas forem diferentes.",
                "",
                "FATOS:",
                fatosParaCorrecao(fatos),
                "",
                "Resposta a corrigir:",
                texto,
              ].join("\n"),
            };
            const alt = await chamarModelo([...historico, pedido], sessao, {
              modelo: chamada.modelo,
              esforco: "baixo",
              fallbacks: chamada.fallbacks,
              papeis: [],
              timeoutMs: restante,
            });
            if (alt.ok) {
              somarUso(alt.usage, alt.modelo);
              const corrigido = alt.mensagem.content?.trim();
              if (corrigido && validarRespostaPlano(corrigido, fatos).ok) {
                return { texto: corrigido, deterministico: false };
              }
            }
          } catch {
            // sem orçamento/provider: cai na resposta determinística
          }
        }
        return { texto: respostaDeterministica(fatos), deterministico: true };
      };

      const prepararTextoPlano = async (texto: string) => {
        const limpo = texto.trim();
        if (!limpo || planos.length === 0) {
          return { texto: limpo, deterministico: false };
        }
        return garantirRespostaPlano(limpo);
      };

      const liberarPreambuloPendente = async () => {
        if (!preambuloPendente) return;
        const pendente = preambuloPendente;
        preambuloPendente = null;
        const preparado = await prepararTextoPlano(pendente.texto);
        if (preparado.texto) send({ type: "token", c: preparado.texto });
        if (pendente.truncado && !preparado.deterministico) {
          truncouFinal = true;
          send({
            type: "token",
            c: '\n\n```sugestoes\n["Continuar de onde parei"]\n```',
          });
        }
      };

      const eventoDone = () => ({
        type: "done",
        tools: toolsUsadas,
        tools_tentadas: toolsTentadas,
        tools_negadas: toolsNegadas,
        fontes: fontes.size ? [...fontes.values()] : undefined,
      });

      // MAX_ITERACOES rodadas com ferramentas + uma síntese final sem
      // schema nenhum: o modelo fecha com o que já tem em vez de cair no
      // erro genérico só porque gastou o orçamento consultando dados
      for (
        let i = 0;
        i < MAX_ITERACOES + 1 && !req.signal.aborted && !fechado;
        i++
      ) {
        iteracoes = i + 1;
        const rodadaFinalSemTools = i === MAX_ITERACOES;
        const chamadaRodada = rodadaFinalSemTools
          ? { ...chamada, papeis: [] }
          : chamada;
        // sem orçamento, sai do loop — o erro padrão depois do for avisa
        // o cliente em vez de a plataforma cortar a função no silêncio
        const restante = prazo - Date.now();
        if (restante <= 0) break;
        const signal = AbortSignal.any([
          req.signal,
          AbortSignal.timeout(Math.min(timeoutRound, restante)),
        ]);
        // Sem plano na mesa a rodada pode digitar ao vivo: se ela terminar
        // em tool_call, um reset descarta o preâmbulo antes da consulta.
        // Com plano, segue 100% bufferizada — data errada não pode aparecer
        // nem por um frame antes do guarda numérico.
        const segurar = planos.length > 0;
        const buffer: string[] = [];
        // caracteres já visíveis desta rodada; o reset zera a contagem —
        // texto novo nunca se emenda a um parcial abortado
        let emitido = 0;
        const descartarEmitido = () => {
          if (segurar || emitido === 0) return;
          send({ type: "reset" });
          emitido = 0;
        };
        // escopo por rodada: uma tool inventada aqui não contamina a
        // interpretação das rodadas seguintes
        let toolInventadaRodada = false;
        // o provider cortou no teto de tokens mesmo depois da continuação
        // interna — se esta rodada vira a resposta final, o cliente ganha
        // o chip "continuar" em vez de um texto quebrado em silêncio
        let truncadoMsg = false;
        const r = await chamarModeloStream(historico, sessao, {
          signal,
          onToken: (t) => {
            buffer.push(t);
            if (!segurar) {
              emitido += t.length;
              send({ type: "token", c: t });
            }
          },
          clienteAbortou: () => req.signal.aborted,
          ...chamadaRodada,
        });

        let msg: MsgChat;
        if (r.ok) {
          somarUso(r.usage, r.modelo);
          truncadoMsg = Boolean(r.truncado);
          msg = {
            role: "assistant",
            content: r.content || null,
            tool_calls: r.toolCalls.length ? r.toolCalls : undefined,
          };
        } else if (r.abortado) {
          break; // usuário fechou/stop — sai do loop sem erro
        } else if (r.fallback) {
          dormindoUltimo = Boolean(r.dormindo);
          demorouUltimo = Boolean(r.demorou);
          // provider recusou SSE ou o stream morreu no meio: a rodada
          // refaz em JSON — o reset descarta um parcial já visível antes
          // que a geração nova substitua o buffer por inteiro
          const restanteJson = prazo - Date.now();
          if (restanteJson <= 0) {
            descartarEmitido();
            break;
          }
          const alt = await chamarModelo(historico, sessao, {
            ...chamadaRodada,
            // o fallback JSON não corre contra o `signal` combinado —
            // compartilha o deadline absoluto da rodada; ~1.5s fica pra
            // emitir token + done
            prazoLimite: prazo - 1_500,
          });
          if (!alt.ok) {
            descartarEmitido();
            await liberarPreambuloPendente();
            sendErro(alt.erro, alt.dormindo);
            break;
          }
          somarUso(alt.usage, alt.modelo);
          truncadoMsg = Boolean(alt.truncado);
          msg = alt.mensagem;
          // geração nova substitui a anterior por inteiro: mesmo quando o
          // fallback volta só com tool_call (sem content), o parcial do
          // stream abortado não pode ressuscitar como texto desta rodada
          buffer.length = 0;
          descartarEmitido();
          if (msg.content) buffer.push(msg.content);
        } else {
          descartarEmitido();
          await liberarPreambuloPendente();
          sendErro(r.erro, r.dormindo, r.demorou);
          break;
        }

        historico.push(msg);
        // na síntese final não há schema de ferramentas; se algo exótico
        // ainda assim chegar, ele é ignorado — nunca executado
        const calls = rodadaFinalSemTools
          ? []
          : (msg.tool_calls ?? []).filter((c) => c.type === "function");
        const textoBruto = msg.content || buffer.join("");
        const textoRodada = textoBruto.trim();
        // qualquer texto novo substitui o preâmbulo anterior; com plano,
        // texto + tool segue retido pra validação. Sem plano ele já foi
        // digitado ao vivo — o reset o descarta em vez de reter/duplicar.
        if (textoRodada) preambuloPendente = null;
        if (calls.length && textoRodada && segurar) {
          preambuloPendente = { texto: textoRodada, truncado: truncadoMsg };
        }
        if (calls.length) descartarEmitido();
        if (!calls.length) {
          if (!textoRodada) {
            // a rodada seguinte não produziu resposta: só agora o
            // preâmbulo retido deixa de ser redundante e pode aparecer.
            // Sem preâmbulo e com plano na mesa, a resposta determinística
            // evita a bolha vazia (o modelo às vezes fecha sem texto após
            // gastar o orçamento em reasoning).
            const tinhaPreambulo = preambuloPendente != null;
            await liberarPreambuloPendente();
            if (!tinhaPreambulo && planos.length > 0) {
              const ultimo = planos[planos.length - 1];
              const det = respostaDeterministica({
                ...ultimo,
                payloads: [...planos, ...resultadosTool],
              });
              if (det) send({ type: "token", c: det });
              else sendErro(MSG_FALHA);
            } else if (!tinhaPreambulo) {
              sendErro(MSG_FALHA);
            }
            if (erroEmitido) break;
          } else {
            // mesmo truncado passa pelo guarda quando há plano: parcial
            // sem validação nunca vaza com data inventada
            const preparado = await prepararTextoPlano(textoRodada);
            if (preparado.texto) {
              // sem plano o que já digitou fica na tela; falta só o rabo
              // não emitido (provider JSON/mock que devolve content sem
              // ter streamado). Com plano nada saiu ainda — emite inteiro.
              const faltando = segurar
                ? preparado.texto
                : emitido
                  ? textoBruto.slice(emitido)
                  : preparado.texto;
              if (faltando) send({ type: "token", c: faltando });
            }
            // saiu cortada: em vez de um texto quebrado no ar, o chip
            // ```sugestoes oferece retomar — o histórico já carrega o
            // parcial, então a próxima rodada continua de onde parou.
            // A versão determinística já é fechada; nela o chip não cabe.
            if (truncadoMsg && !preparado.deterministico) {
              truncouFinal = true;
              send({
                type: "token",
                c: '\n\n```sugestoes\n["Continuar de onde parei"]\n```',
              });
            }
          }
          send(eventoDone());
          concluido = true;
          break;
        }

        let executadas = 0;
        for (const tc of calls) {
          toolsTentadas.push(tc.function.name);
          if (executadas >= MAX_TOOLS_RODADA) {
            historico.push({
              role: "tool",
              tool_call_id: tc.id,
              name: tc.function.name,
              content: JSON.stringify({
                ok: false,
                erro:
                  "limite de consultas por rodada; responda com o que já tem",
              }),
            });
            continue;
          }
          executadas++;
          // orçamento segue valendo entre tools — uma query lenta do
          // Supabase não pode matar a função aos 60s sem evento de erro
          if (req.signal.aborted || fechado) break;
          const restanteTc = prazo - Date.now();
          if (restanteTc <= 0) break;
          // status por tool: a pessoa lê o que está acontecendo ("Abrindo
          // a agenda…") em vez de um "consultando" genérico
          send({
            type: "status",
            t: STATUS_TOOL[tc.function.name] ?? "Consultando dados…",
          });
          // guia_consulta: no máximo uma chamada por resposta — se o modelo
          // tentar de novo, devolve "já busquei" em vez de reconsultar, pra
          // forçar a resposta com os trechos que já tem (mimo-v2.6-flash
          // tinha o hábito de re-buscar até estourar iterações)
          let res: unknown;
          let resParaModelo: unknown;
          let dadosPlano: { paraUi: unknown; paraModelo: unknown } | null = null;
          if (tc.function.name === "guia_consulta" && guiaChamado) {
            res = {
              fontes: [],
              nota: "busca já realizada nesta resposta — responda com os trechos anteriores",
            };
            resParaModelo = res;
          } else {
            let args: unknown = {};
            try {
              args = JSON.parse(tc.function.arguments || "{}");
            } catch {
              // JSON quebrado vira {} — a validação zod da tool devolve o
              // erro pro modelo reformular, mesmo caminho de arg inválido
            }
            // race contra o prazo — a tool continua em bg mas a resposta
            // emite o erro dentro do orçamento em vez de morrer calada
            let timerPrazo: ReturnType<typeof setTimeout> | undefined;
            res = await Promise.race([
              executarTool(
                tc.function.name,
                args,
                supabase,
                "chat",
                // papéis já resolvidos no começo da request: sem eles a
                // tool refazia o my_papeis a cada chamada
                papeis,
                undefined,
                requestId,
                // dedup por sessão: mesma tool+args na conversa serve o
                // resultado guardado (90s) em vez de re-rodar a query
                { coletarEvento, dedupKey }
              ),
              new Promise<never>((_, rej) => {
                timerPrazo = setTimeout(() => rej(new Error("prazo")), restanteTc);
              }),
            ])
              .catch(async (e) => {
                if (e instanceof Error && e.message === "prazo") {
                  await liberarPreambuloPendente();
                  sendErro(MSG_FALHA);
                  return null;
                }
                throw e;
              })
              .finally(() => clearTimeout(timerPrazo));
            if (res === null) break;
            const resTool = res as ResultadoTool;
            const resOriginal = res;
            if (tc.function.name === "plano_em_dia" && resTool.ok) {
              dadosPlano = separarDadosPlano(resTool.dados);
            }
            const negada =
              !resTool.ok &&
              /desconhecida|não está disponível/i.test(resTool.erro ?? "");
            if (negada) toolsNegadas.push(tc.function.name);
            if (!resTool.ok && /desconhecida/i.test(resTool.erro ?? "")) {
              toolInventadaRodada = true;
            }
            if (resTool.ok) {
              // escrita em prévia (REALIZA-126): o envelope vai pro card
              // do usuário — a única via de approve — e o tool-result que
              // o modelo recebe é o marcador sanitizado. O confirmacao_id
              // NUNCA entra no histórico: com ele na mão, a tool se
              // auto-aprovaria e o portão humano viraria decorativo.
              const pend = (
                resTool.dados as
                  | { pendente_confirmacao?: Record<string, unknown> }
                  | null
                  | undefined
              )?.pendente_confirmacao;
              if (pend && typeof pend === "object") {
                send({
                  type: "ui",
                  b: {
                    kind: "confirmacao",
                    confirmacao_id: pend.confirmacao_id,
                    tool: pend.tool,
                    args: pend.args ?? {},
                    resumo: pend.resumo,
                    textos: pend.textos,
                    expira_em_minutos: pend.expira_em_minutos,
                    // correlaciona o evento da execução com o da prévia —
                    // o endpoint repassa no dispatch
                    request_id: requestId,
                  },
                });
                res = {
                  ok: true,
                  dados: {
                    status: "aguardando_confirmacao_humana",
                    resumo: pend.resumo,
                  },
                };
              } else {
                // genUI direto: o card sai já — antes da próxima rodada
                // do modelo, que ainda vai pensar e escrever por cima
                const bloco =
                  tc.function.name === "instrumentos_da_dupla"
                    ? uiDosInstrumentos(
                        String(
                          (args as { dupla_id?: unknown } | null)?.dupla_id ?? ""
                        ),
                        resTool.dados
                      )
                    : uiDaTool(
                        tc.function.name,
                        dadosPlano?.paraUi ?? resTool.dados
                      );
                if (bloco) send({ type: "ui", b: bloco });
              }
            }
            if (tc.function.name === "plano_em_dia" && resTool.ok) {
              const dados = (dadosPlano?.paraModelo ?? resTool.dados) as
                | Record<string, unknown>
                | null;
              if (dados && dados.aplicavel !== false) planos.push(dados);
            }
            if (tc.function.name === "guia_consulta") {
              // marca guiaChamado quando a busca rodou (falha permite
              // re-tentativa com args corrigidos em vez de travar a tool)
              const r = res as
                | { ok: true; dados: { fontes?: FonteIa[] } }
                | { ok: false; erro: string };
              if (r.ok) {
                guiaChamado = true;
                for (const f of r.dados.fontes ?? [])
                  fontes.set(`${f.guia}|${f.secao ?? ""}`, f);
              }
            }
            resParaModelo =
              dadosPlano && res === resOriginal
                ? {
                    ...(resOriginal as Record<string, unknown>),
                    dados: dadosPlano.paraModelo,
                  }
                : res;
          }
          // tool negada por papel não vira "fonte" da resposta — a meta
          // listava o nome cru da função que falhou (REALIZA-333)
          const env = res as { ok?: boolean } | null;
          if (!env || env.ok !== false) toolsUsadas.push(tc.function.name);
          resultadosTool.push(resParaModelo);
          historico.push({
            role: "tool",
            tool_call_id: tc.id,
            name: tc.function.name,
            content: JSON.stringify(resParaModelo),
          });
        }
        if (erroEmitido || req.signal.aborted || fechado) break;
        if (Date.now() >= prazo) break;
        // nudge: a partir da 2ª rodada, força o modelo a responder com o
        // que já tem em vez de seguir chamando ferramentas. Se inventou
        // ferramenta NESTA rodada, nomeia o erro — a marca é por rodada e
        // não contamina um fluxo válido que venha depois
        if (i >= 1 && !concluido) {
          historico.push({
            role: "user",
            content: toolInventadaRodada
              ? "A ferramenta que você chamou não existe. Responda agora com base no que você já encontrou, sem chamar ferramentas."
              : "Responda agora com base no que você já encontrou. Não chame mais ferramentas.",
          });
        }
      }

      if (!concluido && !erroEmitido && !req.signal.aborted && !fechado) {
        await liberarPreambuloPendente();
        sendErro(MSG_FALHA, dormindoUltimo, demorouUltimo);
      }

      // evento-resumo da request (sdd D4): um 'resposta' por mensagem com
      // telemetria agregada — correlaciona com 'mensagem' e as tools pelo
      // request_id. Sai no MESMO lote das tools (uma RPC por mensagem).
      // Awaited antes do close: fire-and-forget morria quando a função
      // congelava depois do stream e a telemetria se perdia
      eventos.push({
        canal: "chat",
        tool: "resposta",
        args: {
          tools: toolsUsadas,
          list_cost: uso.listCost || undefined,
          prompt_v: promptV,
          // decisão do roteador auditável no jsonb já existente
          // (REALIZA-299): por que essa mensagem caiu nesse tier
          roteador: { tier, tarefa, papel: papelRota },
          truncado: truncouFinal || undefined,
          // "pill" = clique numa sugestão do empty state; ausente =
          // digitado — entra só quando definida pra não sujar o jsonb
          ...(body.data.origem ? { origem: body.data.origem } : {}),
        },
        ok: concluido,
        erro: erroEmitido ? "erro" : null,
        duracao_ms: Date.now() - t0,
        modelo: modeloUsado ?? null,
        tier,
        tokens_in: uso.in || null,
        tokens_out: uso.out || null,
        tokens_reasoning: uso.reasoning || null,
        cache_read: uso.cache || null,
        custo_usd: uso.custo || null,
        allowance_usd: uso.allowance || null,
        billing_source: uso.billing ?? null,
        request_id: requestId,
        iteracoes,
      });
      try {
        const { error: erroLote } = await supabase.rpc(
          "registrar_ia_eventos_lote",
          { p_eventos: eventos }
        );
        if (erroLote) console.error("registrar_ia_eventos_lote:", erroLote);
      } catch (e) {
        console.error("registrar_ia_eventos_lote:", e);
      }
      try {
        controller.close();
      } catch {
        // já fechado pelo disconnect
      }
    },
    cancel() {
      // client soltou o reader — req.signal aborta o fetch do provider
      // (AbortSignal.any liga os dois); nada mais a fazer aqui
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      // proxies reverso bufferizam SSE por padrão (docs streaming do Next)
      "X-Accel-Buffering": "no",
      // o eval correla a request com o evento 'resposta' (tokens/custo)
      // — uuid opaco, já gravado em ia_eventos desta request
      "x-ia-request-id": requestId,
    },
  });
}
