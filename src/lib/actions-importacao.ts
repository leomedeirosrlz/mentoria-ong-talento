"use server";

import { after } from "next/server";
import { parseDisponibilidade } from "./ciclo";
import { demoAtivo } from "./demo/mode";
import { DEMO_MSG } from "./demo/shared";
import { emitirDocumentosMentorado, templatesMentoradoAtivos } from "./documentos/emissao";
import { sincronizarMatchingPerfilMentorado, sincronizarMatchingPerfilPessoa } from "./ia/matching";
import { emailValido, fichaLinha, mapRole, MAX_IMPORT, normEmail, normNome, normWhatsapp, papelNulo, type LinhaImportada } from "./importar";
import { me } from "./sessao-action";
import { createClientDescartavel } from "./supabase/server";
import { erroAmigavel, nomeProprio } from "./utils";

// O diálogo atualiza a lista em outra requisição. Aqui até uma renovação
// de cookie acionaria render: leia a sessão sem escrever na resposta.
export async function importPessoas(rows: LinhaImportada[]) {
  if (await demoAtivo()) return { error: DEMO_MSG };
  const { supabase, me: eu } = await me(createClientDescartavel);
  if (!eu) return { error: "Sessão expirada. Entre de novo." };
  if (eu.role !== "coordenacao") return { error: "Só a coordenação importa cadastros." };
  if (rows.length > MAX_IMPORT) {
    return { error: `O arquivo tem ${rows.length} linhas. Importe em lotes de até ${MAX_IMPORT}.` };
  }
  // email saiu do grant de coluna de profiles (0026) — a view profiles_contato
  // devolve todas as linhas pra coordenação, que é quem chega até aqui
  const { data: existentes } = await supabase.from("profiles_contato").select("email");
  const noBanco = new Set((existentes ?? []).map((p) => p.email.toLowerCase()));
  // email de ficha de jovem também bloqueia a linha — um profile staff com o
  // email do jovem ocupa a identidade e o vínculo mentorados.profile_id do
  // login real não fecha mais (0177)
  const { data: fichasJovens } = await supabase.from("mentorados").select("email");
  const emailsJovem = new Set(
    (fichasJovens ?? []).map((m) => normEmail(m.email ?? "")).filter(Boolean)
  );
  const vistos = new Set<string>();
  const validas: Record<string, unknown>[] = [];
  // email → ficha de mentor (experiência/formação) — a correlação com o id
  // inserido vem depois por profiles_contato (a ordem do RETURNING não é
  // contratual pra confiar o zip por índice)
  const fichaMentorPorEmail = new Map<string, Record<string, unknown>>();
  const puladas: string[] = [];

  for (const r of rows) {
    const nome = nomeProprio(r.nome);
    const email = normEmail(r.email);
    const whatsapp = normWhatsapp(r.whatsapp);
    // papel em branco cai no default mentor_dpp; "nenhum"/"voluntário" é
    // cadastro sem papel (BP — vira registro, não usuário); preenchido mas
    // irreconhecível pula a linha
    const papelPreenchido = String(r.papel ?? "").trim() !== "";
    const semPapel = papelPreenchido && papelNulo(r.papel);
    const role = semPapel
      ? null
      : papelPreenchido
        ? mapRole(r.papel)
        : ("mentor_dpp" as const);
    if (!nome || !emailValido(email)) { puladas.push(`${r.nome || r.email || "?"}: nome vazio ou e-mail inválido`); continue; }
    // whatsapp preenchido mas ilegível pula a linha — antes caía como null silenciosamente
    if (r.whatsapp.trim() && !whatsapp) { puladas.push(`${nome}: whatsapp inválido (use DDD + número)`); continue; }
    if (!semPapel && role === null) { puladas.push(`${nome}: papel não reconhecido`); continue; }
    const ficha = fichaLinha(r, "pessoa");
    if ("error" in ficha) { puladas.push(`${nome}: ${ficha.error}`); continue; }
    // experiência/formação/disponibilidade só fazem sentido em linha de
    // mentor — valida antes de entrar na fila, senão a linha "pulada"
    // seria inserida mesmo assim
    const exp = normNome(String(r.experiencia_previa ?? ""));
    const form = normNome(String(r.formacao_externa ?? ""));
    if (exp.length > 2000 || form.length > 2000) { puladas.push(`${nome}: experiência/formação passa de 2.000 caracteres`); continue; }
    const eMentor = role === "mentor_dpp" || role === "mentor_especialista";
    const disp = eMentor ? parseDisponibilidade(String(r.disponibilidade ?? "")) : null;
    if (disp && "error" in disp) { puladas.push(`${nome}: ${disp.error}`); continue; }
    if (noBanco.has(email) || vistos.has(email)) { puladas.push(`${email}: já existe`); continue; }
    if (emailsJovem.has(email)) {
      puladas.push(`${nome}: e-mail já é de uma ficha de jovem`); continue;
    }
    vistos.add(email);
    validas.push({ nome, email, whatsapp, role, ...ficha });
    if (exp || form || disp) {
      fichaMentorPorEmail.set(email, {
        experiencia_previa: exp || null,
        formacao_externa: form || null,
        ...(disp ? { disponibilidade: disp } : {}),
      });
    }
  }
  if (!validas.length) return { ok: true, criados: 0, puladas };

  const { data: inseridas, error } = await supabase
    .from("profiles").insert(validas).select("id, role");
  if (error) return { error: erroAmigavel(error) };

  // email → id dos mentores que trouxeram ficha de mentor (a view cobre as
  // linhas recém-inseridas pra coordenação)
  let idPorEmail = new Map<string, string>();
  if (fichaMentorPorEmail.size) {
    const { data: contatos } = await supabase
      .from("profiles_contato")
      .select("id, email")
      .in("email", [...fichaMentorPorEmail.keys()]);
    idPorEmail = new Map(
      (contatos ?? []).map((c) => [c.email.toLowerCase(), c.id])
    );
  }
  const mentores = (inseridas ?? [])
    .filter((p) => p.role === "mentor_dpp" || p.role === "mentor_especialista")
    .map((p) => ({
      profile_id: p.id,
      tipo: p.role === "mentor_dpp" ? "dpp" : "especialista",
      // procura a ficha pelo id — extra por email só chega em linha de mentor
      ...(fichaMentorPorEmail.size
        ? [...fichaMentorPorEmail.entries()].find(
            ([em]) => idPorEmail.get(em) === p.id
          )?.[1] ?? {}
        : {}),
    }));
  if (mentores.length) {
    const { error: mpErr } = await supabase.from("mentor_profiles").insert(mentores);
    if (mpErr) {
      puladas.push("Aviso: perfis de mentor não foram criados para alguns importados.");
    }
  }

  // perfil-matching em lote (REALIZA-338) — sequencial de propósito: a
  // importação pode trazer centenas e a API de embedding agradece o ritmo
  const idsMentores = (inseridas ?? [])
    .filter((p) => p.role === "mentor_dpp" || p.role === "mentor_especialista")
    .map((p) => p.id);
  if (idsMentores.length) after(async () => {
    for (const id of idsMentores) await sincronizarMatchingPerfilPessoa(id, 15_000);
  });
  return { ok: true, criados: inseridas?.length ?? 0, puladas };
}

