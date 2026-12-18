// Núcleo PURO da persistência versionada das edições agregadas (Fatia E3).
// Separado do wiring de servidor (./retrospectiva-geracoes) porque a fila
// de revisão — componente client — consome os tipos e o diff daqui: este
// módulo não pode importar NADA de servidor (supabase/server, admin,
// next/headers), senão o bundle do browser quebra o build.

import {
  montarRascunhoDryRun,
  type RetroDryRunPar,
  type RetroDryRunRascunho,
} from "./retrospectiva-dry-run";
import { montarEntradaDaCarga } from "./retrospectiva-edicao-cenas";
import { CONECTOR_FALLBACK_NEUTRO } from "./retrospectiva-biblioteca-v7";
import type { CenaSpec } from "./retrospectiva-edicao-cenas";
import type { Json } from "./database.types";

export type MontagemPersistida = {
  sequencia: CenaSpec[];
  conectores: RetroDryRunRascunho["conectores"];
  omissoesConectores: RetroDryRunRascunho["omissoesConectores"];
  cenasSuprimidas: RetroDryRunRascunho["cenasSuprimidas"];
  omissoesCopy: RetroDryRunRascunho["omissoesCopy"];
  copyPorCapitulo: RetroDryRunRascunho["copyPorCapitulo"];
  checklist: RetroDryRunRascunho["checklist"];
  slotsPendentes: string[];
};

export function montagemDoRascunho(
  rascunho: RetroDryRunRascunho,
): MontagemPersistida {
  return {
    sequencia: rascunho.sequencia,
    conectores: rascunho.conectores,
    omissoesConectores: rascunho.omissoesConectores,
    cenasSuprimidas: rascunho.cenasSuprimidas,
    omissoesCopy: rascunho.omissoesCopy,
    copyPorCapitulo: rascunho.copyPorCapitulo,
    checklist: rascunho.checklist,
    slotsPendentes: rascunho.slotsPendentes,
  };
}

/** Snapshot factual congelado da montagem — a inspeção da fila rastreia
 *  cada número à variável de origem por aqui, e o diff contra a versão
 *  anterior compara fatos, não texto solto. */
export function fatosSnapshotDaCarga(
  carga: NonNullable<RetroDryRunPar["carga"]>,
  geradoEm: string,
): Json {
  const entrada = montarEntradaDaCarga(carga, geradoEm);
  return JSON.parse(
    JSON.stringify({ fatos: entrada.fatos, edicao_key: entrada.edicao_key }),
  ) as Json;
}

/** Motivo padronizado da regeneração pedida na fila (tecla G). O banco
 *  reconhece esse texto na RPC (0257) e o wiring do batch o usa para não
 *  confundir "regenerar" com uma rejeição manual, que só cede quando os
 *  fatos mudam. */
export const MOTIVO_REGENERACAO =
  "Regeneração solicitada na revisão — a próxima montagem refaz esta edição.";

/** Alias mantido para os consumidores/testes da integração local. */
export const MOTIVO_REJEICAO_REGENERACAO = MOTIVO_REGENERACAO;

/** Assinatura da RPC no banco — injetada no núcleo puro. Devolve o id da
 *  versão criada ou null no no-op de mesma hash. */

export type RegistrarGeracao = (entrada: {
  leitor: string;
  papel: string;
  edicaoKey: string;
  fontesHash: string;
  fatos: Json;
  montagem: Json;
  geradoEm: string;
}) => Promise<{ id: string | null } | { erro: string }>;

export type ResultadoPersistencia =
  | {
      ok: true;
      pessoaId: string;
      papel: string;
      edicaoKey: string;
      versaoCriada: boolean;
    }
  | { ok: false; pessoaId: string; papel: string; erro: string };

/** Núcleo puro da persistência: monta o rascunho de cada par com o MESMO
 *  carimbo (determinismo dentro do lote) e registra via função injetada.
 *  Erro de um par nunca derruba o lote — mesmo contrato do dry-run, porque
 *  uma edição quebrada não pode impedir a revisão das outras. */
