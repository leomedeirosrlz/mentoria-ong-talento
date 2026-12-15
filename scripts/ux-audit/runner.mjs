#!/usr/bin/env node
// Runner determinístico do piloto de UX: navega numa URL dada e mede a
// matriz viewport × pointer × tema — overflow horizontal, violações axe
// critical/serious, alvos de toque < 44px (só coarse), inputs com fonte
// < 16px, CTAs preenchidos acima da dobra e erros de console — salvando
// screenshot por célula e um JSON no schema de src/lib/ux-audit/diff.ts.
//
// Uso: node scripts/ux-audit/runner.mjs --url http://127.0.0.1:3217/jovem
//   --viewports 390,1440 --temas light,dark --estado inicial
//   --cookie demo_role=mentorado --out ux-audit-out/rodada-1
// Home demo da /jovem sem onboarding: --demo-onboarded-mentorado
// (atalho pra demo_role=mentorado + demo_onboarded_mentorado=1).
// --help lista todas as opções.
// Fixture/estado da rota demo entram por URL e cookie (nunca hardcoded
// aqui): quem chama sabe o estado que quer medir. Ver README.md desta
// pasta. Roda só contra URL local/demo: hosts de produção são recusados.

import { execSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { chromium } from "@playwright/test";

const HOSTS_PRODUCAO = new Set(["mentoria.realiza.vc", "realiza.vc", "www.realiza.vc"]);

const USO = `Uso: node scripts/ux-audit/runner.mjs --url <url> [opções]
  --viewports 390,1440        larguras em px (padrão: 390,1440)
  --temas light,dark          colorScheme por célula (padrão: light,dark)
  --estado <rótulo>           nome da fixture, vai pro JSON/screenshot
  --cookie nome=valor         cookie da origem alvo (repetível, genérico)
  --demo-onboarded-mentorado  atalho: demo_role=mentorado +
                              demo_onboarded_mentorado=1 (home demo sem
                              a etapa de onboarding da /jovem)
  --out <pasta>               screenshots + resultado.json
  --commit <sha>              sha carimbado no JSON (padrão: git HEAD)
  --help                      esta ajuda`;

function lerArgs(argv) {
  const args = { viewports: "390,1440", temas: "light,dark", estado: "inicial", cookies: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      console.log(USO);
      process.exit(0);
    } else if (arg === "--demo-onboarded-mentorado") {
      args.cookies.push("demo_role=mentorado", "demo_onboarded_mentorado=1");
    } else if (arg === "--cookie") args.cookies.push(argv[++i]);
    else if (arg.startsWith("--")) args[arg.slice(2).replace(/-/g, "")] = argv[++i];
  }
  args.viewports = String(args.viewports).split(",").map(Number).filter((n) => n > 0);
  args.temas = String(args.temas).split(",").map((t) => t.trim()).filter(Boolean);
  args.url = args.url || args.u;
  args.out = args.out || path.join("ux-audit-out", new Date().toISOString().slice(0, 10));
  args.commit = args.commit || (() => {
    try { return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim(); }
    catch { return "desconhecido"; }
  })();
  return args;
}

// Pointer vem da largura (<=768 coarse com toque, resto fine com mouse):
// é o corte que o design system do repo usa pras metas de 44px.
const pointerDe = (viewport) => (viewport <= 768 ? "coarse" : "fine");
const alturaDe = (viewport) => (viewport <= 480 ? 844 : viewport <= 900 ? 1024 : 900);
const slug = (s) => String(s).replace(/[^a-zA-Z0-9-_]+/g, "-");

