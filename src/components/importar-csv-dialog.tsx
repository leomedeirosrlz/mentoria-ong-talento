"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CaretDown, FileArrowDown, FileArrowUp, UploadSimple, Warning } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { importDuplas, previewDuplas } from "@/lib/actions";
import { importMentorados, importPessoas } from "@/lib/actions-importacao";
import {
  emailValido,
  fichaLinha,
  normalizaLinha,
  normNome,
  normWhatsapp,
  parseCsv,
  type DiffNormalizacao,
  type LinhaImportada,
} from "@/lib/importar";
import { parseCsvPares, type LinhaPar, type PreviewPar } from "@/lib/importar-duplas";
import { formatDate } from "@/lib/ciclo";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Etapa, useTrocaDeEtapa } from "@/components/ui/etapa";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

type Tipo = "equipe" | "mentorados" | "duplas";
type Resultado = { criados: number; puladas: string[] };

// labels registradas no Select — sem elas o trigger fechado mostra o valor cru
const TIPO_LABEL: Record<Tipo, string> = {
  equipe: "Equipe (mentores, auxiliares executivos, coordenação)",
  mentorados: "Mentorados",
  duplas: "Duplas",
};

const DICAS: Record<Tipo, string> = {
  equipe:
    "Colunas: nome, email, whatsapp, papel (mentor dpp / especialista / auxiliar executivo / coordenação, em branco vira mentor DPP; \"nenhum\" cadastra sem papel) e a ficha opcional: nome_social, data_nascimento (dd/mm/aaaa), genero, cor_raca, cidade, uf, cargo, empresa, bio, linkedin, interesses (separados por vírgula), motivacao, pref_genero_par, origem, experiencia_previa, formacao_externa e disponibilidade (JSON {dias,periodos}): estas três gravam na ficha de mentor. consent_lgpd_em carimba o consentimento (ISO). form_bruto (JSON) guarda a resposta original. Documentos pro termo: rg, cpf, cep, logradouro, numero, complemento, bairro. Os CSVs crus dos Google Forms de intake também entram. As colunas conhecidas são mapeadas e o resto é ignorado.",
  mentorados:
    "Colunas: nome, whatsapp, email, ong e a ficha opcional: nome_social, data_nascimento (dd/mm/aaaa), genero, cor_raca, cidade, uf, escolaridade, interesses (por vírgula), objetivos, motivacao, pref_genero_par, origem, disponibilidade (JSON {dias,periodos}) e form_bruto (JSON). Só o nome é obrigatório. Documentos pro termo: rg, cpf, cep, logradouro, numero, complemento, bairro; e do responsável: resp_nome, resp_parentesco, resp_rg, resp_cpf, resp_nascimento, resp_cidade, resp_uf, resp_cep, resp_logradouro, resp_numero, resp_complemento, resp_bairro.",
  duplas:
    "Uma linha = uma dupla. Obrigatórias: mentor e mentorado (nome ou e-mail: o nome resolve sem acento e aceita o nome de exibição, ex.: \"Juliana Novaes\" acha \"Juliana Novaes de Oliveira\"; apelido que não é pedaço do nome não resolve, prefira o e-mail). Opcionais: auxiliar executivo (nome ou e-mail: informado e não achado, falha a linha), trilha (dpp ou especialista: obrigatória só quando o mentor tem os dois papéis; sem a coluna a trilha sai do papel dele), turma (label exato, ex.: \"T2 · 2026/2027\"; em branco só vale quando existe um único cronograma ativo), demanda/eixo e iniciada_em (dd/mm/aaaa ou aaaa-mm-dd). Cada linha vira uma dupla ativa: a demanda vai pro campo demanda e, sem iniciada_em, a dupla DPP nasce uma semana antes do 1º encontro do cronograma. Par já existente (ativo ou pausado), mentor sem vaga e nome ambíguo pulam a linha. Nada é gravado antes da prévia.",
};

