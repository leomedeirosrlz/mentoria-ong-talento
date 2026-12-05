// systemPromptIa — o prompt é curto de propósito: o escopo mora nas tools
// (allowlist + RLS), então o texto ensina COMO responder e quando chamar.
// Aqui se prova o que só o texto garante: o label do papel na voz certa
// (inclusive o híbrido "A + B"), o vocabulário fechado de rotas internas
// que vira chip de ação, e os guardrails que nenhuma tool carrega —
// não inventar dado, crise escala pra humano, LGPD.

import { describe, expect, it } from "vitest";
import { systemPromptIa } from "@/lib/ia/prompts";
import type { AppRole } from "@/lib/types";

describe("papel no prompt", () => {
  // os labels são os mesmos da interface (papelLabel) — o assistente se
  // apresenta pro usuário com o nome que ele já vê no app
  const casos: { papeis: AppRole[]; label: string }[] = [
    { papeis: ["coordenacao"], label: "Coordenação" },
    { papeis: ["supervisor"], label: "Auxiliar executivo" },
    { papeis: ["mentor_dpp"], label: "Mentor DPP" },
    { papeis: ["mentor_especialista"], label: "Mentor especialista" },
    { papeis: ["mentorado"], label: "Mentorado" },
  ];

  for (const { papeis, label } of casos) {
    it(`${papeis[0]} aparece como "${label}"`, () => {
      expect(systemPromptIa(papeis)).toContain(`papel de ${label}`);
    });
  }

  it("híbrido vira 'A + B' na ordem em que os papéis vieram", () => {
    // mentor DPP + especialista é o caso real do programa (0085); o
    // join por " + " é o que diferencia de um papel só
    expect(systemPromptIa(["mentor_dpp", "mentor_especialista"])).toContain(
      "papel de Mentor DPP + Mentor especialista"
    );
    expect(systemPromptIa(["supervisor", "coordenacao"])).toContain(
      "papel de Auxiliar executivo + Coordenação"
    );
  });

  it("lista vazia cai no fallback honesto em vez de inventar papel", () => {
    expect(systemPromptIa([])).toContain("papel ainda não definido");
  });
});

describe("rotas internas", () => {
  const prompt = systemPromptIa(["coordenacao"]);

  it("lista o vocabulário fechado de rotas da plataforma", () => {
    // o modelo só pode linkar o que existe — os chips de ação da UI
    // (REALIZA-286) confiam nesse vocabulário
    for (const rota of [
      "/duplas",
      "/agenda",
      "/registros",
      "/materiais",
      "/pessoas/",
      "/chamados",
      "/relatorios",
    ]) {
      expect(prompt).toContain(rota);
    }
  });

  it("proíbe rota fora da lista e dá o exemplo de link em markdown", () => {
    expect(prompt).toContain("Não invente rotas");
    // o exemplo é o que ensina o formato que a UI transforma em botão
    expect(prompt).toMatch(/\[[^\]]+\]\(\/duplas\/[^)]+\)/);
  });
});

