import {
  ESTACOES,
  type EstacaoPainelEstado,
  type PainelJornadaLinha,
} from "@/lib/jornada";

/** Estado do lado específico do 360º (mentor ou mentorado) — a estação do
 *  painel filtra só "mentorado", o lado do mentor resolve aqui com a
 *  mesma ordem de regras de estacoesPainelDupla. */
export function estado360(
  linha: PainelJornadaLinha,
  destino: "mentor" | "mentorado",
  encCorrDupla: number
): EstacaoPainelEstado {
  const entregas = (linha.entregas.avaliacao_360 ?? []).filter(
    (e) => e.destino === destino
  );
  if (entregas.some((e) => e.status === "respondido")) return "respondido";
  if (encCorrDupla < ESTACOES.avaliacao_360.encIni) return "trancada";
  if (entregas.some((e) => e.status === "pendente")) return "pendente";
  if (entregas.length) return "expirado";
  return "nao_enviado";
}
