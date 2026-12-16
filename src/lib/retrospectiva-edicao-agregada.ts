// Entrada do caminho agregado da retrospectiva (D6): carrega a carga do
// leitor, monta a sequência renderizável e nunca lança — qualquer falha
// ou ausência devolve null e a superfície cai no tratamento existente
// (sem edição agregada). O try/catch vive aqui e não na página porque a
// regra de error-boundaries do repo (com razão) não aceita catch no
// corpo de componente.
//
// Semântica de publicação (decisão explícita do usuário, 2026-12-15):
// a PRIMEIRA publicação revisada pela coordenação é o destravamento —
// sem versão publicada, nada da edição agregada é visível ao leitor
// (nem a composição ao vivo não revisada). Depois do destravamento, a
// leitura é VIVA: recalcula dos dados atuais a cada visita, incluindo
// encontros e capítulos novos, sem exigir republicação. O snapshot
// publicado continua no banco como baseline auditável (a fila diff
// contra ele), mas não é mais o texto servido.

import {
  carregarRetroJovem,
  carregarRetroMentor,
  type RetroCarga,
} from "./retrospectiva-carga";
import {
  montarSequenciaDaEdicao,
  type CenaSpec,
} from "./retrospectiva-edicao-cenas";
import { CONECTOR_FALLBACK_NEUTRO } from "./retrospectiva-biblioteca-v7";
import { lerRoteiroSalvo } from "./retrospectiva-roteiro";
import { lerPublicadaDoLeitor } from "./retrospectiva-geracoes";
import { apelidoValido } from "./retrospectiva-apelido-ia";
import { getMe } from "./queries";
import { demoAtivo } from "./demo/mode";
import { comCacheLeituraRetrospectivaViva } from "./retrospectiva-leitura-cache";
import {
  cargaComRegistrosResumidos,
  resumosDaMontagemPublicada,
} from "./retrospectiva-notas-ia";

/** Sequência persistida da publicada mais alta do leitor, validada por
 *  shape mínimo — o jsonb é opaco e uma montagem truncada não pode virar
 *  tela quebrada. Só é fallback quando a recomposição viva falha depois
 *  do destravamento; nunca é a fonte quando a carga viva existe. */
function sequenciaDaMontagemPersistida(
  montagem: unknown,
): CenaSpec[] | null {
  if (
    !montagem ||
    typeof montagem !== "object" ||
    !Array.isArray((montagem as { sequencia?: unknown }).sequencia)
  ) {
    return null;
  }
  const sequencia = (montagem as { sequencia: { tipo?: unknown }[] })
    .sequencia;
  if (
    sequencia.length <= 1 ||
    sequencia.some((cena) => typeof cena?.tipo !== "string")
  ) {
    return null;
  }
  return lerRoteiroSalvo(montagem as Parameters<typeof lerRoteiroSalvo>[0]);
}

// A posição muda quando outra dupla entra na edição. Uma omissão
// revisada pertence à dupla e à junção, nunca ao número da página.
function aplicarOmissoes(
  viva: ReturnType<typeof montarSequenciaDaEdicao>,
  publicada: unknown,
) {
  if (!publicada || typeof publicada !== "object") return viva.cenas;
  const { sequencia, copyPorCapitulo } = publicada as Parameters<typeof lerRoteiroSalvo>[0];
  if (!Array.isArray(sequencia) || !Array.isArray(copyPorCapitulo)) return viva.cenas;
  const omitidas = new Set<string>();
  for (const c of sequencia) {
    if (c?.tipo !== "conector" || c.bibliotecaId !== CONECTOR_FALLBACK_NEUTRO.id) continue;
    const id = copyPorCapitulo.find(b => b?.indiceCapitulo === c.indiceCapitulo)?.duplaId;
    if (id) omitidas.add(`${id}:${c.juncao}`);
  }
  return viva.cenas.filter(c => {
    if (c.tipo !== "conector") return true;
    const id = viva.copyPorCapitulo[c.indiceCapitulo]?.duplaId;
    return !omitidas.has(`${id}:${c.juncao}`);
  });
}