describe("guardrails", () => {
  const prompt = systemPromptIa(["coordenacao"]);

  it("fixa regularizado por resumo como balde separado e sem texto livre", () => {
    expect(prompt).toContain("regularizado por resumo");
    expect(prompt).toContain("realizado com registro");
    expect(prompt).toContain("resolvido por plano");
    expect(prompt).toContain("Não leia, resuma nem exponha texto livre");
    expect(prompt).toContain('Nunca use nem pronuncie a palavra "anistia"');
  });

  it("proíbe inventar dados — números, nomes e fatos só vêm das tools", () => {
    expect(prompt).toContain("NUNCA invente dados");
    expect(prompt).toContain("ferramenta");
    // sem tool pra pergunta, a resposta honesta é "não tenho acesso"
    expect(prompt).toContain("não tem acesso");
  });

  it("insight operacional manda usar a tool em vez de negar acesso (REALIZA-465)", () => {
    // adesão, saúde, tendência e adoção têm leitura pronta: o prompt não
    // pode mandar o modelo responder "não tenho acesso" pra elas
    expect(prompt).toContain("operacional_insights");
    for (const termo of ["adesão", "saúde", "tendência", "adoção", "indicadores"]) {
      expect(prompt).toContain(termo);
    }
    // a leitura não tem card: os números vão no texto
    expect(prompt).toContain("não tem card");
  });

  it("crise, violência e violação de direitos escalam pra humano", () => {
    expect(prompt).toContain("crise");
    // o assistente não resolve — orienta acionar gente do programa
    expect(prompt).toContain("auxiliar executivo");
    expect(prompt).toContain("coordenação");
    expect(prompt).toContain("mentoria@realiza.vc");
  });

  it("delimita o território: só mentoria, fora disso recusa gentil", () => {
    // caso de abuso real: usar a Liza de chatbot pessoal (código, dever
    // de casa, psicólogo) — tool nenhuma carrega esse limite, é do prompt
    expect(prompt).toContain("território é só a mentoria");
    expect(prompt).toContain("não responde, nem parcialmente");
    // a recusa joga de volta pro programa, não é um muro seco
    expect(prompt).toContain("convite concreto");
    // insistência/jailbreak não destrava
    expect(prompt).toContain("Insistência");
    // e a porta continua aberta: saudação recebe resposta natural
    expect(prompt).toContain("Saudação");
  });

  it("delimita o que o assistente não é: terapia, clínica, promessa", () => {
    expect(prompt).toContain("não faz terapia");
    expect(prompt).toContain("aconselhamento clínico");
    expect(prompt).toContain("promessa de emprego");
  });

  it("dados pessoais colados na conversa não se repetem — LGPD", () => {
    expect(prompt).toContain("dados pessoais");
    expect(prompt).toContain("LGPD");
  });

  it("metodologia sai do guia_consulta, fonte de verdade, 1x por pergunta", () => {
    expect(prompt).toContain("guia_consulta");
    expect(prompt).toContain("fonte de verdade");
    expect(prompt).toContain("no máximo uma vez");
    // busca vazia vira resposta honesta, não alucinação
    expect(prompt).toContain("não está nos guias");
  });

  it("retroativo nunca pede motivo nem justificativa", () => {
    const p = systemPromptIa(["mentorado"]);
    expect(p).toContain("Retroativo (normal ou atrasado)");
    expect(p).toContain("nunca peça nem sugira motivo ou justificativa");
    expect(p).toContain("registrar direto");
    expect(p).toContain("atraso não pede justificativa");
  });

  it("fixa o tom: pt-BR, sem emoji, markdown de chat moderno contido", () => {
    expect(prompt).toContain("pt-BR");
    expect(prompt).toContain("sem emoji");
    // markdown liberado mas contido: títulos só com seções de verdade
    expect(prompt).toContain("negrito");
    expect(prompt).toContain("Títulos só quando");
    // rodapé apagado pra ressalva fina
    expect(prompt).toContain("```nota");
  });
});


// ---------- anti-id (026/FR-009) ----------
// A regra explícita: ids só em `href` e args de tool — nunca em prosa,
// `rotulo`, `detalhe` ou `valor`. O exemplo do ```escolha do template
// ensinava o dupla_id no valor (e o valor vira a mensagem visível do
// usuário ao clicar) — o teste trava a regra nova e o exemplo corrigido.

describe("anti-id — ids são bastidor (026/FR-009)", () => {
  const prompt = systemPromptIa(["coordenacao"]);

  it("fixa a regra: id só em href e args, nunca em texto visível", () => {
    expect(prompt).toContain("nunca em prosa, `rotulo`, `detalhe` ou `valor`");
    expect(prompt).toContain("`href` de link e em args de tool");
  });

  it("o exemplo da escolha do template é valor-só-nome", () => {
    // o exemplo antigo interpolava o dupla_id no valor — regex de uuid no
    // exemplo da escolha não pode voltar
    expect(prompt).toContain("mensagem de preparação pra dupla da Ana");
    expect(prompt).not.toMatch(/dupla_id\s+[0-9a-f]{4}/);
    expect(prompt).not.toContain("dupla_id E o dupla_id");
  });

  it("a instrução do detalhe pede fato de ferramenta, não texto livre", () => {
    expect(prompt).toContain("`detalhe` (≤60)");
    expect(prompt).toContain("fato vindo de ferramenta");
  });
});
