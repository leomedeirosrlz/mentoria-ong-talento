import { registroTemConteudo } from "./ciclo";

/** O que falta pro registro contar como entrega, com o texto pra mostrar; null
 *  quando já dá pra salvar. Puro, sobre o mesmo FormData que o form envia,
 *  pra tela e action decidirem pela mesma régua. */
export function faltaConteudoRegistro(form: FormData): string | null {
  const texto = (nome: string) => String(form.get(nome) ?? "").trim() || null;
  const atividades = form.getAll("atividade").map(String);
  const outra = texto("atividade_outro");
  if (outra) atividades.push(outra);
  const temaRoteiro = texto("tema_roteiro");
  const tema = texto("tema");
  // tema herdado do roteiro é contexto, não relato: na criação não conta
  const edicao = form.get("combinados_completos") === "1";
  const temaConteudo =
    tema && (edicao || !temaRoteiro || tema !== temaRoteiro) ? tema : null;
  if (
    registroTemConteudo({
      tema: temaConteudo,
      reflexoes: texto("reflexoes"),
      observacoes: texto("observacoes"),
      atividades,
    })
  )
    return null;
  return temaRoteiro
    ? "Marque ao menos uma atividade ou escreva uma reflexão ou observação."
    : "Preencha ao menos um campo do registro: tema, reflexões, observações ou atividade.";
}
