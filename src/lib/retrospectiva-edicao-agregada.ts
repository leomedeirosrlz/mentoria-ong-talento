// Entrada do caminho agregado da retrospectiva (D6): carrega a carga da
// jovem, monta a sequência renderizável e nunca lança — qualquer falha ou
// ausência devolve null e a superfície cai no legado intacto. O try/catch
// vive aqui e não na página porque a regra de error-boundaries do repo
// (com razão) não aceita catch no corpo de componente.

import { carregarRetroJovem } from "./retrospectiva-carga";
import {
  montarSequenciaDaEdicao,
  type CenaSpec,
} from "./retrospectiva-edicao-cenas";

export async function tentarSequenciaEdicaoAgregadaJovem(): Promise<
  CenaSpec[] | null
> {
  try {
    const carga = await carregarRetroJovem().catch(() => null);
    if (!carga) return null;
    const sequencia = montarSequenciaDaEdicao(carga);
    // o cartão sempre existe quando a edição é válida — sequência mínima
    // de verdade tem conteúdo além dele
    return sequencia.cenas.length > 1 ? sequencia.cenas : null;
  } catch {
    return null;
  }
}
