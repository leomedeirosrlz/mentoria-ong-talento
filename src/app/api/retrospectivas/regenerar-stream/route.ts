// SSE do "Regenerar todas": o servidor regenera pessoa a pessoa,
// persistindo cada uma assim que termina e transmitindo o progresso na
// hora. Um lote inteiro numa resposta só morria no Proxy Read Timeout
// (~125s) da Cloudflare antes de voltar; aqui cada evento renova o prazo
// e o heartbeat segura as esperas longas de uma pessoa só (IA do mentor).
//
// POST (não GET) porque o EventSource do navegador não faz POST nem
// envia body — o cliente lê com fetch+ReadableStream, mesmo padrão do
// chat de IA. Erros pré-stream respondem JSON {error}; depois que o
// stream abre, falha vira evento "erro" e o fluxo fecha limpo.

import { revalidatePath } from "next/cache";
import { contextoFila } from "@/lib/retrospectiva-fila-contexto";
import {
  ERRO_PERSISTIR_RECUSADO,
  DEPS_REAIS_LOTE,
} from "@/lib/jobs-retrospectiva";
import { registrarGeracaoBatch } from "@/lib/retrospectiva-geracoes";
import {
  codificarCursor,
  ERRO_CURSOR_INVALIDO,
  lerCursor,
  registrarDisparoLote,
} from "@/lib/retrospectiva-lote-fila";
import {
  formatarEventoSSE,
  PING_SSE,
  regenerarTodasPorPessoa,
  type EmissorEventoRegeneracao,
} from "@/lib/retrospectiva-regenerar-stream";

export const dynamic = "force-dynamic";

// Heartbeat bem abaixo do Proxy Read Timeout da Cloudflare (~125s):
// 15s dá folga para um enqueue lento sem floodar o túnel.
const HEARTBEAT_MS = 15_000;

function erroJson(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(req: Request) {
  const ctx = await contextoFila();
  if ("error" in ctx) return erroJson(ctx.error, ctx.status);

  // Fail-closed como no disparo da fila: sem a janela aberta no deploy,
  // nada processa — nem um trecho disfarçado.
  if (process.env.RETROSPECTIVA_LOTE_PERSISTIR !== "1") {
    return erroJson(ERRO_PERSISTIR_RECUSADO, 403);
  }

  const corpo = (await req.json().catch(() => null)) as {
    cursorToken?: string | null;
  } | null;
  const cursor = lerCursor(corpo?.cursorToken);
  if (!cursor.ok) return erroJson(ERRO_CURSOR_INVALIDO, 400);

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      let fechado = false;
      const abortCtl = new AbortController();
      if (req.signal.aborted) abortCtl.abort();
      else req.signal.addEventListener("abort", () => abortCtl.abort(), { once: true });

      const send = (texto: string) => {
        if (fechado) return;
        try {
          controller.enqueue(enc.encode(texto));
        } catch {
          fechado = true; // cliente desconectou — para de produzir
        }
      };
      const emitir: EmissorEventoRegeneracao = (evento) =>
        send(formatarEventoSSE(evento));

      // primeiro byte cedo, como no chat de IA: confirma o canal antes
      // de montar o universo (que pode levar segundos)
      send(": ok\n\n");
      const ping = setInterval(() => send(PING_SSE), HEARTBEAT_MS);

      let ultimoToken: string | null = cursor.cursor
        ? codificarCursor(cursor.cursor)
        : null;
      const emitirComToken: EmissorEventoRegeneracao = async (evento) => {
        if (evento.cursorToken !== undefined) ultimoToken = evento.cursorToken;
        await emitir(evento);
      };

      try {
        const resultado = await regenerarTodasPorPessoa(
          { cursor: cursor.cursor, signal: abortCtl.signal },
          {
            ...DEPS_REAIS_LOTE,
            registrar: registrarGeracaoBatch({ forcar: true }),
          },
          emitirComToken,
        );
        registrarDisparoLote(
          ctx.me.id,
          "persistir",
          resultado.contadores,
          resultado.proximoCursor !== null,
        );
        if (resultado.contadores.processados > 0) {
          // espelho do revalidarFila() das actions
          revalidatePath("/retrospectivas");
          revalidatePath("/minha-retrospectiva");
          revalidatePath("/jovem/materiais");
        }
      } catch (e) {
        // Falha fora do isolamento por pessoa (ex.: montar o universo):
        // loga só a mensagem (sem id/nome) e avisa a tela com o cursor
        // da última parte confirmada, para poder continuar.
        console.error(
          "regenerar-stream:",
          e instanceof Error ? e.message : "falha desconhecida",
        );
        await emitir({
          tipo: "erro",
          mensagem:
            "Não consegui preparar a lista de leitores. Feche e tente de novo.",
          cursorToken: ultimoToken,
        });
      } finally {
        clearInterval(ping);
        fechado = true;
        try {
          controller.close();
        } catch {
          // já fechado pelo disconnect
        }
      }
    },
    cancel() {
      // cliente soltou o reader: req.signal aborta e o núcleo para
      // entre pessoas na próxima checagem
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
