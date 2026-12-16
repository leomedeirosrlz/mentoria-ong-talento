// Conclusões curtas que fecham cada story depois do dado: a pergunta abre, o
// número responde e uma linha comenta o número. São calculadas na hora de
// desenhar, a partir dos mesmos dados da tela: não entram na montagem
// revisada nem na fontes_hash, e nunca afirmam algo que o número não diz.
// Copy pt-BR sem travessão. Nenhuma frase fala de outra pessoa pelo nome nem
// supõe gênero.

import type { Duracao } from "./retrospectiva-momentos";

type Papel = "jovem" | "mentor";

const DIA = 86_400_000;

function diaUtc(iso: string | null | undefined): number | null {
  const dia = iso?.slice(0, 10);
  if (!dia || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return null;
  const t = Date.parse(`${dia}T12:00:00Z`);
  return Number.isFinite(t) ? t : null;
}

/** Quantos dias depois do início da turma veio a primeira conversa. Null
 *  quando falta uma das datas ou a conversa veio antes da turma. */
export function diasAteOPrimeiroEncontro(
  inicioTurma: string | null | undefined,
  primeiraData: string | null | undefined,
): number | null {
  const turma = diaUtc(inicioTurma);
  const primeiro = diaUtc(primeiraData);
  if (turma == null || primeiro == null || primeiro < turma) return null;
  return Math.round((primeiro - turma) / DIA);
}

/** Segundo card: a distância entre o início da turma e a primeira conversa. */
export function conclusaoDoPrimeiroDia({
  inicioTurma,
  primeiraData,
  sessao = false,
}: {
  inicioTurma: string | null | undefined;
  primeiraData: string | null | undefined;
  sessao?: boolean;
}): string | null {
  // A trilha especialista não tem turma: a sessão é marcada à parte.
  if (sessao) return null;
  const turma = diaUtc(inicioTurma);
  const primeiro = diaUtc(primeiraData);
  if (turma != null && primeiro != null && primeiro < turma)
    return "Vocês começaram antes mesmo da turma. Que vontade de começar!";
  const dias = diasAteOPrimeiroEncontro(inicioTurma, primeiraData);
  if (dias == null) return null;
  if (dias === 0) return "Vocês começaram no mesmo dia da turma. Sem perder tempo!";
  if (dias === 1) return "Que rápido! Vocês começaram um dia depois do início da turma.";
  if (dias <= 7) return `Que rápido! Vocês começaram ${dias} dias depois do início da turma.`;
  if (dias <= 21) return `Em ${dias} dias, vocês já estavam conversando.`;
  return "Vocês começaram um pouco depois da turma. O importante é que começaram!";
}

/** De que conversas é a soma, na palavra da frase ("meio dia de mentoria"). */
export type EscopoDasHoras = "programa" | "mentoria" | "especialista";

function doQue(escopo: EscopoDasHoras | undefined) {
  return escopo === "mentoria" ? "mentoria" : escopo === "especialista" ? "sessões" : "conversa";
}

/** Fecho do relógio, pela faixa do total. Substitui o "Tudo isso de
 *  conversa." e não repete a frase do marco que o contador acabou de passar
 *  (4 h, 12 h, 24 h, 48 h). */
export function conclusaoDasHoras(minutos: number, escopo?: EscopoDasHoras): string {
  const horas = minutos / 60;
  const de = doQue(escopo);
  if (horas < 1) return "Cada minuto contou.";
  if (horas < 4) return "Cada hora contou.";
  if (horas < 8) return `Mais do que uma tarde inteira de ${de}!`;
  if (horas < 12) return `Quase meio dia de ${de}!`;
  if (horas < 13) return `Meio dia inteiro de ${de}!`;
  if (horas < 20) return `Isso é mais do que meio dia de ${de}!`;
  if (horas < 24) return `Quase um dia inteiro de ${de}!`;
  if (horas < 25) return `Um dia inteiro de ${de}!`;
  if (horas < 48) return `Mais de um dia inteiro de ${de}!`;
  return `Mais de dois dias inteiros de ${de}!`;
}

/** Quando a sessão combinada junta dois encontros numa conversa, a soma de
 *  horas é das conversas, e a tela diz isso para o número bater com a
 *  contagem de encontros. Null quando os dois números são iguais. */
export function detalheDasConversas({
  conversas,
  encontros,
  sessao = false,
}: {
  conversas: number | null | undefined;
  encontros: number;
  sessao?: boolean;
}): string | null {
  if (!conversas || conversas <= 0 || conversas >= encontros) return null;
  const unidade = sessao ? "sessão" : "conversa";
  if (conversas === 1) return `Foi uma ${unidade} só, que valeu por ${encontros} encontros.`;
  return `Foram ${conversas} ${sessao ? "sessões" : "conversas"}: algumas valeram por dois encontros.`;
}

/** O que o relógio diz ao passar por cada marco da contagem. */
export const FRASES_DOS_MARCOS: Record<number, string> = {
  4: "Uma tarde inteira? Um pouco mais!",
  12: "Meio dia? Ainda tem mais!",
  24: "Um dia inteiro? E continua!",
  48: "Dois dias inteiros? Tem mais!",
};

/** Fecho da contagem de encontros (ou sessões). */
export function conclusaoDosEncontros({
  realizados,
  sessao,
  papel,
}: {
  realizados: number;
  sessao: boolean;
  papel: Papel;
}): string | null {
  if (realizados <= 0) return null;
  if (sessao) {
    if (papel === "mentor")
      return realizados === 1
        ? "Uma sessão pra mostrar sua profissão de perto."
        : "Cada sessão abriu sua profissão pra alguém.";
    return realizados === 1 ? "Uma porta aberta pra conhecer uma profissão." : "Cada sessão abriu uma porta nova.";
  }
  if (realizados === 1) return "Todo começo conta.";
  if (realizados <= 4) return "Cada encontro contou.";
  if (realizados <= 9) return "A conversa engrenou!";
  if (realizados <= 15) return "Que constância!";
  return "Que jornada!";
}

/** Fecho do tempo de mentoria (o calendário só aparece a partir de 2 meses). */
export function conclusaoDoTempoJuntos(duracao: Duracao): string | null {
  if (duracao.meses >= 12) return "Um ano inteiro lado a lado!";
  if (duracao.meses >= 6) return "Meio ano lado a lado!";
  if (duracao.meses >= 4) return "Uns bons meses de parceria.";
  if (duracao.meses >= 2) return "E passou rápido, não passou?";
  return null;
}

/** Fecho do "sentiu que avançou?", pela proporção de sim. */
export function conclusaoDoAvanco(sim: number, de: number): string | null {
  if (de <= 0 || sim < 0) return null;
  const p = Math.min(1, sim / de);
  if (p >= 0.8) return "Esse match foi certeiro, hein!";
  if (p >= 0.5) return "Na maior parte das vezes, você saiu andando pra frente.";
  return "Tudo bem, às vezes a jornada é mais difícil do que parece.";
}

/** Fecho da nota média (0 a 5). A do mentor é a que a jovem deu às
 *  mentorias; a da jovem é a que ela mesma deu às conversas. */
export function conclusaoDaNota(media: number, papel: Papel): string | null {
  if (!Number.isFinite(media) || media <= 0) return null;
  if (papel === "mentor") {
    if (media >= 4.95) return "Nota máxima! Que incrível.";
    if (media >= 4.5) return "Que incrível! Suas mentorias marcaram.";
    if (media >= 4) return "Muito bem! Dá orgulho, hein.";
    if (media >= 3) return "Um bom caminho, e sempre podemos melhorar.";
    return "Sempre podemos melhorar. A próxima mentoria começa daqui.";
  }
  if (media >= 4.5) return "Você saiu das conversas lá em cima!";
  if (media >= 4) return "As conversas valeram a pena.";
  if (media >= 3) return "Teve conversa boa e conversa difícil. Faz parte.";
  return "Tudo bem, às vezes a jornada é mais difícil do que parece.";
}

/** Fecho dos combinados, pela proporção cumprida. */
export function conclusaoDosCombinados(feitos: number, total: number): string | null {
  if (total <= 0 || feitos <= 0) return null;
  const p = Math.min(1, feitos / total);
  if (p >= 1) return "Combinado é combinado: tudo cumprido!";
  if (p >= 0.5) return "Mais da metade saiu do papel.";
  return "Cada combinado cumprido é um passo dado.";
}