// Medição no DOM da página: separada do Axe (que entra por injeção).
const MEDIR = () => {
  const visivel = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && cs.display !== "none" && cs.visibility !== "hidden";
  };
  const doc = document.documentElement;
  const ovX = Math.max(0, doc.scrollWidth - doc.clientWidth, document.body?.scrollWidth - doc.clientWidth || 0);

  let smallTouchTargets = 0;
  let inputsFontePequena = 0;
  let filledCtasAboveFold = 0;
  const interativos = document.querySelectorAll("a, button, input, select, textarea, [role='button']");
  for (const el of interativos) {
    if (!visivel(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 44 || r.width < 44) smallTouchTargets++;
    if (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) {
      if (parseFloat(getComputedStyle(el).fontSize) < 16) inputsFontePequena++;
    }
    if ((el.tagName === "A" || el.tagName === "BUTTON") && r.top < innerHeight && r.bottom > 0) {
      const bg = getComputedStyle(el).backgroundColor;
      const semTexto = !(el.textContent || "").trim();
      if (!semTexto && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") filledCtasAboveFold++;
    }
  }
  return { ovX, smallTouchTargets, inputsFontePequena, filledCtasAboveFold };
};

async function main() {
  const args = lerArgs(process.argv.slice(2));
  if (!args.url) {
    console.error("Falta --url. Ex.: node scripts/ux-audit/runner.mjs --url http://127.0.0.1:3099/jovem");
    process.exit(2);
  }
  const host = new URL(args.url).hostname;
  if (HOSTS_PRODUCAO.has(host) && !process.argv.includes("--allow-prod")) {
    console.error(`Recusado: ${host} é produção. O runner só roda contra URL local/demo.`);
    process.exit(2);
  }
  const cookies = args.cookies.map((par) => {
    const [name, ...resto] = String(par).split("=");
    return { name, value: resto.join("="), url: args.url };
  });

  await mkdir(args.out, { recursive: true });
  const browser = await chromium.launch();
  const matriz = [];
  const findings = [];

  try {
    for (const viewport of args.viewports) {
      for (const theme of args.temas) {
        const pointer = pointerDe(viewport);
        const coarse = pointer === "coarse";
        const context = await browser.newContext({
          viewport: { width: viewport, height: alturaDe(viewport) },
          colorScheme: theme === "dark" ? "dark" : "light",
          hasTouch: coarse,
          isMobile: coarse,
        });
        if (cookies.length) await context.addCookies(cookies);
        const page = await context.newPage();
        const consoleErrors = [];
        page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
        page.on("pageerror", (err) => consoleErrors.push(String(err)));

        const screenshotName = `${viewport}-${pointer}-${theme}-${slug(args.estado)}.png`;
        const screenshot = path.join(args.out, screenshotName);
        let celula;
        try {
          await page.goto(args.url, { waitUntil: "networkidle", timeout: 30_000 }).catch(async () => {
            await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 30_000 });
          });
          await page.waitForTimeout(500);
          const medicao = await page.evaluate(MEDIR);
          const axe = await new AxeBuilder({ page }).analyze();
          const axeCriticalSerious = axe.violations.filter(
            (v) => v.impact === "critical" || v.impact === "serious"
          ).reduce((soma, v) => soma + v.nodes.length, 0);
          await page.screenshot({ path: screenshot, fullPage: false });
          celula = {
            viewport, pointer, theme, estado: args.estado,
            ovX: medicao.ovX,
            axeCriticalSerious,
            smallTouchTargets: coarse ? medicao.smallTouchTargets : 0,
            filledCtasAboveFold: medicao.filledCtasAboveFold,
            consoleErrors: consoleErrors.length,
            screenshot: screenshotName,
          };
          if (medicao.inputsFontePequena > 0) {
            findings.push({ tipo: "inputs-fonte-menor-16px", viewport, pointer, theme, contagem: medicao.inputsFontePequena });
          }
          if (consoleErrors.length > 0) {
            findings.push({ tipo: "erros-console", viewport, pointer, theme, contagem: consoleErrors.length, detalhe: consoleErrors.slice(0, 5) });
          }
        } catch (err) {
          findings.push({ tipo: "erro-celula", viewport, pointer, theme, detalhe: String(err?.message ?? err) });
          celula = {
            viewport, pointer, theme, estado: args.estado,
            ovX: 0, axeCriticalSerious: 0, smallTouchTargets: 0,
            filledCtasAboveFold: 0, consoleErrors: consoleErrors.length,
            screenshot: "",
          };
        }
        matriz.push(celula);
        console.log(JSON.stringify(celula));
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }

  const resultado = { commit: args.commit, rota: args.url, matriz, findings };
  const saida = path.join(args.out, "resultado.json");
  await writeFile(saida, JSON.stringify(resultado, null, 2));
  console.log(`\n${matriz.length} célula(s) · ${findings.length} achado(s) extras · JSON em ${saida}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
