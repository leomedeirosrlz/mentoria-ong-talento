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
import { lerPublicadaDoLeitor } from "./retrospectiva-geracoes";

/** Sequência persistida da publicada mais alta do leitor, validada por
 *  shape mínimo — o jsonb é opaco e uma montagem truncada não pode virar
 *  tela quebrada; nesse caso o caminho ao vivo assume. */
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

export async function tentarSequenciaEdicaoAgregadaJovem(): Promise<
  CenaSpec[] | null
> {
  try {
    // E3/C3: a edição revista e publicada pela coordenação é o que a jovem
    // vê em primeiro lugar — a view do banco só expõe estado publicada do
    // próprio leitor, então rascunho e revisada nem chegam aqui por
    // construção. Sem publicada ainda, a composição ao vivo segue como
    // piso de demo/dev — o flip final para só-publicada é decisão do
    // lançamento (F16), não desta fatia.
    const publicada = await lerPublicadaDoLeitor("jovem").catch(() => null);
    if (publicada) {
      const cenas = sequenciaDaMontagemPersistida(publicada.montagem_cenas);
      if (cenas) return cenas;
    }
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