export async function persistirRascunhosComRegistrar(
  pares: readonly RetroDryRunPar[],
  registrar: RegistrarGeracao,
  opcoes?: { geradoEm?: string },
): Promise<ResultadoPersistencia[]> {
  const geradoEm = opcoes?.geradoEm ?? new Date().toISOString();
  const resultados: ResultadoPersistencia[] = [];
  for (const par of pares) {
    if (!par.carga) {
      resultados.push({
        ok: false,
        pessoaId: par.pessoaId,
        papel: par.papel,
        erro: "sem carga — leitor sem acesso ou sem encontros elegíveis",
      });
      continue;
    }
    try {
      const rascunho = montarRascunhoDryRun(par, { geradoEm });
      const fatos = fatosSnapshotDaCarga(par.carga, geradoEm);
      const montagem = JSON.parse(
        JSON.stringify(montagemDoRascunho(rascunho)),
      ) as Json;
      const resposta = await registrar({
        leitor: par.pessoaId,
        papel: par.papel,
        edicaoKey: rascunho.edicao_key,
        fontesHash: rascunho.fontes_hash,
        fatos,
        montagem,
        geradoEm,
      });
      if ("erro" in resposta) {
        resultados.push({
          ok: false,
          pessoaId: par.pessoaId,
          papel: par.papel,
          erro: resposta.erro,
        });
      } else {
        resultados.push({
          ok: true,
          pessoaId: par.pessoaId,
          papel: par.papel,
          edicaoKey: rascunho.edicao_key,
          versaoCriada: resposta.id !== null,
        });
      }
    } catch (erro) {
      resultados.push({
        ok: false,
        pessoaId: par.pessoaId,
        papel: par.papel,
        erro: erro instanceof Error ? erro.message : "falha desconhecida",
      });
    }
  }
  return resultados;
}

/** A montagem guarda o neutro como marca de omissão para auditoria.
 *  A leitura pula essa fala na prévia e na edição do leitor.
 *  O checklist embutido na montagem NÃO é reavaliado aqui — ele reflete a
 *  auditoria da geração original; a omissão em si fica registrada no ledger
 *  de eventos pela RPC de atualização. */
export function omitirConectorNaMontagem(
  montagem: MontagemPersistida,
  chaveConector: string,
): MontagemPersistida | null {
  // chave canônica da cena conector no adaptador: conector:{cap}:{junção}
  const sequencia = montagem.sequencia.map((cena) => {
    if (cena.tipo !== "conector" || cena.chave !== chaveConector) return cena;
    return {
      ...cena,
      texto: CONECTOR_FALLBACK_NEUTRO.texto,
      bibliotecaId: CONECTOR_FALLBACK_NEUTRO.id,
    };
  });
  const mudou = sequencia.some(
    (cena, indice) => cena !== montagem.sequencia[indice],
  );
  if (!mudou) return null;
  const alvo = chaveConector.replace(/^conector:/, "");
  const conectores = montagem.conectores.map((conector) => {
    if (`${conector.indiceCapitulo}:${conector.juncao}` !== alvo) {
      return conector;
    }
    return {
      ...conector,
      texto: CONECTOR_FALLBACK_NEUTRO.texto,
      bibliotecaId: CONECTOR_FALLBACK_NEUTRO.id,
      origem: CONECTOR_FALLBACK_NEUTRO.id,
      fallback: true,
    };
  });
  return { ...montagem, sequencia, conectores };
}

/** Diff compacto de duas montagens persistidas: compara texto a texto por
 *  chave de cena — o que mudou de verdade entre versões, sem ruído de
 *  formatação. Alimenta o painel "versão n contra a publicada" da fila. */
export function diffMontagens(
  atual: MontagemPersistida,
  anterior: MontagemPersistida,
): { total: number; mudadas: number; novas: number; sumidas: number } {
  const mapaAnterior = new Map(anterior.sequencia.map((c) => [c.chave, c]));
  const mapaAtual = new Map(atual.sequencia.map((c) => [c.chave, c]));
  let mudadas = 0;
  let novas = 0;
  for (const [chave, cena] of mapaAtual) {
    const antes = mapaAnterior.get(chave);
    if (!antes) novas += 1;
    else if (JSON.stringify(antes) !== JSON.stringify(cena)) mudadas += 1;
  }
  const sumidas = [...mapaAnterior.keys()].filter(
    (c) => !mapaAtual.has(c),
  ).length;
  return { total: mapaAtual.size, mudadas, novas, sumidas };
}

export type FilaRetrospectivaItem = {
  id: string;
  leitor_profile_id: string;
  papel_leitura: "jovem" | "mentor";
  edicao_key: string;
  versao: number;
  fontes_hash: string;
  fatos_snapshot: Json;
  montagem_cenas: Json;
  estado: "rascunho" | "revisada" | "publicada" | "rejeitada";
  motivo_rejeicao?: string | null;
  conectorOmitido?: boolean;
  gerado_em: string;
  criado_em: string;
  leitor_nome: string | null;
};

