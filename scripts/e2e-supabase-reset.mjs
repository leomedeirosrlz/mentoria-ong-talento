#!/usr/bin/env node
// Reset do stack e2e efêmero. O modo --check valida a configuração sem chamar
// a CLI Supabase; sem --check executa `supabase db reset --local` só depois da
// guarda fail-closed.

import { spawnSync } from "node:child_process";
import { assertSafeResetConfig } from "./lib/supabase-target-guard.mjs";

try {
  const target = assertSafeResetConfig();
  console.log(`alvo validado: ${target.kind} project_id=${target.projectId} api=${target.apiPort ?? "override"} db=${target.dbPort ?? "override"}`);
} catch (error) {
  console.error(error.message);
  console.error("Se a recriação do stack persistente for realmente intencional, rode com ALLOW_REALIZA_VC_RESET=1 e revise docs/convencoes/ci-e2e.md antes.");
  process.exit(2);
}

if (process.argv.includes("--check")) process.exit(0);

const extra = process.argv.slice(2).filter((arg) => arg !== "--check");
const result = spawnSync("pnpm", ["exec", "supabase", "db", "reset", "--local", "--yes", ...extra], {
  stdio: "inherit",
  env: process.env,
});
process.exit(result.status ?? 1);
