// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { montar } from "./dom";
import { DemoBar } from "@/components/demo-bar";

vi.mock("@/lib/demo/actions", () => ({
  trocarPapelDemo: vi.fn(async () => undefined),
  reverOnboardingDemo: vi.fn(async () => undefined),
  sairDaDemo: vi.fn(async () => undefined),
}));

vi.mock("@/lib/toast", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() },
}));

const PERSONAS = {
  coordenacao: "Camila",
  supervisor: "Paula",
  mentor_dpp: "Ricardo",
  mentor_especialista: "Ana",
  mentorado: "Bia",
};

describe("DemoBar dock e header mobile em 360px", () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    while (cleanups.length) cleanups.pop()?.();
  });

  it("mantém área de toque >=44px no gatilho dock e rótulo Demo visível em 360px", () => {
    const m = montar(
      <DemoBar variant="dock" papel="coordenacao" personas={PERSONAS} />
    );
    cleanups.push(m.desmontar);

    const btn = m.alvo.querySelector<HTMLButtonElement>(
      'button[aria-label*="Modo demonstração"]'
    );
    expect(btn).not.toBeNull();
    expect(btn?.getAttribute("aria-label")).toContain("Coordenação");
    expect(btn?.className).toContain("min-h-11");
    expect(btn?.className).toContain("min-w-11");
    expect(btn?.className).toContain("shrink-0");

    const label = Array.from(btn?.querySelectorAll("span") ?? []).find(
      (s) => s.children.length === 0 && s.textContent?.trim() === "Demo"
    );
    expect(label).toBeDefined();
    expect(label?.className).toContain("max-[344px]:sr-only");
  });

  it("AppShell e JovemShell protegem o header mobile contra colisão Demo × Notificações", () => {
    for (const rel of [
      "src/components/app-shell.tsx",
      "src/components/jovem-shell.tsx",
    ]) {
      const src = readFileSync(rel, "utf8");
      expect(src).toContain("[&_img]:h-4 min-[400px]:[&_img]:h-5");
      expect(src).toContain("flex shrink-0 items-center gap-1");
      expect(src).toContain("items-center justify-between gap-2");
    }
  });
});
