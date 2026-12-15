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
import { lerPublicadaDoLeitor } from "./retrospectiva-geracoes";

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
  return sequencia as CenaSpec[];
}

async function tentarSequenciaAgregada(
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
    const carga = await carregar().catch(() => null);
    if (carga) {
      const sequencia = montarSequenciaDaEdicao(carga);
      // o cartão sempre existe quando a edição é válida — sequência
      // mínima de verdade tem conteúdo além dele
      if (sequencia.cenas.length > 1) return sequencia.cenas;
    }
    return sequenciaDaMontagemPersistida(publicada.montagem_cenas);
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
