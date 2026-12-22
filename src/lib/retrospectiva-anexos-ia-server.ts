// Lado servidor dos anexos na retrospectiva do mentor: flag, extração
// local dos PDFs, chamada ao modelo e leitura sob a sessão do mentor.
// Molde de retrospectiva-notas-ia-server.ts; fica fora do módulo puro
// porque aquele entra no grafo de client component e não pode puxar
// provider, storage nem o extrator de PDF. Sem o literal
// `import "server-only"`: o pacote não existe no vitest (ver
// plano-servico.ts). Não importar de client components.
//
// Contrato duro (LGPD, Fase 1):
//   · só PDF enviado pelo próprio mentor (created_by = ele), lido sob a
//     sessão efêmera dele no lote — a RLS de registro_anexos/storage já
//     limita ao mentor/supervisor da dupla, e o filtro por autor fecha
//     o "só do mentor" mesmo se a policy afrouxar;
//   · imagem nunca é baixada: o mime decide antes do download;
//   · o arquivo é baixado para memória, extraído com pdfjs-dist
//     (extrairConteudo) e descartado — o texto cru nunca é persistido
//     nem logado, e o nome do arquivo nunca sai daqui;
//   · ilegível/sem texto vira skip com contador (retrospectiva-anexos-ia),
//     nunca quebra o lote nem a dupla.

import type { SupabaseClient } from "@supabase/supabase-js";
import { chamarModelo, providerConfigurado } from "./ia/provider";
import { conteudoQuaseVazio, extrairConteudo } from "./importar-cronograma/extrair";
import { getMeComCliente, getMinhasDuplas } from "./queries";
import type { RetroCarga } from "./retrospectiva-carga";
import {
  ANEXOS_DOWNLOAD_MAX,
  TIMEOUT_ANEXOS_MS,
  anexosDoPrompt,
  montarPromptAnexos,
  resumosAnexosValidos,
  type AnexoParaPrompt,
  type AnexosDaDupla,
} from "./retrospectiva-anexos-ia";
import type { MomentoRegistros } from "./retrospectiva-notas-ia";

// Espelha o teto de extrairConteudo (8 MB): acima disso a extração já
// recusa, então cortamos antes do download.
const PDF_MAX_BYTES = 8 * 1024 * 1024;
const BUCKET = "registro-anexos";

