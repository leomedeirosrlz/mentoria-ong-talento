#!/usr/bin/env node
// Lote F16 da retrospectiva agregada — entrypoint operacional.
//
// O que este script faz hoje, com segurança:
//   · monta o UNIVERSO de leitores elegíveis pelo gate existente
//     (perfis ativos jovem/mentor + retroLiberadaParaPessoa sobre
//     duplas/encontros lidos com service_role no alvo E2E);
//   · --check valida env/guarda sem tocar no banco.
//
// Limite declarado (não é placeholder — é a fronteira atual dos
// loaders): montar a CARGA de cada pessoa exige a sessão do próprio
// leitor (carregarRetroJovem/Mentor leem via RLS com cookies), então
// montarRascunhoDryRun por pessoa e persistirRascunhosRetrospectiva
// num processo batch dependem de um loader batch com sessão por
// pessoa. O pipeline completo (universo → dry-run → persistência
// idempotente) está implementado e testado em
// src/lib/retrospectiva-lote.ts, aceitando o loader injetado; este
// script injeta o registrar real assim que o loader batch existir.
// Até lá, --persistir recusa explicitamente (exit 3) sem escrever
// nada, e o modo padrão só lista o universo elegível (dry-run).
//
// Uso:
//   E2E_SUPABASE_URL=https://<staging>.supabase.co \
//   E2E_SUPABASE_SERVICE_ROLE_KEY=… node scripts/retrospectiva-lote.mjs [--check|--persistir]

import { createJiti } from "jiti";
import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { PROD_REF } from "./lib/supabase-target-guard.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const persistir = args.includes("--persistir");
const checkOnly = args.includes("--check");

const URL_ = process.env.E2E_SUPABASE_URL;
const KEY = process.env.E2E_SUPABASE_SERVICE_ROLE_KEY;
if (!URL_ || !KEY) {
  console.error(
    "uso: E2E_SUPABASE_URL + E2E_SUPABASE_SERVICE_ROLE_KEY node scripts/retrospectiva-lote.mjs [--check]",
  );
  process.exit(2);
}
if (URL_.includes(PROD_REF)) {
  console.error("E2E_SUPABASE_URL aponta pra produção — abortado");
  process.exit(2);
}
if (checkOnly) {
  console.log("config ok: alvo nao-prod, credenciais presentes (nenhuma query executada)");
  process.exit(0);
}
if (persistir) {
  console.error(
    "LIMITE: persistir exige a carga por pessoa, que hoje so existe via sessao do leitor (loaders RLS com cookie). Pipeline completo e testado em src/lib/retrospectiva-lote.ts; nada foi escrito.",
  );
  process.exit(3);
}

const jiti = createJiti(import.meta.url, {
  alias: { "@": path.join(ROOT, "src") },
});
const { retroLiberadaParaPessoa } = await jiti.import(
  path.join(ROOT, "src/lib/retrospectiva-gate.ts"),
);

const admin = createClient(URL_, KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: perfis, error: ePerfis } = await admin
  .from("profiles")
  .select("id, role, ativo")
  .eq("ativo", true)
  .in("role", ["mentorado", "mentor_dpp", "mentor_especialista"]);
if (ePerfis) {
  console.error("falha ao listar perfis:", ePerfis.message);
  process.exit(1);
}

const universo = [];
for (const perfil of perfis ?? []) {
  const papel = perfil.role === "mentorado" ? "jovem" : "mentor";
  const coluna = papel === "jovem" ? "mentorado_id" : "mentor_id";
  const { data: duplas, error: eDuplas } = await admin
    .from("duplas")
    .select("trilha, status, iniciada_em, encerrada_em, encontros(numero, status)")
    .eq(coluna, perfil.id);
  if (eDuplas) {
    console.error(`falha ao listar duplas de ${perfil.id}:`, eDuplas.message);
    process.exit(1);
  }
  const jornadas = (duplas ?? []).map((d) => ({
    trilha: d.trilha,
    status: d.status,
    iniciada_em: d.iniciada_em,
    encerrada_em: d.encerrada_em,
    encontros: d.encontros ?? [],
  }));
  if (retroLiberadaParaPessoa(jornadas)) {
    universo.push({ pessoaId: perfil.id, papel });
  }
}

console.log(
  JSON.stringify(
    {
      modo: "dry-run-universo",
      elegiveis: universo.length,
      universo,
      limite:
        "cargas por pessoa exigem sessao do leitor (loaders RLS atuais); montarRascunhoDryRun/persistir por pessoa rodam via src/lib/retrospectiva-lote.ts quando o loader batch existir",
    },
    null,
    2,
  ),
);
