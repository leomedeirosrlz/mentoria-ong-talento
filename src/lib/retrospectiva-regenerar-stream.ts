// Núcleo do "Regenerar todas" em streaming: processa o universo SEQUENCIAL
// pessoa a pessoa, persistindo cada uma assim que termina ("salva por
// partes") e emitindo o progresso a cada pessoa. É a versão por pessoa do
// chunk de jobs-retrospectiva.ts — mesmos contadores e mesma semântica de
// erro isolado (mint/carga/escrita nunca derrubam o fluxo), mas sem esperar
// o trecho inteiro: quem consome (a rota SSE) recebe cada parte na hora.
//
// Retomada: o cursor emitido é o pessoaId da última pessoa concluída,
// trafegando só assinado (codificarCursor). Queda entre o registro e o
// evento pode reprocessar no máximo essa uma pessoa ao continuar — o
// registrar com forcar cria um rascunho revisável duplicado, nunca publica.

import {
  executarLoteRetrospectiva,
  type PessoaElegivelLote,
} from "./retrospectiva-lote";
import type {
  ContadoresChunkRetrospectiva,
  DependenciasChunkRetrospectiva,
} from "./jobs-retrospectiva";
import type { RegistrarGeracao } from "./retrospectiva-geracoes-core";
import { codificarCursor } from "./retrospectiva-lote-fila";

export type EventoRegeneracao =
  | {
      tipo: "progresso";
      contadores: ContadoresChunkRetrospectiva;
      /** Token opaco do cursor de retomada (última pessoa concluída). */
      cursorToken: string | null;
    }
  | {
      tipo: "concluido";
      contadores: ContadoresChunkRetrospectiva;
      cursorToken: null;
    }
  | {
      tipo: "parado";
      contadores: ContadoresChunkRetrospectiva;
      cursorToken: string | null;
    }
  | {
      tipo: "erro";
      mensagem: string;
      cursorToken: string | null;
    };

export interface ResultadoRegeneracaoStream {
  estado: "concluido" | "parado";
  contadores: ContadoresChunkRetrospectiva;
  /** Cursor cru (servidor) de retomada — só para log/auditoria interna. */
  proximoCursor: string | null;
}

export type EmissorEventoRegeneracao = (
  evento: EventoRegeneracao,
) => void | Promise<void>;

const CONTADORES_ZERADOS: ContadoresChunkRetrospectiva = {
  elegiveis: 0,
  processados: 0,
  comCarga: 0,
  semCarga: 0,
  falhasMint: 0,
  falhasCarga: 0,
  rascunhosOk: 0,
  versaoCriada: 0,
  semAlteracao: 0,
  falhasEscrita: 0,
};

/** Serialização SSE do evento (mesmo formato do chat de IA do repo). */
export function formatarEventoSSE(evento: EventoRegeneracao): string {
  return `data: ${JSON.stringify(evento)}\n\n`;
}

/** Comentário SSE de heartbeat: mantém o proxies/túnel acordados durante a
 *  espera de uma pessoa (a IA de um mentor pode passar de 120s). */
export const PING_SSE = ": ping\n\n";

export async function regenerarTodasPorPessoa(
  opcoes: {
    cursor?: string | null;
    signal?: AbortSignal;
    geradoEm?: string;
    codificarCursor?: (cursor: string) => string;
  },
  deps: DependenciasChunkRetrospectiva & { registrar: RegistrarGeracao },
  emitir: EmissorEventoRegeneracao,
): Promise<ResultadoRegeneracaoStream> {
  const codificar = opcoes.codificarCursor ?? codificarCursor;
  const contadores: ContadoresChunkRetrospectiva = { ...CONTADORES_ZERADOS };

  const universo = await deps.montarUniverso();
  contadores.elegiveis = universo.length;
  const ordenadas = [...universo].sort((a, b) =>
    a.pessoaId.localeCompare(b.pessoaId),
  );
  const inicio = opcoes.cursor
    ? ordenadas.findIndex((p) => p.pessoaId > (opcoes.cursor as string))
    : 0;
  const fila: PessoaElegivelLote[] = inicio < 0 ? [] : ordenadas.slice(inicio);

  // Último cursor conhecido (o de entrada, até a primeira pessoa terminar).
  let ultimoCursor: string | null = opcoes.cursor ?? null;
  const tokenAtual = () =>
    ultimoCursor ? codificar(ultimoCursor) : null;

  const parado = async (): Promise<ResultadoRegeneracaoStream> => {
    await emitir({
      tipo: "parado",
      contadores: { ...contadores },
      cursorToken: tokenAtual(),
    });
    return { estado: "parado", contadores, proximoCursor: ultimoCursor };
  };

  // Primeiro evento imediato: a tela já mostra "X de N" antes da 1ª pessoa.
  await emitir({
    tipo: "progresso",
    contadores: { ...contadores },
    cursorToken: tokenAtual(),
  });

  for (let i = 0; i < fila.length; i += 1) {
    if (opcoes.signal?.aborted) return parado();
    const pessoa = fila[i];
    contadores.processados += 1;

    let carga = null as Awaited<
      ReturnType<DependenciasChunkRetrospectiva["carregarCargaPessoa"]>
    >;
    let lancou = false;
    try {
      carga = await deps.carregarCargaPessoa(pessoa);
    } catch (e) {
      lancou = true;
      const msg = e instanceof Error ? e.message : "";
      if (msg.startsWith("sessao_efemera:")) contadores.falhasMint += 1;
      else contadores.falhasCarga += 1;
    }
    if (carga) contadores.comCarga += 1;
    else if (!lancou) contadores.semCarga += 1;

    try {
      const resultado = await executarLoteRetrospectiva(
        [{ pessoaId: pessoa.pessoaId, papel: pessoa.papel, carga }],
        {
          persistir: true,
          registrar: deps.registrar,
          geradoEm: opcoes.geradoEm,
          carregarNotas: deps.carregarNotasPessoa,
          carregarIaConfig: deps.carregarIaConfig,
        },
      );
      contadores.rascunhosOk += resultado.dryRun.filter((d) => d.ok).length;
      for (const r of resultado.persistencia ?? []) {
        if (r.ok && r.versaoCriada) contadores.versaoCriada += 1;
        else if (r.ok) contadores.semAlteracao += 1;
        else if (!r.erro.startsWith("sem carga")) contadores.falhasEscrita += 1;
      }
    } catch {
      // executarLote já isola por par; isto é cinturão extra para uma
      // pessoa nunca derrubar as seguintes.
      contadores.falhasEscrita += 1;
    }

    ultimoCursor = pessoa.pessoaId;
    const temMais = i < fila.length - 1;
    await emitir({
      tipo: "progresso",
      contadores: { ...contadores },
      cursorToken: temMais ? codificar(ultimoCursor) : null,
    });
  }

  if (opcoes.signal?.aborted) return parado();
  await emitir({
    tipo: "concluido",
    contadores: { ...contadores },
    cursorToken: null,
  });
  return { estado: "concluido", contadores, proximoCursor: null };
}