export async function anexosIaLigado(): Promise<boolean> {
  if (process.env.RETROSPECTIVA_ANEXOS_IA !== "1") return false;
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

async function resumirDupla(anexos: AnexosDaDupla): Promise<MomentoRegistros | null> {
  const { encontros } = anexosDoPrompt(anexos);
  if (!encontros.length) return null;
  try {
    const resposta = await comPrazo(
      chamarModelo(
        montarPromptAnexos(encontros, anexos.sessao),
        `retro-anexos:${anexos.duplaId}`,
        {
          papeis: [],
          tools: [],
          esforco: "baixo",
          maxTokens: 900,
          timeoutMs: TIMEOUT_ANEXOS_MS,
        },
      ),
      TIMEOUT_ANEXOS_MS + 500,
    );
    if (!resposta || !resposta.ok || resposta.truncado) return null;
    return resumosAnexosValidos(
      resposta.mensagem.content,
      anexos.nomes,
      encontros.map((e) => e.numero),
      anexos.sessao,
    );
  } catch {
    return null;
  }
}

/** Resumos "como foi o ano" por dupla, a partir dos anexos do mentor.
 *  Null quando a carga não é de mentor (a edição do jovem nunca recebe
 *  insumo de anexo), a flag está desligada ou nenhuma dupla rendeu. */
export async function gerarResumosDosAnexos(
  carga: RetroCarga,
  anexos: readonly AnexosDaDupla[],
): Promise<Record<string, MomentoRegistros> | null> {
  if (carga.papel !== "mentor" || !(await anexosIaLigado())) return null;
  const capitulos = new Set(carga.edicao.jornadas.map((b) => b.duplaId));
  const saida: Record<string, MomentoRegistros> = {};
  for (const dupla of anexos) {
    if (!capitulos.has(dupla.duplaId)) continue;
    const resumo = await resumirDupla(dupla);
    if (resumo) saida[dupla.duplaId] = resumo;
  }
  return Object.keys(saida).length ? saida : null;
}

// ---------- carga dos anexos (lote) ----------

type AnexoRow = {
  registro_id: string;
  path: string;
  mime: string | null;
  tamanho: number | null;
  created_by: string | null;
};

async function textoDoPdf(
  cliente: SupabaseClient,
  row: AnexoRow,
): Promise<{ texto: string | null; ilegivel?: boolean }> {
  if (row.tamanho != null && row.tamanho > PDF_MAX_BYTES) {
    return { texto: null, ilegivel: true };
  }
  const { data: blob, error } = await cliente.storage
    .from(BUCKET)
    .download(row.path);
  if (error || !blob) return { texto: null, ilegivel: true };
  // Nome fixo e neutro: extrairConteudo só usa a extensão (.pdf) — o
  // nome original do arquivo jamais entra no caminho do prompt.
  const arquivo = new File([blob], "anexo.pdf", { type: "application/pdf" });
  const resultado = await extrairConteudo(arquivo);
  if (!resultado.ok || resultado.extraido.formato !== "texto") {
    return { texto: null, ilegivel: true };
  }
  // PDF escaneado/imagem: camada de texto quase vazia conta como sem
  // texto (a seleção pura credita o contador), não como ilegível.
  if (conteudoQuaseVazio(resultado.extraido)) return { texto: "" };
  return { texto: resultado.extraido.texto };
}

/** Anexos das duplas em que o leitor é o mentor, sob a sessão efêmera
 *  dele. Só os enviados por ele; imagem e não-PDF nem são baixados.
 *  Falha de leitura de uma dupla esvazia só ela — o lote segue. */
export async function carregarAnexosDoMentor(
  cliente: SupabaseClient,
): Promise<AnexosDaDupla[]> {
  const [me, duplas] = await Promise.all([
    getMeComCliente(cliente),
    getMinhasDuplas(cliente),
  ]);
  if (!me) return [];
  const saida: AnexosDaDupla[] = [];
  for (const dupla of duplas.filter((d) => d.mentor?.id === me.id)) {
    const numeroPorRegistro = new Map<string, number>();
    for (const encontro of dupla.encontros ?? []) {
      if (encontro.status === "realizado" && encontro.registro) {
        numeroPorRegistro.set(encontro.registro.id, encontro.numero);
      }
    }
    const registroIds = [...numeroPorRegistro.keys()];
    if (!registroIds.length) continue;
    const { data, error } = await cliente
      .from("registro_anexos")
      .select("registro_id, path, mime, tamanho, created_by")
      .in("registro_id", registroIds)
      .eq("created_by", me.id)
      .order("created_at", { ascending: true });
    if (error) continue;
    const rows = (data ?? []) as AnexoRow[];
    const anexos: AnexoParaPrompt[] = [];
    let downloads = 0;
    for (const row of rows) {
      const numero = numeroPorRegistro.get(row.registro_id);
      if (numero == null) continue;
      const mime = row.mime?.toLowerCase() ?? "";
      if (mime !== "application/pdf" || downloads >= ANEXOS_DOWNLOAD_MAX) {
        // Imagem/não-PDF: entra só o mime para o contador de skip, sem
        // download. Estourou o teto de downloads: vira ilegível na conta
        // da seleção (não baixamos, não inventamos texto).
        anexos.push({
          numero,
          mime: row.mime,
          texto: null,
          ilegivel: mime === "application/pdf" || undefined,
        });
        continue;
      }
      downloads += 1;
      const { texto, ilegivel } = await textoDoPdf(cliente, row).catch(() => ({
        texto: null,
        ilegivel: true,
      }));
      anexos.push({ numero, mime: row.mime, texto, ilegivel });
    }
    saida.push({
      duplaId: dupla.id,
      sessao: dupla.trilha === "especialista",
      nomes: [
        dupla.mentorado?.nome,
        dupla.mentorado?.nome_social,
        dupla.mentor?.nome,
        dupla.mentor?.nome_social,
      ].filter((nome): nome is string => !!nome?.trim()),
      anexos,
    });
  }
  return saida;
}
