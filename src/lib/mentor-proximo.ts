import { limboFechado } from "./agenda-minha";
import {
  cobertosDaDupla,
  encontroTemConteudo,
  linkSeguro,
  podeEntrarAgora,
} from "./ciclo";
import { encontrosPrevistos } from "./proximo-encontro";
import type { Encontro } from "./types";

/** O próximo encontro marcado, visto pelo mentor no Início e na ficha.
 *  `encontros` são as rows da dupla já com a regularização aplicada. */
export function momentoDoMentor(
  encontros: Encontro[],
  semRegistro: Encontro | null | undefined,
  agora: Date
) {
  const cobertos = cobertosDaDupla(encontros);
  // o horário previsto já acabou = é registro pendente, não "próximo" (a
  // lista de previstos segura a row por 2h depois do início)
  const proximo =
    encontrosPrevistos(encontros, agora).find(
      (e) =>
        !encontroTemConteudo(e, cobertos) &&
        !limboFechado(e, agora.getTime(), cobertos)
    ) ?? null;
  return {
    proximo,
    /** link da chamada, só dentro da janela de entrar */
    chamada:
      proximo && podeEntrarAgora(proximo.data_hora, agora)
        ? linkSeguro(proximo.link)
        : null,
    comecou:
      !!proximo?.data_hora && new Date(proximo.data_hora).getTime() <= agora.getTime(),
    /** pendência que é de OUTRO encontro que não o próximo */
    registroAntigo:
      semRegistro && semRegistro.id !== proximo?.id ? semRegistro : null,
  };
}
