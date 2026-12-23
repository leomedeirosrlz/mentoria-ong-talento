// @vitest-environment jsdom

// Regressão dos 3 bugs visuais da lista de duplas (dez/2026):
// 1) DuplaAvatares: sem sobreposição agressiva cobrindo metade do rosto.
// 2) Avatar/DuplaAvatares: anel de papel abraçando a circunferência (sem
//    ring-offset-2) para mentor (verde) e mentorado (amarelo), sem ring-card
//    sobrescrevendo o anel via tailwind-merge.
// 3) DuplaWaAcao: reusa BotaoShader (variante="borda", borda="continua") do
//    Salvar PNG da retrospectiva, mantendo 44px no toque e largura fluida
//    no desktop sem cortar o rótulo.

import { describe, expect, it, vi } from "vitest";
import { Avatar } from "@/components/avatar";
import { DuplaAvatares } from "@/components/dupla-avatares";
import { DuplaWaAcao } from "@/components/dupla-wa-acao";
import { montar } from "./dom";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/duplas",
}));

describe("Avatar e DuplaAvatares", () => {
  it("aplica anel de papel direto na circunferência e aspect-square", () => {
    const { alvo, desmontar } = montar(
      <>
        <Avatar nome="Ana Silva" papel="mentor" size={32} />
        <Avatar nome="Bruno Costa" papel="mentorado" size={32} />
        <Avatar nome="Carla Dias" papel="equipe" size={32} />
      </>
    );

    const avs = [...alvo.querySelectorAll("span[aria-hidden='true']")];
    expect(avs).toHaveLength(3);

    for (const el of avs) {
      expect(el.className).toContain("aspect-square");
      expect(el.className).toContain("ring-2");
      expect(el.className).not.toContain("ring-offset-");
    }

    expect(avs[0].className).toContain("ring-[var(--role-mentor)]");
    expect(avs[1].className).toContain("ring-[var(--role-mentorado)]");
    expect(avs[2].className).toContain("ring-[var(--role-equipe)]");
    desmontar();
  });

  it("renderiza os dois papéis lado a lado sem ring-card sobrescrevendo o anel", () => {
    const { alvo, desmontar } = montar(
      <DuplaAvatares
        mentor={{ id: "m1", nome: "Mentor Um", avatar_path: null }}
        mentorado={{ id: "j1", nome: "Jovem Dois", avatar_path: null }}
        size={32}
      />
    );

    const container = alvo.firstElementChild as HTMLElement;
    expect(container.className).toContain("gap-1.5");
    expect(container.className).toContain("p-0.5");

    const wrappers = [...container.children] as HTMLElement[];
    expect(wrappers).toHaveLength(2);
    expect(wrappers[1].style.marginInlineStart).toBe("");

    const avs = [...container.querySelectorAll("span[aria-hidden='true']")];
    expect(avs).toHaveLength(2);
    expect(avs[0].className).toContain("ring-[var(--role-mentor)]");
    expect(avs[0].className).not.toContain("ring-card");
    expect(avs[1].className).toContain("ring-[var(--role-mentorado)]");
    expect(avs[1].className).not.toContain("ring-card");
    desmontar();
  });
});

describe("DuplaWaAcao", () => {
  it("reusa BotaoShader (prisma borda continua) sem travar largura no desktop", () => {
    const { alvo, desmontar } = montar(
      <DuplaWaAcao
        duplaId="d1"
        destNome="Mentor Um"
        telefone="5511999999999"
        mensagem="Oi, tudo bem?"
        nudge={{
          destino: "mentor",
          titulo: "Lembrete",
          href: "/duplas/d1",
          bloqueadoAte: null,
        }}
      />
    );

    const btn = alvo.querySelector("button")!;
    expect(btn).not.toBeNull();
    expect(btn.textContent).toContain("Lembrar");
    expect(btn.getAttribute("data-borda")).toBe("continua");
    expect(btn.getAttribute("data-prisma")).toBeTruthy();
    expect(btn.getAttribute("title")).toBe("Lembrar Mentor");
    expect(btn.className).toContain("overflow-visible");
    expect(btn.className).toContain("rounded-[12px]");
    expect(btn.className).toContain("h-11");
    expect(btn.className).toContain("w-11");
    expect(btn.className).toContain("md:w-auto");
    expect(btn.className).toContain("md:pointer-fine:h-8");
    expect(btn.className).not.toContain("md:pointer-fine:size-8");
    desmontar();
  });
});