// O apelido revisado só volta pela versão PUBLICADA e só enquanto a
// persona do capítulo for a mesma (mesma dupla, mesmo índice, mesmo id).
// Se o assunto dominante mudou, a tela fica com o apelido de regra até a
// próxima revisão. Rascunho e revisada nunca chegam aqui.
function reaplicarApelidos(
  viva: ReturnType<typeof montarSequenciaDaEdicao>,
  cenas: CenaSpec[],
  publicada: unknown,
): CenaSpec[] {
  if (!publicada || typeof publicada !== "object") return cenas;
  const { sequencia, copyPorCapitulo } = publicada as Parameters<typeof lerRoteiroSalvo>[0];
  if (!Array.isArray(sequencia) || !Array.isArray(copyPorCapitulo)) return cenas;
  let saida = cenas;
  for (const c of sequencia) {
    if (c?.tipo !== "copy" || c.cenaId !== "perfil") continue;
    const personaId = /^persona:(.+)$/.exec(c.fatoOrigem ?? "")?.[1];
    const apelido = apelidoValido(c.texto);
    if (!personaId || !apelido) continue;
    const duplaPublicada = copyPorCapitulo.find(
      (b) => b?.indiceCapitulo === c.indiceCapitulo,
    )?.duplaId;
    if (!duplaPublicada || viva.copyPorCapitulo[c.indiceCapitulo]?.duplaId !== duplaPublicada) {
      continue;
    }
    const posicao = saida.findIndex(
      (cena) =>
        cena.tipo === "momento" &&
        cena.indiceCapitulo === c.indiceCapitulo &&
        cena.momento.tipo === "persona" &&
        cena.momento.id === personaId,
    );
    const jaTem = saida.some(
      (cena) =>
        cena.tipo === "copy" &&
        cena.indiceCapitulo === c.indiceCapitulo &&
        cena.cenaId === "perfil",
    );
    if (posicao < 0 || jaTem) continue;
    saida = [
      ...saida.slice(0, posicao + 1),
      {
        tipo: "copy",
        chave: `copy:${c.indiceCapitulo}:perfil`,
        indiceCapitulo: c.indiceCapitulo,
        cenaId: "perfil",
        texto: apelido,
        fatoOrigem: `persona:${personaId}`,
      },
      ...saida.slice(posicao + 1),
    ];
  }
  return saida;
}

async function montarDaLeituraViva(
  papel: "jovem" | "mentor",
  carregar: () => Promise<RetroCarga | null>,
): Promise<CenaSpec[] | null> {
  try {
    // Primeira publicação revisada destrava; antes dela, nada visível.
    // A view do banco só expõe estado publicada do próprio leitor, então
    // rascunho/revisada nem chegam aqui por construção.
    const publicada = await lerPublicadaDoLeitor(papel).catch(() => null);
    if (!publicada) return null;

    // Pós-destrave: composição recalculada ao vivo dos dados atuais —
    // encontro novo e capítulo novo entram sem republicar.
    const cargaViva = await carregar().catch(() => null);
    // O resumo das notas do mentor só volta da versão publicada (revisada
    // pela coordenação); a leitura viva nunca lê nota interna nem chama o
    // modelo.
    const carga =
      cargaViva && papel === "mentor"
        ? cargaComRegistrosResumidos(
            cargaViva,
            resumosDaMontagemPublicada(publicada.montagem_cenas),
          )
        : cargaViva;
    if (carga) {
      const sequencia = montarSequenciaDaEdicao(carga);
      // o cartão sempre existe quando a edição é válida — sequência
      // mínima de verdade tem conteúdo além dele
      if (sequencia.cenas.length > 1) {
        const cenas = aplicarOmissoes(sequencia, publicada.montagem_cenas);
        return reaplicarApelidos(sequencia, cenas, publicada.montagem_cenas);
      }
    }
    return sequenciaDaMontagemPersistida(publicada.montagem_cenas);
  } catch {
    return null;
  }
}

async function tentarSequenciaAgregada(
  papel: "jovem" | "mentor",
  carregar: () => Promise<RetroCarga | null>,
): Promise<CenaSpec[] | null> {
  try {
    // Identidade do leitor autenticado define a chave estrita (leitor:papel).
    // O getMe é React.cache por request (as páginas já o leram no layout).
    // Demo (persona sintética compartilhada pelo papel) não entra no cache.
    const eu = await getMe().catch(() => null);
    const carregarViva = () => montarDaLeituraViva(papel, carregar);
    if (!eu?.id || (await demoAtivo().catch(() => true))) {
      return await carregarViva();
    }
    return await comCacheLeituraRetrospectivaViva(eu.id, papel, carregarViva);
  } catch {
    return null;
  }
}

export function tentarSequenciaEdicaoAgregadaJovem(): Promise<CenaSpec[] | null> {
  return tentarSequenciaAgregada("jovem", carregarRetroJovem);
}

export function tentarSequenciaEdicaoAgregadaMentor(): Promise<CenaSpec[] | null> {
  return tentarSequenciaAgregada("mentor", carregarRetroMentor);
}
