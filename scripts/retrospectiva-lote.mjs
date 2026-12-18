#!/usr/bin/env node
// Lote F16 da retrospectiva agregada — disparador fino do job
// /api/jobs/retrospectiva-rascunhos. Este processo NÃO fala com o banco:
// só chama o job (bearer CRON_SECRET) em chunks encadeados pelo cursor e
// imprime contadores. Quem detém service_role e as sessões efêmeras por
// leitor é o servidor do deploy alvo.
//
// Uso (dry-run primeiro — padrão, não escreve nada):
//   RETRO_LOTE_DEPLOY_URL=http://127.0.0.1:3099 CRON_SECRET=… \
//     node scripts/retrospectiva-lote.mjs [--limite=25]
//
// Persistir (exige confirm + RETROSPECTIVA_LOTE_PERSISTIR=1 NO DEPLOY):
//   RETRO_LOTE_DEPLOY_URL=https://<staging> CRON_SECRET=… \
//     node scripts/retrospectiva-lote.mjs --persistir
//
// --check só valida env/guarda, sem chamar o job.
//
// Guarda de alvo: URL com o ref de produção é recusada nos dois modos,
// salvo RETRO_LOTE_ALLOW_PROD=1 explícito (janela do lead). Valores de
// segredo nunca são impressos.
//
// Exit: 0 ok · 1 erro de chamada/job · 2 config/guarda · 3 persistir recusado (403)

import { PROD_REF } from "./lib/supabase-target-guard.mjs";

const args = process.argv.slice(2);
const persistir = args.includes("--persistir");
const checkOnly = args.includes("--check");
const limiteArg = args.find((a) => a.startsWith("--limite="))?.split("=")[1];

const DEPLOY = (process.env.RETRO_LOTE_DEPLOY_URL ?? "").replace(/\/+$/, "");
const SECRET = process.env.CRON_SECRET ?? "";
if (!DEPLOY || !SECRET) {
  console.error(
    "uso: RETRO_LOTE_DEPLOY_URL=https://<deploy> CRON_SECRET=… node scripts/retrospectiva-lote.mjs [--check|--persistir] [--limite=N]",
  );
  process.exit(2);
}

try {
  new URL(DEPLOY);
} catch {
  console.error("RETRO_LOTE_DEPLOY_URL inválida");
  process.exit(2);
}
if (DEPLOY.includes(PROD_REF) && process.env.RETRO_LOTE_ALLOW_PROD !== "1") {
  console.error(
    "alvo aponta para o deploy de produção — recusado (use RETRO_LOTE_ALLOW_PROD=1 só na janela do lead)",
  );
  process.exit(2);
}
if (checkOnly) {
  console.log("config ok: deploy nao-prod ou override explicito, credenciais presentes (nenhuma chamada feita)");
  process.exit(0);
}

const JOB_URL = `${DEPLOY}/api/jobs/retrospectiva-rascunhos`;
const modo = persistir ? "persistir" : "dry-run";
const limite = limiteArg ?? "25";
const MAX_CHUNKS = 1000;

const total = {
  processados: 0,
  comCarga: 0,
  semCarga: 0,
  falhasMint: 0,
  falhasCarga: 0,
  rascunhosOk: 0,
  versaoCriada: 0,
  semAlteracao: 0,
  falhasEscrita: 0,
};
let cursor = null;
let elegiveis = 0;

for (let chunk = 0; chunk < MAX_CHUNKS; chunk += 1) {
  const url = new URL(JOB_URL);
  url.searchParams.set("modo", modo);
  url.searchParams.set("limite", limite);
  if (persistir) url.searchParams.set("confirm", "1");
  if (cursor) url.searchParams.set("cursor", cursor);

  let res;
  try {
    res = await fetch(url, {
      headers: { authorization: `Bearer ${SECRET}` },
    });
  } catch (e) {
    console.error(`falha de rede ao chamar o job: ${e instanceof Error ? e.message : "erro desconhecido"}`);
    process.exit(1);
  }
  const corpo = await res.json().catch(() => null);
  if (res.status === 403) {
    console.error("persistir recusado pelo servidor (confirm/env de janela) — nada foi escrito");
    process.exit(3);
  }
  if (!res.ok || !corpo?.ok || !corpo?.resultado?.ok) {
    console.error(
      `job respondeu erro (status ${res.status}): ${corpo?.error ?? corpo?.resultado?.erro ?? "sem detalhe"}`,
    );
    process.exit(1);
  }

  const r = corpo.resultado;
  elegiveis = r.contadores.elegiveis;
  for (const k of Object.keys(total)) total[k] += r.contadores[k] ?? 0;
  console.log(
    JSON.stringify({ modo, chunk: chunk + 1, contadores: r.contadores }),
  );
  cursor = r.proximoCursor;
  if (!cursor) break;
  if (chunk === MAX_CHUNKS - 1) {
    console.error("limite de chunks atingido com cursor pendente — rode de novo para continuar");
    process.exit(1);
  }
}

console.log(JSON.stringify({ modo, fim: true, elegiveis, contadores: total }));
