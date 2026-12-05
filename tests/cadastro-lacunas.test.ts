import { describe, expect, it } from "vitest";
import {
  calcularResumoCadastroAdulto,
  calcularResumoCadastroJovem,
} from "@/lib/cadastro-lacunas";
import type { Endereco, Profile } from "@/lib/types";

const ENDERECO_OK: Endereco = {
  logradouro: "Rua Vergueiro",
  numero: "1200",
  complemento: null,
  bairro: "Liberdade",
  cidade: "São Paulo",
  uf: "SP",
  cep: "01504001",
};

const gradeCheia = { celulas: [{ dia: "seg" as const, periodo: "noite" as const }] };

function profile(patch: Partial<Profile>): Profile {
  return {
    id: "p1",
    user_id: "u1",
    nome: "Pessoa Teste",
    email: "pessoa@teste.local",
    whatsapp: null,
    role: "mentor_dpp",
    ativo: true,
    bio: null,
    linkedin: null,
    areas: null,
    voluntariado: null,
    onboarded_em: null,
    ...patch,
  };
}

function adultoCompleto(patch: Partial<Profile> = {}): Profile {
  return profile({
    whatsapp: "11999999999",
    avatar_path: "avatar.png",
    bio: "Uma bio preenchida",
    data_nascimento: "1990-01-01",
    genero: "feminino",
    origem: "Indicação",
    motivacao: "Quero mentorar",
    pref_genero_par: "indiferente",
    consent_lgpd_em: "2026-01-01T00:00:00Z",
    cadastro_confirmado_em: "2026-01-02T00:00:00Z",
    ...patch,
  });
}

describe("calcularResumoCadastroAdulto", () => {
  it("lista lacunas acionáveis do mentor sem vazar valores pessoais", () => {
    const me = adultoCompleto({
      whatsapp: null,
      bio: "texto livre sensível de apresentação",
      motivacao: "motivação sigilosa",
      cadastro_confirmado_em: null,
    });
    const out = calcularResumoCadastroAdulto({
      me,
      enderecoCivil: null,
      mentorProfile: { disponibilidade: null },
    });
    expect(out.modo).toBe("adulto");
    expect(out.lacunas.map((l) => l.id)).toEqual(["endereco", "whatsapp", "disponibilidade"]);
    expect(out.lacunas.every((l) => l.prioritaria)).toBe(true);
    expect(out.gruposParaConferir).toEqual(["foto", "bio", "dados_pessoais"]);
    const serializado = JSON.stringify(out);
    expect(serializado).not.toContain("texto livre sensível");
    expect(serializado).not.toContain("motivação sigilosa");
    expect(serializado).not.toContain("Rua Vergueiro");
  });

  it("mentor completo e já confirmado não tem lacuna nem conferência pendente", () => {
    const out = calcularResumoCadastroAdulto({
      me: adultoCompleto(),
      enderecoCivil: ENDERECO_OK,
      mentorProfile: { disponibilidade: gradeCheia },
    });
    expect(out).toEqual({
      modo: "adulto",
      lacunas: [],
      precisaConfirmar: false,
      gruposParaConferir: ["endereco", "whatsapp", "disponibilidade", "foto", "bio", "dados_pessoais"],
    });
  });

  it("equipe sem mentor_profile não recebe disponibilidade nem preferência de par", () => {
    const me = adultoCompleto({ role: "coordenacao", papeis: ["coordenacao"], pref_genero_par: null });
    const out = calcularResumoCadastroAdulto({ me, enderecoCivil: ENDERECO_OK });
    expect(out.lacunas).toEqual([]);
    expect(out.gruposParaConferir).not.toContain("disponibilidade");
  });

  it("híbrido coordenacao + mentor especialista recebe regra de mentor", () => {
    const me = adultoCompleto({
      role: "coordenacao",
      papeis: ["coordenacao", "mentor_especialista"],
      pref_genero_par: null,
    });
    const out = calcularResumoCadastroAdulto({
      me,
      enderecoCivil: ENDERECO_OK,
      mentorProfile: { disponibilidade: null },
    });
    expect(out.lacunas.map((l) => l.id)).toEqual(["disponibilidade", "dados_pessoais"]);
  });

  it("endereço exterior completo também fecha a lacuna de endereço", () => {
    const out = calcularResumoCadastroAdulto({
      me: adultoCompleto(),
      enderecoCivil: {
        logradouro: "250 Bloor St W",
        numero: null,
        complemento: "M8X 0B2",
        bairro: null,
        cidade: "Toronto, Canadá",
        uf: null,
        cep: null,
        sem_cep_br: true,
      },
      mentorProfile: { disponibilidade: gradeCheia },
    });
    expect(out.lacunas.map((l) => l.id)).not.toContain("endereco");
  });
});

describe("calcularResumoCadastroJovem", () => {
  const meJovem = adultoCompleto({ role: "mentorado", papeis: ["mentorado"], pref_genero_par: null });
  const perfilCompleto = {
    avatar_path: "jovem.png",
    disponibilidade: gradeCheia,
    objetivos: "Entrar na faculdade",
    motivacao: "Quero aprender",
    escolaridade: "medio",
  };

  it("lista lacunas do jovem com rótulo próprio da ficha", () => {
    const out = calcularResumoCadastroJovem({
      me: { ...meJovem, whatsapp: null, bio: null },
      perfil: { avatar_path: null, disponibilidade: null, objetivos: null, motivacao: null, escolaridade: null },
      enderecoCivil: null,
    });
    expect(out.modo).toBe("jovem");
    expect(out.lacunas.map((l) => [l.id, l.rotulo])).toEqual([
      ["endereco", "Endereço"],
      ["whatsapp", "WhatsApp"],
      ["disponibilidade", "Disponibilidade"],
      ["foto", "Foto"],
      ["bio", "Sobre você"],
      ["dados_pessoais", "Ficha do programa"],
    ]);
  });

  it("jovem completo sem carimbo entra só em modo conferência", () => {
    const out = calcularResumoCadastroJovem({
      me: { ...meJovem, cadastro_confirmado_em: null },
      perfil: perfilCompleto,
      enderecoCivil: ENDERECO_OK,
    });
    expect(out.lacunas).toEqual([]);
    expect(out.precisaConfirmar).toBe(true);
    expect(out.gruposParaConferir).toContain("endereco");
  });

  it("sem ficha carregada não inventa lacunas que dependem dela", () => {
    const out = calcularResumoCadastroJovem({
      me: { ...meJovem, whatsapp: "11999999999", bio: "bio" },
      perfil: null,
      enderecoCivil: null,
    });
    expect(out.lacunas).toEqual([]);
    expect(out.gruposParaConferir).toEqual(["whatsapp", "bio"]);
  });
});
