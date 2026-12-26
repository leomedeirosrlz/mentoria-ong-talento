// A Liza reage ao assunto: em conversa sobre sofrimento ela acolhe, em vez de
// comemorar a resposta com piscadela. Só muda a expressão do rosto; não
// classifica a pessoa, não grava nem envia nada.
const DELICADO = [
  /\b(suic|se matar|me matar|tirar a (?:propria )?vida|automutil|se cort(?:ar|ando))/,
  /\b(depress|ansiedade|ansios|panico|angusti|desesper|sofrend|sofriment|choran|chorou|triste|tristeza|luto|faleceu|morreu|morte)/,
  /\b(abus(?:o|ad|ou)|violenci|agredi|agress|assedi|ameac|bullying|racismo|discrimin|homofob|transfob)/,
  /\b(passando fome|sem comida|despej|foi expuls|fui expuls|crise|internad|hospital|overdose)/,
  /\b(quer(?:o|em)? desistir|pens(?:o|a|ando) em desistir|sobrecarregad|esgotad|nao aguent)/,
];

export function assuntoDelicado(texto: string | undefined): boolean {
  if (!texto) return false;
  const t = texto.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return DELICADO.some((r) => r.test(t));
}
