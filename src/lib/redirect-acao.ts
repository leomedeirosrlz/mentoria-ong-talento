// O Next 16 rejeita a promise client-side da action com NEXT_REDIRECT mesmo
// quando o redirect é o desfecho esperado. `isRedirectError` existe só em
// módulo interno; aqui o digest é validado sem deep-import frágil.
export type ErroRedirectServerAction = Error & {
  digest: `NEXT_REDIRECT;${"push" | "replace"};${string};${303 | 307 | 308};`;
};

export function ehRedirectDeServerAction(
  erro: unknown
): erro is ErroRedirectServerAction {
  if (
    typeof erro !== "object" ||
    erro === null ||
    !("digest" in erro) ||
    typeof (erro as { digest?: unknown }).digest !== "string"
  ) {
    return false;
  }

  const partes = (erro as { digest: string }).digest.split(";");
  const [codigo, tipo] = partes;
  const status = Number(partes.at(-2));
  return (
    codigo === "NEXT_REDIRECT" &&
    (tipo === "push" || tipo === "replace") &&
    partes.length >= 5 &&
    partes.at(-1) === "" &&
    (status === 303 || status === 307 || status === 308)
  );
}
