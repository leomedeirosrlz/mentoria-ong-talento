import { describe, expect, it } from "vitest";
import {
  capitalizar,
  cpfValido,
  erroAmigavel,
  maskCep,
  maskCpf,
  maskWhatsApp,
  nomeProprio,
  normaliza,
  pathInterno,
} from "@/lib/utils";

describe("normaliza", () => {
  it("minúsculas e sem acentos — 'João' casa com 'joao'", () => {
    expect(normaliza("João Vilaça")).toBe("joao vilaca");
    expect(normaliza("ÇÃO ÉRIKA")).toBe("cao erika");
  });

  it("null/undefined viram string vazia", () => {
    expect(normaliza(null)).toBe("");
    expect(normaliza(undefined)).toBe("");
  });
});

describe("pathInterno — guarda contra open redirect", () => {
  it("aceita só '/' e '/caminho' com segundo char válido", () => {
    expect(pathInterno("/")).toBe("/");
    expect(pathInterno("/duplas/123")).toBe("/duplas/123");
    expect(pathInterno("/agenda?next=/duplas")).toBe("/agenda?next=/duplas");
    expect(pathInterno("/loginx")).toBe("/loginx");
    expect(pathInterno("/auth/definir-senha?next=/")).toBe("/auth/definir-senha?next=/");
  });

  it("/login e /auth/confirm nunca são destino (loop /login→/login)", () => {
    expect(pathInterno("/login")).toBeNull();
    expect(pathInterno("/login?next=/agenda")).toBeNull();
    expect(pathInterno("/login#x")).toBeNull();
    expect(pathInterno("/auth/confirm")).toBeNull();
    expect(pathInterno("/auth/confirm?code=x&origem=oauth")).toBeNull();
  });

  it("'//host' e '/\\host' são externos — null", () => {
    expect(pathInterno("//evil.com")).toBeNull();
    expect(pathInterno("/\\evil.com")).toBeNull();
    expect(pathInterno("https://x.com")).toBeNull();
    expect(pathInterno("")).toBeNull();
    expect(pathInterno(null)).toBeNull();
  });

  it("tab/CR/LF somem no parser e viram '//host' — null", () => {
    expect(pathInterno("/\t/evil.com")).toBeNull();
    expect(pathInterno("/\n/evil.com")).toBeNull();
    expect(pathInterno("/\r\\evil.com")).toBeNull();
    expect(pathInterno("/duplas\t/1")).toBeNull();
  });
});

describe("erroAmigavel — tradução de erros do Postgres pra UI", () => {
  it("P0001 conhecido do domínio vira copy própria (não o texto cru do trigger)", () => {
    expect(
      erroAmigavel({ code: "P0001", message: "apenas a coordenacao resolve pedidos de apoio" })
    ).toBe("Somente a coordenação pode atender um pedido de apoio.");
    expect(
      erroAmigavel({ code: "P0001", message: "capacidade do mentor excedida" })
    ).toBe("Esse mentor já atingiu o número máximo de duplas.");
    expect(erroAmigavel({ code: "P0001", message: "autoria forjada" })).toBe(
      "Não foi possível concluir. Recarregue a página e tente de novo."
    );
    expect(
      erroAmigavel({ code: "P0001", message: "created_by não pode ser forjado" })
    ).toBe("Não foi possível concluir. Recarregue a página e tente de novo.");
  });

  it("23505 (unique) especializa por coluna: e-mail e whatsapp", () => {
    expect(
      erroAmigavel({
        code: "23505",
        message: 'duplicate key value violates unique constraint "profiles_email_key"',
      })
    ).toBe("Esse e-mail já está cadastrado.");
    expect(
      erroAmigavel({
        code: "23505",
        message: 'duplicate key value violates unique constraint "profiles_whatsapp_key"',
      })
    ).toBe("Esse WhatsApp já está cadastrado em outra pessoa.");
    // sem a coluna na mensagem, cai no genérico — inclusive quando só o texto veio
    expect(
      erroAmigavel({ message: "duplicate key value violates unique constraint" })
    ).toBe("Já existe um cadastro com esses dados.");
    expect(erroAmigavel({ code: "23505", message: "uq_duvidoso" })).toBe(
      "Já existe um cadastro com esses dados."
    );
  });

  it("23505 de profile_papeis_uniq → papel com escopo de turma repetido", () => {
    // o update do trigger de rename de turma (0127/0179) e o grant manual
    // de escopo batem no mesmo unique — a copy fala de papel, não de cadastro
    expect(
      erroAmigavel({
        code: "23505",
        message:
          'duplicate key value violates unique constraint "profile_papeis_uniq"',
      })
    ).toBe("Já existe um papel com esse escopo de turma.");
  });

  it("42501 / row-level security → permissão", () => {
    expect(erroAmigavel({ code: "42501", message: "x" })).toBe(
      "Você não tem permissão para essa ação."
    );
    expect(
      erroAmigavel({ message: "new row violates row-level security policy" })
    ).toBe("Você não tem permissão para essa ação.");
  });

  it("23514 / check constraint / invalid input → revise os campos", () => {
    const msg = "Revise os campos: um dos valores não é válido.";
    expect(erroAmigavel({ code: "23514", message: "x" })).toBe(msg);
    expect(erroAmigavel({ message: "violates check constraint" })).toBe(msg);
    expect(erroAmigavel({ message: 'invalid input value for enum' })).toBe(msg);
  });

  it("23503 / foreign key → vinculado a outros dados", () => {
    const msg =
      "Esse cadastro está vinculado a outros dados. Remova os vínculos antes de excluir.";
    expect(erroAmigavel({ code: "23503", message: "x" })).toBe(msg);
    expect(erroAmigavel({ message: "violates foreign key constraint" })).toBe(msg);
  });

  it("erro desconhecido cai no fallback genérico", () => {
    expect(erroAmigavel({ code: "XX000", message: "connection lost" })).toBe(
      "Não foi possível concluir. Tente de novo."
    );
    expect(erroAmigavel({ message: "P0001 sem código", code: undefined })).toBe(
      "Não foi possível concluir. Tente de novo."
    );
  });
});

