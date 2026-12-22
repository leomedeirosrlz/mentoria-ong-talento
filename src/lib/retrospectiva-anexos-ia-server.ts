// Lado servidor dos anexos na retrospectiva do mentor: extração local
// dos PDFs e leitura sob a sessão do mentor. Molde de
// retrospectiva-notas-ia-server.ts; fica fora do módulo puro porque
// aquele entra no grafo de client component e não pode puxar storage
// nem o extrator de PDF. A chamada ao modelo e o validador são os das
// notas: aqui só se carrega o insumo (desenho A, T1). Sem o literal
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
import { conteudoQuaseVazio, extrairConteudo } from "./importar-cronograma/extrair";
import { getMeComCliente, getMinhasDuplas } from "./queries";
import {
  ANEXOS_DOWNLOAD_MAX,
  type AnexoParaPrompt,
  type AnexosDaDupla,
} from "./retrospectiva-anexos-ia";

// Espelha o teto de extrairConteudo (8 MB): acima disso a extração já
// recusa, então cortamos antes do download.
const PDF_MAX_BYTES = 8 * 1024 * 1024;
const BUCKET = "registro-anexos";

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
      if (mime === "application/pdf" && downloads >= ANEXOS_DOWNLOAD_MAX) {
        // Teto de downloads: nem baixa (conta como excedido por teto na
        // seleção, nunca como ilegível).
        anexos.push({ numero, mime: row.mime, texto: null, excedidoTeto: true });
        continue;
      }
      if (mime !== "application/pdf") {
        // Imagem/não-PDF: entra só o mime para o contador de skip, sem
        // download (imagem nunca é baixada nesta fase).
        anexos.push({ numero, mime: row.mime, texto: null });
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