const MODELO: Record<Tipo, string> = {
  equipe:
    "nome;email;whatsapp;papel;nome_social;data_nascimento;genero;cor_raca;cidade;uf;cargo;empresa;bio;linkedin;interesses;motivacao;pref_genero_par;origem;experiencia_previa;formacao_externa;disponibilidade;consent_lgpd_em;form_bruto;rg;cpf;cep;logradouro;numero;complemento;bairro",
  mentorados:
    "nome;whatsapp;email;ong;nome_social;data_nascimento;genero;cor_raca;cidade;uf;escolaridade;interesses;objetivos;motivacao;pref_genero_par;origem;disponibilidade;form_bruto;rg;cpf;cep;logradouro;numero;complemento;bairro;resp_nome;resp_parentesco;resp_rg;resp_cpf;resp_nascimento;resp_cidade;resp_uf;resp_cep;resp_logradouro;resp_numero;resp_complemento;resp_bairro",
  duplas:
    "mentor;mentorado;trilha;auxiliar executivo;turma;demanda;iniciada_em",
};

/** Campos da ficha (0034) + civis (0046) reconhecidos na linha — pro resumo
 *  da prévia. */
function extrasDaLinha(r: LinhaImportada): number {
  return [
    r.nome_social, r.data_nascimento, r.genero, r.cor_raca, r.cidade, r.uf,
    r.interesses, r.motivacao, r.pref_genero_par, r.cargo, r.empresa, r.origem,
    r.objetivos, r.escolaridade, r.experiencia_previa, r.formacao_externa,
    r.bio, r.linkedin, r.disponibilidade, r.form_bruto, r.consent_lgpd_em,
    r.rg, r.cpf, r.cep, r.logradouro, r.numero, r.complemento, r.bairro,
    r.resp_nome, r.resp_parentesco, r.resp_rg, r.resp_cpf, r.resp_nascimento,
    r.resp_cidade, r.resp_uf, r.resp_cep, r.resp_logradouro, r.resp_numero,
    r.resp_complemento, r.resp_bairro,
  ].filter((v) => v.trim()).length;
}

/** Valor longo do diff cabe na célula — colapsa espaço e corta com
 *  reticência (a célula inteira fica com title pro valor cru). */