describe("cpfValido", () => {
  it("aceita CPF válido com ou sem máscara", () => {
    expect(cpfValido("111.444.777-35")).toBe(true);
    expect(cpfValido("11144477735")).toBe(true);
    expect(cpfValido("529.982.247-25")).toBe(true); // caso clássico de DV
  });

  it("rejeita dígitos repetidos, tamanho errado e DV incorreto", () => {
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("123.456.789-00")).toBe(false);
    expect(cpfValido("123456789")).toBe(false);
    expect(cpfValido("")).toBe(false);
  });
});

describe("nomeProprio — storage canônico de nomes", () => {
  it("title-case com partículas pt minúsculas", () => {
    expect(nomeProprio("MARIA DE SOUZA")).toBe("Maria de Souza");
    expect(nomeProprio("ana paula dos santos")).toBe("Ana Paula dos Santos");
    expect(nomeProprio("JOÃO DA SILVA E SOUZA")).toBe("João da Silva e Souza");
  });

  it("trim + colapso de espaços internos", () => {
    expect(nomeProprio("  ricardo   tavares  ")).toBe("Ricardo Tavares");
  });

  it("numerais romanos preservados (nomes e logradouros)", () => {
    expect(nomeProprio("rua xv de novembro")).toBe("Rua XV de Novembro");
    expect(nomeProprio("dom pedro ii")).toBe("Dom Pedro II");
  });

  it("apelidos curtos que parecem romano não viram maiúsculo", () => {
    expect(nomeProprio("vi ramos")).toBe("Vi Ramos");
    expect(nomeProprio("li chen")).toBe("Li Chen");
    expect(nomeProprio("di oliveira")).toBe("Di Oliveira");
  });

  it("hífen e apóstrofo capitalizam os dois lados", () => {
    expect(nomeProprio("ana-lucia santos")).toBe("Ana-Lucia Santos");
    expect(nomeProprio("maria d'angelo")).toBe("Maria D'Angelo");
    expect(nomeProprio("ANA-LÚCIA SANTOS")).toBe("Ana-Lúcia Santos");
  });

  it("idempotente — nome já certo volta igual", () => {
    expect(nomeProprio("Maria de Souza")).toBe("Maria de Souza");
  });

  it("vazio/null → vazio", () => {
    expect(nomeProprio("")).toBe("");
    expect(nomeProprio(null)).toBe("");
    expect(nomeProprio(undefined)).toBe("");
  });
});

describe("capitalizar — primeira letra só", () => {
  it("parentesco e campos de uma palavra", () => {
    expect(capitalizar("mae")).toBe("Mae");
    expect(capitalizar("  avó  ")).toBe("Avó");
    expect(capitalizar("tio de criação")).toBe("Tio de criação");
    expect(capitalizar("")).toBe("");
  });
});

describe("maskCpf / maskCep — máscara progressiva de input", () => {
  it("formata enquanto digita e trava no tamanho", () => {
    expect(maskCpf("1")).toBe("1");
    expect(maskCpf("1234")).toBe("123.4");
    expect(maskCpf("1234567")).toBe("123.456.7");
    expect(maskCpf("12345678909")).toBe("123.456.789-09");
    expect(maskCpf("12345678909999")).toBe("123.456.789-09");
    expect(maskCpf("123.456.789-09")).toBe("123.456.789-09");
  });
  it("cep idem", () => {
    expect(maskCep("01412")).toBe("01412");
    expect(maskCep("014121")).toBe("01412-1");
    expect(maskCep("01412100")).toBe("01412-100");
    expect(maskCep("01412-100")).toBe("01412-100");
  });
});

describe("maskWhatsApp — '(11) 98765-4003' enquanto digita", () => {
  it("progressiva, com e sem o 55", () => {
    expect(maskWhatsApp("11987654003")).toBe("(11) 98765-4003");
    expect(maskWhatsApp("5511987654003")).toBe("(11) 98765-4003");
    expect(maskWhatsApp("1198765400")).toBe("(11) 9876-5400");
    expect(maskWhatsApp("119")).toBe("(11) 9");
    expect(maskWhatsApp("")).toBe("");
  });
});