export async function importMentorados(rows: LinhaImportada[]) {
  if (await demoAtivo()) return { error: DEMO_MSG };
  const { supabase, me: eu } = await me(createClientDescartavel);
  if (!eu) return { error: "Sessão expirada. Entre de novo." };
  if (eu.role !== "coordenacao") return { error: "Só a coordenação importa cadastros." };
  if (rows.length > MAX_IMPORT) {
    return { error: `O arquivo tem ${rows.length} linhas. Importe em lotes de até ${MAX_IMPORT}.` };
  }
  const { data: existentes } = await supabase.from("mentorados").select("nome, whatsapp, email");
  const nomes = new Set((existentes ?? []).map((m) => normNome(m.nome).toLowerCase()));
  const was = new Set(
    (existentes ?? []).map((m) => normWhatsapp(m.whatsapp ?? "")).filter(Boolean)
  );
  // e-mail é a chave do login (unique 0177) — repetido derrubaria o lote todo
  const emails = new Set(
    (existentes ?? []).map((m) => normEmail(m.email ?? "")).filter(Boolean)
  );
  const vistos = new Set<string>();
  const vistosWa = new Set<string>();
  const validas: Record<string, unknown>[] = [];
  const puladas: string[] = [];

  for (const r of rows) {
    const nome = nomeProprio(r.nome);
    const whatsapp = normWhatsapp(r.whatsapp);
    const email = normEmail(r.email);
    if (!nome) { puladas.push("linha sem nome"); continue; }
    if (email && !emailValido(email)) { puladas.push(`${nome}: e-mail inválido`); continue; }
    // whatsapp preenchido mas ilegível pula a linha — antes caía como null silenciosamente
    if (r.whatsapp.trim() && !whatsapp) { puladas.push(`${nome}: whatsapp inválido (use DDD + número)`); continue; }
    const ficha = fichaLinha(r, "mentorado");
    if ("error" in ficha) { puladas.push(`${nome}: ${ficha.error}`); continue; }
    const chave = nome.toLowerCase();
    // vistosWa: mesmo whatsapp com nome diferente no arquivo também é duplicado
    if (nomes.has(chave) || (whatsapp && was.has(whatsapp)) ||
        vistos.has(chave) || (whatsapp && vistosWa.has(whatsapp))) {
      puladas.push(`${nome}: já existe`); continue;
    }
    if (email && emails.has(email)) {
      puladas.push(`${nome}: e-mail já usado em outro cadastro`); continue;
    }
    vistos.add(chave);
    if (whatsapp) vistosWa.add(whatsapp);
    if (email) emails.add(email);
    validas.push({
      nome,
      email: email || null,
      whatsapp,
      ong_origem: String(r.ong ?? "").trim() || null,
      // notas fora (mesma régua do create): coluna órfã da anamnese
      // externa — a linha do CSV continua aceitando o cabeçalho, mas o
      // valor não grava mais (REALIZA-384)
      ...ficha,
    });
  }
  if (!validas.length) return { ok: true, criados: 0, puladas };

  const { data: inseridos, error } = await supabase
    .from("mentorados").insert(validas).select("id");
  if (error) return { error: erroAmigavel(error) };
  const idsNovos = (inseridos ?? []).map((m) => m.id);

  // documentos dos recém-cadastrados (REALIZA-436) — idem createMentorado:
  // sequencial de propósito e falha agregada num aviso, nunca derruba o
  // lote. data_nascimento vem da view coord-only (o select da coluna na
  // tabela é revogado desde a 0034)
  const { data: pessoais } = await supabase
    .from("mentorados_pessoal")
    .select("id, data_nascimento")
    .in("id", idsNovos);
  const nascPorId = new Map(
    (pessoais ?? []).map((p) => [p.id, p.data_nascimento])
  );
  const tplsDoc = await templatesMentoradoAtivos(supabase);
  let docsFalharam = 0;
  for (const id of idsNovos) {
    const falhas = await emitirDocumentosMentorado(supabase, tplsDoc, {
      mentoradoId: id,
      dataNascimento: nascPorId.get(id),
      createdBy: eu.id,
    });
    if (falhas.length) docsFalharam++;
  }
  if (docsFalharam) {
    puladas.push(
      `Aviso: documentos de assinatura não foram emitidos pra ${docsFalharam} cadastro(s). Emita pela ficha ou pelo "Enviar termos".`
    );
  }
  // IA vem depois dos documentos: um provedor lento não atrasa a emissão.
  if (idsNovos.length) after(async () => {
    for (const id of idsNovos) await sincronizarMatchingPerfilMentorado(id, 15_000);
  });
  return { ok: true, criados: validas.length, puladas };
}
