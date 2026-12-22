// Lado servidor do resumo das notas do mentor (spec 034, US6): flag, chamada
// ao modelo e leitura das notas sob a sessão do mentor. Fica fora de
// retrospectiva-notas-ia.ts porque aquele módulo entra no grafo de client
// component (fila de revisão → dry-run) e não pode puxar provider nem queries.
// Sem o literal `import "server-only"`: o pacote não existe no vitest (ver
// plano-servico.ts). Não importar de client components.

import type { SupabaseClient } from "@supabase/supabase-js";
import { chamarModelo, providerConfigurado } from "./ia/provider";
import { getMeComCliente, getMinhasDuplas } from "./queries";
import type { RetroCarga } from "./retrospectiva-carga";
import {
  MIN_RESUMOS,
  TIMEOUT_NOTAS_MS,
  encontrosDoPrompt,
  montarPromptNotas,
  resumosValidos,
  type MomentoRegistros,
  type NotasDaDupla,
} from "./retrospectiva-notas-ia";

export async function notasIaLigado(): Promise<boolean> {
  if (process.env.RETROSPECTIVA_NOTAS_IA !== "1") return false;
  return providerConfigurado();
}

// ---------- chamada ----------

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

async function resumirDupla(notas: NotasDaDupla): Promise<MomentoRegistros | null> {
  const encontros = encontrosDoPrompt(notas);
  const temDocumento = encontros.some((e) => e.documento);
  if (encontros.length < (temDocumento ? 1 : MIN_RESUMOS)) return null;
  try {
    const resposta = await comPrazo(
      chamarModelo(
        montarPromptNotas(encontros, notas.sessao),
        `retro-notas:${notas.duplaId}`,
        {
          papeis: [],
          tools: [],
          esforco: "baixo",
          maxTokens: 900,
          timeoutMs: TIMEOUT_NOTAS_MS,
        },
      ),
      TIMEOUT_NOTAS_MS + 500,
    );
    if (!resposta || !resposta.ok || resposta.truncado) return null;
    return resumosValidos(
      resposta.mensagem.content,
      notas,
      encontros.map((e) => e.numero),
      temDocumento ? "resumo-anexos" : "resumo-notas",
    );
  } catch {
    return null;
  }
}

/** Resumos por dupla do mentor (chave duplaId). Null quando nenhuma flag
 *  de insumo está ligada, a carga não é de mentor ou nenhuma dupla rendeu
 *  resumo. `anexos: true` autoriza a chamada mesmo sem a flag das notas —
 *  é o caso de dupla só com documento de anexo, que entra pelo mesmo
 *  prompt (campo documento) e sai com origem "resumo-anexos". */
export async function gerarResumosDasNotas(
  carga: RetroCarga,
  notas: readonly NotasDaDupla[],
  opcoes: { anexos?: boolean } = {},
): Promise<Record<string, MomentoRegistros> | null> {
  if (carga.papel !== "mentor") return null;
  const ligado =
    (await notasIaLigado()) ||
    (opcoes.anexos === true && process.env.RETROSPECTIVA_ANEXOS_IA === "1" && providerConfigurado());
  if (!ligado) return null;
  const capitulos = new Set(carga.edicao.jornadas.map((b) => b.duplaId));
  const saida: Record<string, MomentoRegistros> = {};
  for (const dupla of notas) {
    if (!capitulos.has(dupla.duplaId)) continue;
    const resumo = await resumirDupla(dupla);
    if (resumo) saida[dupla.duplaId] = resumo;
  }
  return Object.keys(saida).length ? saida : null;
}

// ---------- carga das notas (lote) ----------

/** Lê as notas das duplas em que o leitor é o mentor, sob a sessão efêmera
 *  dele (a RLS já devolve só o que ele escreveu ou pode ler). */
export async function carregarNotasDoMentor(
  cliente: SupabaseClient,
): Promise<NotasDaDupla[]> {
  const [me, duplas] = await Promise.all([
    getMeComCliente(cliente),
    getMinhasDuplas(cliente),
  ]);
  if (!me) return [];
  return duplas
    .filter((dupla) => dupla.mentor?.id === me.id)
    .map((dupla) => ({
      duplaId: dupla.id,
      sessao: dupla.trilha === "especialista",
      nomes: [
        dupla.mentorado?.nome,
        dupla.mentorado?.nome_social,
        dupla.mentor?.nome,
        dupla.mentor?.nome_social,
      ].filter((nome): nome is string => !!nome?.trim()),
      encontros: dupla.encontros
        .filter((e) => e.status === "realizado" && e.registro)
        .sort((a, b) => a.numero - b.numero)
        .map((e) => ({
          numero: e.numero,
          tema: e.registro?.tema ?? null,
          reflexoes: e.registro?.reflexoes ?? null,
          observacoes: e.registro?.observacoes ?? null,
          proximoPassoDetalhe:
            e.registro?.proximo_passo === "outro"
              ? (e.registro?.proximo_passo_detalhe ?? null)
              : null,
        })),
    }));
}