const curto = (v: string, max = 56) => {
  const s = v.replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

function linhaValida(tipo: Tipo, r: LinhaImportada): string | null {
  if (!r.nome.trim()) return "sem nome";
  if (tipo === "equipe" && !emailValido(r.email)) return "e-mail inválido";
  if (tipo === "mentorados" && r.email.trim() && !emailValido(r.email)) return "e-mail inválido";
  // whatsapp preenchido mas ilegível — a action pula a linha; o preview já avisa
  if (r.whatsapp.trim() && !normWhatsapp(r.whatsapp)) return "whatsapp inválido";
  // ficha é a mesma função do server (importar.ts) — caps de texto, enums,
  // datas, form_bruto e grade saem idênticos; preview nunca promete "Ok" pra
  // linha que o import pularia
  const ficha = fichaLinha(r, tipo === "equipe" ? "pessoa" : "mentorado");
  const erro = "error" in ficha ? ficha.error : null;
  return typeof erro === "string" ? erro : null;
}

export function ImportarCsvDialog({
  tipoInicial = "equipe",
  open,
  onOpenChange,
}: {
  tipoInicial?: Tipo;
  /** modo controlado — quem abre de um menu ("Mais ações") não tem trigger
   *  próprio; sem `open` o dialog segue autônomo com o botão de sempre */
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
}) {
  const [openInterno, setOpenInterno] = useState(false);
  const aberto = open ?? openInterno;
  const aoMudar = (o: boolean) => {
    if (open === undefined) setOpenInterno(o);
    onOpenChange?.(o);
    if (!o) reset();
  };
  const [tipo, setTipo] = useState<Tipo>(tipoInicial);
  const [texto, setTexto] = useState("");
  const [linhas, setLinhas] = useState<LinhaImportada[] | null>(null);
  // diffs da normalização por índice da linha — o "de → para" auditável da
  // prévia (REALIZA-118): a linha em `linhas` já chega normalizada e é
  // exatamente o que a action recebe
  const [diffs, setDiffs] = useState<Map<number, DiffNormalizacao[]> | null>(
    null
  );
  // pareamento: a linha é par (não ficha) e a prévia é server-side — quem
  // resolve nome/e-mail contra o banco é o previewDuplas, não o client
  const [linhasPar, setLinhasPar] = useState<LinhaPar[] | null>(null);
  const [previa, setPrevia] = useState<PreviewPar[] | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [pending, start] = useTransition();
  // o que impede de avançar, ao lado do campo; e o que a leitura descartou,
  // dentro da prévia (toast sumia e no celular cobria o título)
  const [erro, setErro] = useState<string | null>(null);
  const [ignoradas, setIgnoradas] = useState(0);
  const router = useRouter();
  // fluxo por fase (entrada → prévia → resultado), sem índice de etapa:
  // assinalar marca direção + agenda o foco no MESMO tick do setState que
  // monta a fase — um tick antes e um commit intermediário consome o
  // pendente com o ref ainda na fase velha
  const { direcao, assinalar, reiniciar, tituloEtapaRef } =
    useTrocaDeEtapa<HTMLDivElement>(1);

  function reset() {
    reiniciar();
    setTexto("");
    setLinhas(null);
    setDiffs(null);
    setLinhasPar(null);
    setPrevia(null);
    setResultado(null);
    setErro(null);
    setIgnoradas(0);
    setTipo(tipoInicial);
  }

  function lerArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // limpa o input: escolher o mesmo arquivo de novo dispara onChange outra vez
    e.target.value = "";
    if (!file) return;
    file
      .arrayBuffer()
      .then((buf) => {
        // "CSV (delimitado por vírgulas)" do Excel pt-BR sai em Windows-1252 —
        // decodificar como UTF-8 vira mojibake silencioso. Tenta UTF-8
        // estrito; se houver byte inválido (U+FFFD no fatal), cai pro 1252.
        let t: string;
        try {
          t = new TextDecoder("utf-8", { fatal: true }).decode(buf);
        } catch {
          t = new TextDecoder("windows-1252").decode(buf);
        }
        setTexto(t);
        // arquivo escolhido já cai na prévia — sem passo morto entre "quero" e "feito"
        preVisualizar(t);
      })
      .catch(() => toast.error("Não foi possível ler o arquivo. Tente de novo."));
  }

  // modelo com o cabeçalho que o parseCsv reconhece — gerado no client, sem arquivo estático
  function baixarModelo() {
    // BOM pro Excel abrir os acentos como UTF-8 (mesma convenção do /api/export)
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + MODELO[tipo] + "\r\n"], { type: "text/csv;charset=utf-8" })
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `modelo-importacao-${tipo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function apontar(mensagem: string) {
    setErro(mensagem);
    document.getElementById("csv_text")?.focus();
  }

  function preVisualizar(conteudo = texto) {
    setErro(null);
    if (!conteudo.trim()) {
      apontar("Escolha um arquivo ou cole o conteúdo da planilha.");
      return;
    }
    // pareamento: o parse é local, mas a resolução (quem é quem, par já
    // existe, mentor sem vaga) só o server sabe — a prévia chama a action
    if (tipo === "duplas") {
      const { linhas: pares, ignoradas: fora } = parseCsvPares(conteudo);
      if (!pares.length) {
        apontar("Nenhuma linha válida. A primeira linha precisa do cabeçalho (mentor;mentorado;…).");
        return;
      }
      start(async () => {
        try {
          const res = await previewDuplas(pares);
          if ("error" in res && res.error) {
            apontar(res.error);
            return;
          }
          assinalar(1);
          setIgnoradas(fora);
          setLinhasPar(pares);
          setPrevia(res.resolucoes ?? []);
        } catch {
          apontar("Sem conexão. Tente de novo.");
        }
      });
      return;
    }
    const { linhas: cruas, ignoradas: fora } = parseCsv(conteudo);
    if (!cruas.length) {
      apontar("Nenhuma linha válida. A primeira linha precisa do cabeçalho (nome;…). Use o modelo.");
      return;
    }
    // a linha que entra na prévia (e que o importar manda pro server) já é
    // a normalizada — a action re-normaliza idempotente, mesma régua
    const norm = cruas.map(normalizaLinha);
    assinalar(1);
    setIgnoradas(fora);
    setLinhas(norm.map((n) => n.linha));
    const mapa = new Map<number, DiffNormalizacao[]>();
    norm.forEach((n, i) => {
      if (n.diffs.length) mapa.set(i, n.diffs);
    });
    setDiffs(mapa.size ? mapa : null);
  }

  function importar() {
    if (tipo === "duplas") {
      if (!linhasPar) return;
      start(async () => {
        try {
          const res = await importDuplas(linhasPar);
          if ("error" in res && res.error) toast.error(res.error);
          else {
            const r = res as { ok: boolean; criadas: number; puladas: string[] };
            assinalar(1);
            setResultado({ criados: r.criadas, puladas: r.puladas ?? [] });
            toast.success(
              `${r.criadas} ${r.criadas === 1 ? "dupla criada" : "duplas criadas"}.` +
                (r.puladas?.length
                  ? ` ${r.puladas.length} ${r.puladas.length === 1 ? "linha pulada" : "linhas puladas"}.`
                  : "")
            );
            router.refresh();
          }
        } catch {
          toast.error("Sem conexão. Confira a lista antes de tentar de novo.");
        }
      });
      return;
    }
    if (!linhas) return;
    const invalidas = linhas.flatMap((r) => {
      const erro = linhaValida(tipo, r);
      return erro ? [`${normNome(r.nome) || r.email || "?"}: ${erro}`] : [];
    });
    const validas = linhas.filter((r) => !linhaValida(tipo, r));
    start(async () => {
      try {
        const res = tipo === "equipe" ? await importPessoas(validas) : await importMentorados(validas);
        if ("error" in res && res.error) toast.error(res.error);
        else {
          const r = res as Resultado & { ok: boolean };
          const puladas = [...invalidas, ...(r.puladas ?? [])];
          assinalar(1);
          setResultado({ criados: r.criados, puladas });
          toast.success(
            `${r.criados} ${r.criados === 1 ? "cadastro importado" : "cadastros importados"}.` +
              (puladas.length
                ? ` ${puladas.length} ${puladas.length === 1 ? "linha pulada" : "linhas puladas"}.`
                : "")
          );
          router.refresh();
        }
      } catch {
        toast.error("Sem conexão. Confira a lista antes de tentar de novo.");
      }
    });
  }

  const comErro = linhas?.filter((r) => linhaValida(tipo, r)) ?? [];
  const validas = (linhas?.length ?? 0) - comErro.length;
  const totalDiffs = diffs ? [...diffs.values()].flat() : [];
  const praRevisar = totalDiffs.filter((d) => d.revisar).length;
  const prontas = previa?.filter((r) => r.status === "ok") ?? [];
  // o resumo do fim fala "dupla criada" no pareamento — mesmo padrão do
  // "cadastro criado" dos outros tipos
  const rotuloCriados =
    tipo === "duplas"
      ? { s: "dupla criada", p: "duplas criadas" }
      : { s: "cadastro criado", p: "cadastros criados" };

  return (
    <Dialog open={aberto} onOpenChange={aoMudar}>
      {open === undefined && (
        <DialogTrigger
          render={
            <Button size="sm" variant="outline">
              <FileArrowUp size={16} /> Importar CSV
            </Button>
          }
        />
      )}
      <DialogContent size="2xl">
        <DialogHeader>
          <DialogTitle>Importar de planilha</DialogTitle>
          <DialogDescription>
            {resultado
              ? "Passo 3 de 3: resultado da importação."
              : linhas || previa
                ? "Passo 2 de 3: confira a leitura. Nada foi salvo ainda."
                : "Passo 1 de 3: escolha o arquivo CSV ou cole o conteúdo."}
          </DialogDescription>
        </DialogHeader>

        {resultado ? (
          <Etapa key="resultado" ref={tituloEtapaRef} direcao={direcao} tabIndex={-1} className="space-y-3 outline-none">
            <p className="text-sm">
              <span className="font-medium">{resultado.criados}</span>{" "}
              {resultado.criados === 1 ? rotuloCriados.s : rotuloCriados.p}.
              {resultado.puladas.length > 0 &&
                ` ${resultado.puladas.length} ${resultado.puladas.length === 1 ? "linha pulada" : "linhas puladas"}:`}
            </p>
            {resultado.puladas.length > 0 && (
              <ul className="max-h-48 overflow-y-auto rounded-lg border divide-y text-sm">
                {resultado.puladas.map((p, i) => (
                  <li key={i} className="px-3 py-1.5 align-top text-muted-foreground">{p}</li>
                ))}
              </ul>
            )}
            {/* estado terminal: só o Fechar outline — sem Voltar porque a
                sessão de importação acabou (reabrir começa do zero) */}
            <DialogFooter>
              <Button variant="outline" onClick={() => aoMudar(false)}>Fechar</Button>
            </DialogFooter>
          </Etapa>
        ) : previa && linhasPar ? (
          // prévia do pareamento — quem é quem, o que já existe e o que vai
          // falhar, tudo antes de escrever. A gravação re-resolve no server.
          <Etapa key="previa" ref={tituloEtapaRef} direcao={direcao} tabIndex={-1} className="space-y-3 min-w-0 outline-none">
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground font-medium">{prontas.length}</span>{" "}
              {prontas.length === 1 ? "dupla pronta" : "duplas prontas"}
              {previa.length - prontas.length > 0 &&
                ` · ${previa.length - prontas.length} ${previa.length - prontas.length === 1 ? "será pulada" : "serão puladas"}`}
              {ignoradas > 0 &&
                ` · ${ignoradas} ${ignoradas === 1 ? "linha ignorada" : "linhas ignoradas"} por não ter mentor nem mentorado`}
            </p>
            <div className="scroll-fina max-h-72 overflow-auto rounded-lg border">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Mentor</th>
                    <th className="px-3 py-2 font-medium">Situação</th>
                    <th className="px-3 py-2 font-medium">Mentorado(a)</th>
                    <th className="px-3 py-2 font-medium">Turma</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {previa.map((r) => {
                    const entrada = linhasPar.find((l) => l.n === r.n);
                    return (
                      <tr key={r.n}>
                        <td className="px-3 py-1.5 align-top">
                          {r.mentorNome ?? entrada?.mentor ?? "—"}
                          {r.mentorNome && r.mentorNome !== entrada?.mentor && (
                            <span className="block text-xs text-muted-foreground">
                              no CSV: {entrada?.mentor}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 align-top text-xs">
                          {r.status === "ok" ? (
                            <span className="text-[var(--ok-text)]">
                              Pronta
                              {r.trilha === "especialista" ? " · especialista" : ""}
                              {r.supervisorNome ? ` · aux. ${r.supervisorNome}` : ""}
                            </span>
                          ) : r.status === "existe" ? (
                            <span className="text-[var(--warn-text)]">{r.motivo}</span>
                          ) : (
                            <span className="text-[var(--danger-text)]">{r.motivo}</span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 align-top">
                          {r.mentoradoNome ?? entrada?.mentorado ?? "—"}
                          {r.mentoradoNome && r.mentoradoNome !== entrada?.mentorado && (
                            <span className="block text-xs text-muted-foreground">
                              no CSV: {entrada?.mentorado}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 align-top text-xs">
                          {r.turmaLabel ?? "—"}
                          {r.iniciadaEm ? (
                            <span className="block text-muted-foreground">
                              início {formatDate(r.iniciadaEm)}
                            </span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Para corrigir uma linha, ajuste a planilha (o e-mail é o mais
              seguro para achar a pessoa) e toque em Voltar. As prontas entram
              mesmo com puladas, e mentores e auxiliares são avisados.
            </p>
            <DialogFooter sticky>
              <Button variant="outline" onClick={() => { assinalar(-1); setPrevia(null); setLinhasPar(null); }}>Voltar</Button>
              <Button disabled={pending || prontas.length === 0} onClick={importar}>
                <UploadSimple size={15} />
                {pending ? "Importando…" : `Criar ${prontas.length} ${prontas.length === 1 ? "dupla" : "duplas"}`}
              </Button>
            </DialogFooter>
          </Etapa>
        ) : linhas ? (
          // o Etapa do kit leva o foco pra fase nova — o botão que disparou
          // desmontou e o foco cairia no body do modal
          <Etapa key="linhas" ref={tituloEtapaRef} direcao={direcao} tabIndex={-1} className="space-y-3 min-w-0 outline-none">
            <p className="text-sm text-muted-foreground">
              <span className="text-foreground font-medium">{validas}</span>{" "}
              {validas === 1 ? "linha pronta" : "linhas prontas"}
              {comErro.length > 0 &&
                ` · ${comErro.length} ${comErro.length === 1 ? "com problema (será pulada)" : "com problemas (serão puladas)"}`}
              {totalDiffs.length > 0 &&
                ` · ${totalDiffs.length} ${totalDiffs.length === 1 ? "campo ajustado" : "campos ajustados"}`}
              {ignoradas > 0 &&
                ` · ${ignoradas} ${ignoradas === 1 ? "linha ignorada" : "linhas ignoradas"} sem nome`}
              {praRevisar > 0 && (
                <span className="text-[var(--warn-text)]">
                  {` (${praRevisar} pra revisar)`}
                </span>
              )}
            </p>
            {/* a tabela da prévia rola na horizontal (min-w-640px) — a barra
                fina deixa a pista de scroll visível em vez de cortar colunas */}
            <div className="scroll-fina max-h-72 overflow-auto rounded-lg border">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="sticky top-0 bg-card">
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="px-3 py-2 font-medium">Nome</th>
                    <th className="px-3 py-2 font-medium">Situação</th>
                    <th className="px-3 py-2 font-medium">{tipo === "equipe" ? "E-mail" : "WhatsApp"}</th>
                    <th className="px-3 py-2 font-medium">{tipo === "equipe" ? "Papel" : "ONG"}</th>
                    <th className="px-3 py-2 font-medium">Ficha</th>
                    <th className="px-3 py-2 font-medium">Ajustes</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {linhas.map((r, i) => {
                    const erro = linhaValida(tipo, r);
                    const extras = extrasDaLinha(r);
                    const rowDiffs = diffs?.get(i) ?? [];
                    return (
                      <tr key={i}>
                        <td className="px-3 py-1.5 align-top">
                          {normNome(r.nome)}
                          {r.nome_social.trim() && (
                            <span className="block text-xs text-muted-foreground">
                              ({normNome(r.nome_social)})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-1.5 align-top text-xs">
                          {erro
                            ? <span className="text-[var(--danger-text)]">{erro}</span>
                            : <span className="text-[var(--ok-text)]">Ok</span>}
                        </td>
                        <td className="px-3 py-1.5 align-top font-mono text-xs">
                          {tipo === "equipe" ? r.email.toLowerCase().trim() : normWhatsapp(r.whatsapp) ?? "-"}
                        </td>
                        <td className="px-3 py-1.5 align-top text-xs">
                          {tipo === "equipe" ? (r.papel || "mentor DPP") : (r.ong || "-")}
                        </td>
                        <td className="px-3 py-1.5 align-top text-xs text-muted-foreground">
                          {extras ? `${extras} ${extras === 1 ? "campo" : "campos"}` : "—"}
                        </td>
                        {/* de → para da normalização; o warn "revisar" marca
                            resgate ambíguo ou valor descartado (não é erro —
                            a linha entra assim mesmo, a flag pede conferida) */}
                        <td className="max-w-52 px-3 py-1.5 align-top text-xs">
                          {rowDiffs.length ? (
                            <ul className="space-y-1">
                              {rowDiffs.map((d, j) => (
                                <li
                                  key={j}
                                  title={`${d.label}: ${d.de}`}
                                  className="leading-snug"
                                >
                                  <span className="break-all text-muted-foreground line-through decoration-muted-foreground/40">
                                    {curto(d.de) || "(vazio)"}
                                  </span>
                                  {" → "}
                                  {d.para ? (
                                    <span className="break-all">{curto(d.para)}</span>
                                  ) : (
                                    <em className="text-muted-foreground">descartado</em>
                                  )}
                                  {d.revisar && (
                                    <span
                                      className="mt-0.5 flex items-center gap-1 text-[var(--warn-text)]"
                                      title={d.aviso ?? "valor precisou de resgate"}
                                    >
                                      <Warning size={12} aria-hidden className="shrink-0" />
                                      {`revisar${d.aviso ? `: ${curto(d.aviso, 44)}` : ""}`}
                                    </span>
                                  )}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <span className="text-muted-foreground/60">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">
              Ficha é quantos campos além do contato foram lidos. Ajustes mostra o
              que mudou na leitura: confira o que está em “revisar”. Dados
              sensíveis só a coordenação vê.
              {comErro.length > 0 &&
                " Para corrigir um problema, ajuste a planilha e toque em Voltar."}
            </p>
            <DialogFooter sticky>
              <Button variant="outline" onClick={() => { assinalar(-1); setLinhas(null); setDiffs(null); }}>Voltar</Button>
              <Button disabled={pending || validas === 0} onClick={importar}>
                <UploadSimple size={15} />
                {pending ? "Importando…" : `Importar ${validas} ${validas === 1 ? "cadastro" : "cadastros"}`}
              </Button>
            </DialogFooter>
          </Etapa>
        ) : (
          <Etapa key="entrada" ref={tituloEtapaRef} direcao={direcao} tabIndex={-1} className="space-y-4 outline-none">
            <div className="space-y-2">
              <Label id="importar-tipo-label">Importar como</Label>
              <Select value={tipo} items={TIPO_LABEL} onValueChange={(v) => { setTipo((v as Tipo) ?? "equipe"); setErro(null); }}>
                <SelectTrigger id="importar-tipo-select" aria-labelledby="importar-tipo-label importar-tipo-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(Object.entries(TIPO_LABEL) as [Tipo, string][]).map(([v, l]) => (
                    <SelectItem key={v} value={v}>{l}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {tipo === "equipe"
                  ? "Obrigatórias: nome e e-mail. O resto da ficha é opcional."
                  : tipo === "duplas"
                    ? "Obrigatórias: mentor e mentorado (nome ou e-mail). O resto é opcional."
                    : "Obrigatória: nome. O resto da ficha é opcional."}
              </p>
              {/* parede de colunas recolhida — quem precisa do detalhe abre;
                  <details> nativo mantém teclado/leitor de tela de graça */}
              <details className="group">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg text-xs font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-8 [&::-webkit-details-marker]:hidden">
                  Colunas aceitas no CSV
                  <CaretDown
                    size={13}
                    aria-hidden
                    className="transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="pb-1 text-xs leading-relaxed text-muted-foreground">
                  {DICAS[tipo]}
                </p>
              </details>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="csv_file">Arquivo .csv</Label>
                <Button
                  type="button" size="xs" variant="ghost"
                  onClick={baixarModelo}
                  className="text-muted-foreground"
                >
                  <FileArrowDown size={14} /> Baixar modelo
                </Button>
              </div>
              <input
                id="csv_file" type="file" accept=".csv,.txt,.tsv,text/csv"
                onChange={lerArquivo}
                className="block w-full text-sm text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:py-2.5 file:text-sm file:text-foreground hover:file:bg-muted"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="csv_text">Ou cole o conteúdo</Label>
              <Textarea
                id="csv_text" rows={7}
                placeholder={tipo === "duplas"
                  ? "mentor;mentorado;auxiliar executivo;turma;demanda;iniciada_em\nStéphanie Santos;Yaleh Nóbrega;;T2 · 2026/2027;Transição para tecnologia;06/10/2026"
                  : "nome;email;whatsapp;papel;cidade;uf;interesses\nMaria Silva;maria@email.com;11999998888;mentor dpp;São Paulo;SP;tecnologia, carreira"}
                value={texto}
                onChange={(e) => {
                  setTexto(e.target.value);
                  setErro(null);
                }}
                aria-invalid={erro ? true : undefined}
                className="font-mono text-xs"
              />
              {erro && (
                <p role="alert" className="text-sm text-[var(--danger-text)]">
                  {erro}
                </p>
              )}
            </div>
            <DialogFooter sticky>
              <Button
                variant="outline"
                onClick={() => aoMudar(false)}
              >
                Cancelar
              </Button>
              <Button disabled={pending} onClick={() => preVisualizar()}>
                {pending && tipo === "duplas" ? "Conferindo duplas…" : "Pré-visualizar"}
              </Button>
            </DialogFooter>
          </Etapa>
        )}
      </DialogContent>
    </Dialog>
  );
}
