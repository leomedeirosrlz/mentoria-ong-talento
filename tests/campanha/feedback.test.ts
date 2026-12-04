import { describe, expect, it } from "vitest";
import { avaliarFeedbackFinal } from "@/lib/campanha";
import type { EvidenciaFeedbackFinalCampanha } from "@/lib/campanha";
import { JANELA, dth } from "./helpers";

const participante = { profileId: "profile-1", mentoradoId: "mentorado-1" };
const campoFechado = { id: "satisfacao", tipo: "escala", valor: 5 };
const contexto = { agora: dth("2026-12-10", "12:00"), janela: JANELA, campanhaAtiva: true };

function avaliar(evidencias: EvidenciaFeedbackFinalCampanha[], over: Record<string, unknown> = {}) {
  return avaliarFeedbackFinal({
    participante,
    evidencias,
    ...contexto,
    ...over,
  } as Parameters<typeof avaliarFeedbackFinal>[0]);
}

describe("detector puro de feedback final", () => {
  it("aceita resposta autenticada do próprio participante", () => {
    const r = avaliar([
      { tipo: "resposta_autenticada", autorProfileId: participante.profileId, campos: [campoFechado] },
    ]);
    expect(r).toMatchObject({ elegivel: true, fonte: "resposta_autenticada", motivo: "elegivel" });
  });

  it("aceita link manual nominado compatível por profile ou mentorado", () => {
    const porProfile = avaliar([
      { tipo: "link_manual_nominado", destProfileId: participante.profileId, campos: [campoFechado] },
    ]);
    expect(porProfile.elegivel).toBe(true);
    const porMentorado = avaliar([
      { tipo: "link_manual_nominado", destMentoradoId: participante.mentoradoId, campos: [campoFechado] },
    ]);
    expect(porMentorado.fonte).toBe("link_manual_nominado");
  });

  it("aceita fallback aprovado somente com autor compatível e respostas fechadas", () => {
    const r = avaliar([
      {
        tipo: "fallback_aprovado",
        autorProfileId: participante.profileId,
        aprovado: true,
        campos: [
          campoFechado,
          { id: "recomendaria", tipo: "booleano", valor: true },
          { id: "temas", tipo: "multipla_escolha", valor: ["rotina"] },
        ],
      },
    ]);
    expect(r).toMatchObject({ elegivel: true, fonte: "fallback_aprovado" });
  });

  it("é idempotente quando o feedback já foi enviado/creditado", () => {
    const r = avaliar(
      [{ tipo: "resposta_autenticada", autorProfileId: participante.profileId, campos: [campoFechado] }],
      { feedbackEnviado: true }
    );
    expect(r).toMatchObject({ elegivel: false, fonte: null, motivo: "duplicado" });
    expect(r.evidencias[0]).toMatchObject({ elegivel: false, motivo: "duplicado" });
  });

  it("rejeita evidência de outro participante", () => {
    const r = avaliar([
      { tipo: "resposta_autenticada", autorProfileId: "profile-2", campos: [campoFechado] },
    ]);
    expect(r).toMatchObject({ elegivel: false, motivo: "outro_participante" });
  });

  it("rejeita link multiuso/intake mesmo quando há destino parecido", () => {
    const r = avaliar([
      {
        tipo: "link_manual_nominado",
        destProfileId: participante.profileId,
        multiuso: true,
        campos: [campoFechado],
      },
    ]);
    expect(r.evidencias[0]?.motivo).toBe("link_nao_nominado");
  });

  it("rejeita fallback não aprovado", () => {
    const r = avaliar([
      {
        tipo: "fallback_aprovado",
        autorProfileId: participante.profileId,
        aprovado: false,
        campos: [campoFechado],
      },
    ]);
    expect(r).toMatchObject({ elegivel: false, motivo: "fallback_nao_aprovado" });
  });

  it("rejeita texto livre e chaves de PII em qualquer fonte", () => {
    const texto = avaliar([
      {
        tipo: "resposta_autenticada",
        autorProfileId: participante.profileId,
        campos: [{ id: "sugestao", tipo: "texto_livre", valor: "texto" }],
      },
    ]);
    expect(texto.motivo).toBe("texto_livre_ou_pii");
    const pii = avaliar([
      {
        tipo: "fallback_aprovado",
        autorProfileId: participante.profileId,
        aprovado: true,
        campos: [{ id: "contato_telefone", tipo: "escala", valor: 5 }],
      },
    ]);
    expect(pii.motivo).toBe("texto_livre_ou_pii");
  });

  it("rejeita campanha inativa e envio fora da janela quando esses fatos são passados", () => {
    const evidencia: EvidenciaFeedbackFinalCampanha = {
      tipo: "resposta_autenticada",
      autorProfileId: participante.profileId,
      campos: [campoFechado],
    };
    expect(avaliar([evidencia], { campanhaAtiva: false }).motivo).toBe("campanha_inativa");
    expect(avaliar([evidencia], { agora: dth("2027-01-01", "12:00") }).motivo).toBe("fora_da_janela");
  });

  it("sem evidência não detecta feedback", () => {
    expect(avaliar([])).toMatchObject({ elegivel: false, fonte: null, motivo: "sem_evidencia" });
  });
});
