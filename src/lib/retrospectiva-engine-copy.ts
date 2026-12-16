import {
  RETRO_CENAS_GERAVEIS,
  RETRO_SLOTS_PERMITIDOS,
  refFatoCompativelComCena,
  retroCenaIdValido,
  type RetroCenaId,
  type RetroEntradaEdicao,
  type RetroFato,
} from "./retrospectiva-engine-fatos";

// Contrato de saída da engine. O parser é estrito e a validação é fato
// primeiro: o modelo pode redigir, mas cada afirmação precisa de âncora
// elegível, números/datas precisam existir nessa âncora e o servidor faz a
// interpolação final dos placeholders.

export type RetroConfianca = "alta" | "media" | "baixa";

export type RetroCenaGerada = {
  cena_id: RetroCenaId;
  texto: string;
  fato_origem: string;
  confianca: RetroConfianca;
};

export type RetroMotivoOmisao =
  | "sem_fato_elegivel"
  | "fato_implausivel"
  | "roda_sem_par_confiavel"
  | "slot_ausente"
  | "retencao_insuficiente"
  | "sem_acesso_ao_recorte"
  | "resposta_invalida";

export type RetroOmissao = {
  cena_id: RetroCenaId;
  motivo: RetroMotivoOmisao;
  detalhe?: string;
};

export type RetroCenaPronta = RetroCenaGerada & {
  origem: "modelo" | "fallback";
};

export type RetroErroCopy = {
  cena_id?: string;
  motivo: string;
  detalhe?: string;
};

export type RetroResultadoCopy = {
  status: "pronta" | "parcial" | "falha";
  cenas: RetroCenaPronta[];
  omissoes: RetroOmissao[];
  erros: RetroErroCopy[];
};

export type RetroParseEnvelope =
  | { ok: true; cenas: RetroCenaGerada[] }
  | { ok: false; motivo: "json_invalido" | "schema_invalido"; detalhe: string };

const CONFIANCA_VALIDA = new Set<RetroConfianca>(["alta", "media", "baixa"]);
const CHAVES_CENA = ["cena_id", "texto", "fato_origem", "confianca"];

/** Parser estrito do envelope. Qualquer desvio de schema invalida a
 *  resposta inteira — nunca se resgata um objeto ambíguo como se fosse fato. */
export function parseEnvelopeRetro(raw: string): RetroParseEnvelope {
  let valor: unknown;
  try {
    valor = JSON.parse(raw);
  } catch {
    return { ok: false, motivo: "json_invalido", detalhe: "resposta não é JSON válido" };
  }
  if (!valor || typeof valor !== "object" || Array.isArray(valor)) {
    return { ok: false, motivo: "schema_invalido", detalhe: "envelope não é um objeto" };
  }
  const chaves = Object.keys(valor).sort();
  if (chaves.length !== 1 || chaves[0] !== "cenas") {
    return { ok: false, motivo: "schema_invalido", detalhe: "envelope precisa ter só a chave cenas" };
  }
  const cenasBrutas = (valor as { cenas?: unknown }).cenas;
  if (!Array.isArray(cenasBrutas)) {
    return { ok: false, motivo: "schema_invalido", detalhe: "cenas precisa ser uma lista" };
  }

  const vistas = new Set<string>();
  const cenas: RetroCenaGerada[] = [];
  for (const [indice, item] of cenasBrutas.entries()) {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, motivo: "schema_invalido", detalhe: `cena ${indice} não é um objeto` };
    }
    const registro = item as Record<string, unknown>;
    const chavesItem = Object.keys(registro).sort();
    if (
      chavesItem.length !== CHAVES_CENA.length ||
      !CHAVES_CENA.every((chave) => chavesItem.includes(chave))
    ) {
      return { ok: false, motivo: "schema_invalido", detalhe: `cena ${indice} tem campos inválidos` };
    }
    if (
      typeof registro.cena_id !== "string" ||
      !retroCenaIdValido(registro.cena_id) ||
      typeof registro.texto !== "string" ||
      !registro.texto.trim() ||
      typeof registro.fato_origem !== "string" ||
      !registro.fato_origem.trim() ||
      typeof registro.confianca !== "string" ||
      !CONFIANCA_VALIDA.has(registro.confianca as RetroConfianca)
    ) {
      return { ok: false, motivo: "schema_invalido", detalhe: `cena ${indice} fora do contrato` };
    }
    if (vistas.has(registro.cena_id)) {
      return { ok: false, motivo: "schema_invalido", detalhe: `cena duplicada: ${registro.cena_id}` };
    }
    vistas.add(registro.cena_id);
    cenas.push({
      cena_id: registro.cena_id as RetroCenaId,
      texto: registro.texto.trim(),
      fato_origem: registro.fato_origem.trim(),
      confianca: registro.confianca as RetroConfianca,
    });
  }
  return { ok: true, cenas };
}

export const parseRespostaModeloRetro = parseEnvelopeRetro;

// ---------- utilitários de texto ----------

function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function semPlaceholders(texto: string): string {
  return texto.replace(/\{[a-z0-9_]+\}/gi, " ");
}

function contarFrases(texto: string): number {
  const partes = texto
    .trim()
    .split(/[.!?…]+/)
    .map((parte) => parte.trim())
    .filter(Boolean);
  return Math.max(1, partes.length);
}

function problemaDeForma(texto: string): string | null {
  if (texto.length > 180) return "passa de 180 caracteres";
  if (contarFrases(texto) > 2) return "passa de duas frases";
  if (/\r|\n/.test(texto)) return "tem quebra de linha";
  if (/(?:https?:\/\/|www\.)|(?:^|\s)[a-z0-9-]+\.(?:com|org|net|br)\b/i.test(texto)) {
    return "contém URL";
  }
  const semSlots = semPlaceholders(texto);
  if (/[`*#[\]]/.test(semSlots) || /(^|\s)>\s/.test(semSlots)) {
    return "contém markdown";
  }
  if (/[\p{Extended_Pictographic}\uFE0F]/u.test(texto)) return "contém emoji";
  if (/["“”«»]/.test(texto)) return "contém aspas de citação";
  if (/[—–]/.test(texto)) return "contém travessão";
  const limpo = normalizarTexto(texto);
  const ingles = limpo.match(/\b(?:the|and|you|your|because|with|always|never)\b/g) ?? [];
  if (ingles.length >= 2) return "fora de pt-BR";
  return null;
}

function placeholdersDoTexto(texto: string): string[] {
  return [...texto.matchAll(/\{([a-z0-9_]+)\}/gi)].map((match) => match[1]);
}

function valoresTextoDoFato(fato: RetroFato): string[] {
  return Object.values(fato.valores).flatMap((valor) => {
    if (valor == null) return [];
    return [String(valor)];
  });
}

function numerosInventados(texto: string, fato: RetroFato): string[] {
  const valores = valoresTextoDoFato(fato);
  const tokensFato = valores.flatMap(
    (valor) => valor.match(/\d+(?:[.,]\d+)?/g) ?? [],
  );
  const semSlots = semPlaceholders(texto);
  const tokens = semSlots.match(/\d+(?:[.,]\d+)?/g) ?? [];
  return tokens.filter((token) => {
    const numero = Number(token.replace(",", "."));
    return !tokensFato.some((valor) => {
      const numeroFato = Number(valor.replace(",", "."));
      return valor === token || numeroFato === numero;
    });
  });
}

function variantesData(iso: string): string[] {
  const soData = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soData)) return [];
  const [ano, mes, dia] = soData.split("-").map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia, 12));
  if (!Number.isFinite(data.getTime())) return [];
  const extenso = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(data);
  const extensoSemAno = new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(data);
  return [
    soData,
    `${String(dia).padStart(2, "0")}/${String(mes).padStart(2, "0")}/${ano}`,
    `${dia}/${mes}/${ano}`,
    extenso,
    extensoSemAno,
  ].map(normalizarTexto);
}

function datasPermitidas(fato: RetroFato): Set<string> {
  return new Set(
    valoresTextoDoFato(fato).flatMap((valor) => variantesData(valor)),
  );
}

function problemaTemporal(texto: string, fato: RetroFato): string | null {
  const limpo = normalizarTexto(semPlaceholders(texto));
  if (
    /\b(?:este|neste) ano\b|\b(?:este|neste) mes\b|\b(?:muitos|alguns|varios) meses\b|\bmes passado\b|\bano passado\b|\bas vezes\b|\brecentemente\b|\bultimamente\b|\bbastante tempo\b|\bao longo dos meses\b/.test(
      limpo,
    )
  ) {
    return "período temporal inventado";
  }

  const permitidas = datasPermitidas(fato);
  const datasExtenso = limpo.match(/\b\d{1,2}\s+de\s+[a-z]+(?:\s+de\s+\d{4})?\b/g) ?? [];
  if (datasExtenso.some((data) => !permitidas.has(data))) {
    return "data fora do fato âncora";
  }
  const datasNumericas =
    limpo.match(/\b\d{4}\s+\d{2}\s+\d{2}\b|\b\d{1,2}\s+\d{1,2}\s+\d{2,4}\b/g) ?? [];
  if (datasNumericas.some((data) => !permitidas.has(data))) {
    return "data numérica fora do fato âncora";
  }
  return null;
}

const INFERENCIAS_VEDADAS = [
  /\bvoce (?:amadureceu|cresceu|evoluiu|se esforcou|se dedicou|merece)\b/,
  /\b(?:amadurecimento|sua confianca|confianca cresceu|sua personalidade|evolucao psicologica)\b/,
  /\b(?:porque|por isso|gracas a|devido a|fruto de|fruto do|fruto da)\b/,
  /\b(?:sempre|nunca|nada|nenhum|nenhuma)\b/,
  /\b(?:melhor que|pior que|mais do que|menos do que|comparado|em comparacao)\b/,
  /\b(?:sentiu|sentimento|emocao|feliz|triste|ansioso|orgulho|motivado|esforco|dedicacao|coragem|resiliencia)\b/,
];

function temInferenciaVedada(texto: string): boolean {
  const limpo = normalizarTexto(semPlaceholders(texto));
  return INFERENCIAS_VEDADAS.some((regra) => regra.test(limpo));
}

function sequenciasDe(texto: string, palavras = 5): string[] {
  const partes = normalizarTexto(texto).split(" ").filter(Boolean);
  const sequencias: string[] = [];
  for (let i = 0; i + palavras <= partes.length; i += 1) {
    sequencias.push(partes.slice(i, i + palavras).join(" "));
  }
  return sequencias;
}

function vazaConteudoInterno(
  texto: string,
  textosInternos: readonly string[],
): boolean {
  const limpo = normalizarTexto(texto);
  if (/\b(?:anamnese|pedido de apoio|observacoes do mentor|registro interno|reflexoes do mentor)\b/.test(limpo)) {
    return true;
  }
  return textosInternos.some((interno) => {
    const normalizado = normalizarTexto(interno);
    if (normalizado.length < 12) return false;
    if (limpo.includes(normalizado)) return true;
    return sequenciasDe(normalizado).some((sequencia) => limpo.includes(sequencia));
  });
}

function usaValorLocalSemAncora(
  texto: string,
  fato: RetroFato,
  slots: Record<string, string>,
): boolean {
  const limpo = normalizarTexto(semPlaceholders(texto));
  const valoresFato = valoresTextoDoFato(fato).map(normalizarTexto);
  return Object.values(slots).some((valor) => {
    const local = normalizarTexto(valor);
    // Títulos/temas longos precisam estar ancorados. Nomes curtos são
    // normalmente interpolados por placeholder; exigir âncora literal deles
    // reprovaria copy editorial válida sem ganho real de segurança.
    if (local.length < 8 || !limpo.includes(local)) return false;
    return !valoresFato.some(
      (valorFato) => valorFato.includes(local) || local.includes(valorFato),
    );
  });
}

const TERMO_FUNCIONAL = new Set([
  "a", "o", "as", "os", "um", "uma", "uns", "umas",
  "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas",
  "por", "para", "com", "sem", "sob", "sobre", "entre", "e", "ou",
  "que", "como", "se", "ao", "aos", "a", "as", "foi", "e", "era",
  "ser", "sao", "esta", "este", "isso", "esse", "essa", "seu", "sua",
  "seus", "suas", "voce", "voces", "me", "te", "lhe", "nesta", "neste",
  "ate", "aqui", "ali", "mais", "menos", "muito", "muita", "bastante",
  "janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro",
]);

// Vocabulário editorial do domínio: palavras de ligação que descrevem o tipo
// da cena, não um fato novo. Termos fora daqui precisam existir literalmente
// no fato âncora; é o que impede "o céu estava azul" de passar só porque o
// envelope tem uma ref válida.
const TERMO_EDITORIAL = new Set([
  "jornada", "retrospectiva", "edicao", "periodo", "turma",
  "encontro", "encontros", "conversa", "conversas", "tema", "assunto", "assuntos",
  "perfil", "persona", "combinado", "combinados", "meta", "metas", "plano", "pdm",
  "roda", "area", "areas", "marcacao", "marcacoes", "inicial", "formal",
  "primeira", "primeiro", "segunda", "contagem", "realizado", "realizados", "total",
  "esperado", "esperados", "tempo", "hora", "horas", "minuto", "minutos",
  "semana", "semanas", "material", "materiais", "acervo", "liza", "mensagem",
  "mensagens", "visita", "visitas", "atividade", "plataforma", "data", "inicio", "fim",
  "atingida", "atingidas", "feito", "feitos", "ficou", "consta", "aparece", "apareceu",
  "comecou", "aconteceu", "teve", "houve", "somaram", "registra", "registrada", "registradas",
  "mudanca", "duas", "dupla", "trilha", "sessao", "sessoes", "explorou", "entrou",
  "mostrou", "marco", "marcos", "valor", "valores", "numero", "numeros",
]);

function termosSemAncora(texto: string, fato: RetroFato): string[] {
  const tokensFato = new Set(
    normalizarTexto(valoresTextoDoFato(fato).join(" ")).split(" ").filter(Boolean),
  );
  return normalizarTexto(semPlaceholders(texto))
    .split(" ")
    .filter((termo) => {
      if (!termo || termo.length <= 2) return false;
      if (/^\d/.test(termo)) return false;
      if (TERMO_FUNCIONAL.has(termo) || TERMO_EDITORIAL.has(termo)) return false;
      return !tokensFato.has(termo);
    })
    .filter((termo, indice, todos) => todos.indexOf(termo) === indice);
}

// ---------- validação por cena ----------

export type RetroValidacaoOpcoes = {
  textosInternos?: readonly string[];
  cenaIdsElegiveis?: readonly RetroCenaId[];
};

export type RetroValidacaoCena =
  | { ok: true; cena: RetroCenaGerada }
  | { ok: false; motivo: string; detalhe?: string };

function buscarFatoPorRef(
  entrada: RetroEntradaEdicao,
  ref: string,
): RetroFato | null | "ambiguo" {
  const achados = Object.values(entrada.fatos).filter((fato) => fato.ref === ref);
  if (!achados.length) return null;
  if (achados.length > 1) return "ambiguo";
  return achados[0];
}

function edicaoTemJornadaGeravel(entrada: RetroEntradaEdicao): boolean {
  return entrada.jornadas.some((jornada) => jornada.fase !== "zerada");
}

function tetoConfianca(cena: RetroCenaId, fato: RetroFato): RetroConfianca {
  // Persona é uma síntese editorial determinística, não uma contagem crua.
  if (cena === "perfil" && fato.tipo === "persona") return "media";
  return "alta";
}

function confiancaAcima(declarada: RetroConfianca, teto: RetroConfianca): boolean {
  const peso = { baixa: 0, media: 1, alta: 2 } as const;
  return peso[declarada] > peso[teto];
}

export function interpolarTextoRetro(
  texto: string,
  slots: Record<string, string>,
):
  | { ok: true; texto: string }
  | { ok: false; motivo: "placeholder_invalido" | "slot_ausente" | "slot_invalido"; detalhe: string } {
  const permitidos = new Set<string>(RETRO_SLOTS_PERMITIDOS);
  let saida = texto;
  for (const placeholder of placeholdersDoTexto(texto)) {
    if (!permitidos.has(placeholder)) {
      return { ok: false, motivo: "placeholder_invalido", detalhe: placeholder };
    }
    const valor = slots[placeholder];
    if (valor == null || !valor.trim()) {
      return { ok: false, motivo: "slot_ausente", detalhe: placeholder };
    }
    if (valor.length > 90 || /\r|\n/.test(valor)) {
      return { ok: false, motivo: "slot_invalido", detalhe: placeholder };
    }
    saida = saida.replaceAll(`{${placeholder}}`, valor);
  }
  if (/\{[a-z0-9_]+\}/i.test(saida)) {
    return { ok: false, motivo: "placeholder_invalido", detalhe: "placeholder sem substituição" };
  }
  if (saida.length > 180 || /\r|\n/.test(saida)) {
    return { ok: false, motivo: "slot_invalido", detalhe: "texto interpolado fora da forma" };
  }
  return { ok: true, texto: saida };
}

/** Valida uma cena do modelo contra a entrada factual e já devolve o texto
 *  interpolado. As regras seguem a ordem da seção 4.4; a anti-vazamento da
 *  decisão 3 trata conteúdo interno e valores locais sem âncora, não nomes,
 *  temas, metas ou combinados permitidos. */
export const APELIDO_MAX_CARACTERES = 24;
export const APELIDO_MAX_PALAVRAS = 3;

/** Nome curto: até três palavras só de letras (hífen permitido). */
export function temFormaDeApelido(texto: string) {
  const limpo = texto.trim();
  const palavras = limpo.split(/\s+/u);
  return (
    limpo.length > 0 &&
    limpo.length <= APELIDO_MAX_CARACTERES &&
    palavras.length <= APELIDO_MAX_PALAVRAS &&
    palavras.every((p) => /^\p{L}+(?:-\p{L}+)*$/u.test(p))
  );
}

export function validarCenaRetro(
  cena: RetroCenaGerada,
  entrada: RetroEntradaEdicao,
  opcoes: RetroValidacaoOpcoes = {},
): RetroValidacaoCena {
  if (!retroCenaIdValido(cena.cena_id)) {
    return { ok: false, motivo: "cena_desconhecida" };
  }
  if (!edicaoTemJornadaGeravel(entrada)) {
    return { ok: false, motivo: "cena_nao_elegivel", detalhe: "edição zerada" };
  }
  if (
    opcoes.cenaIdsElegiveis &&
    !opcoes.cenaIdsElegiveis.includes(cena.cena_id)
  ) {
    return { ok: false, motivo: "cena_nao_elegivel", detalhe: "fora da fase/recorte" };
  }

  const fato = buscarFatoPorRef(entrada, cena.fato_origem);
  if (fato === "ambiguo") {
    return { ok: false, motivo: "fato_ambiguo" };
  }
  if (!fato) {
    return { ok: false, motivo: "fato_inexistente", detalhe: cena.fato_origem };
  }
  if (!fato.elegivel) {
    return {
      ok: false,
      motivo: "fato_inelegivel",
      detalhe: fato.motivo_exclusao ?? "fato marcado como inelegível",
    };
  }
  if (!refFatoCompativelComCena(cena.cena_id, fato.ref)) {
    return { ok: false, motivo: "fato_incompativel", detalhe: `${cena.cena_id} × ${fato.ref}` };
  }

  if (cena.confianca === "baixa") {
    return { ok: false, motivo: "confianca_baixa" };
  }
  const teto = tetoConfianca(cena.cena_id, fato);
  if (confiancaAcima(cena.confianca, teto)) {
    return { ok: false, motivo: "confianca_acima_do_teto", detalhe: `teto ${teto}` };
  }

  const forma = problemaDeForma(cena.texto);
  if (forma) {
    return { ok: false, motivo: "forma_invalida", detalhe: forma };
  }

  const permitidos = new Set<string>(RETRO_SLOTS_PERMITIDOS);
  const placeholders = placeholdersDoTexto(cena.texto);
  const invalido = placeholders.find((placeholder) => !permitidos.has(placeholder));
  if (invalido) {
    return { ok: false, motivo: "placeholder_invalido", detalhe: invalido };
  }
  const ausente = placeholders.find((placeholder) => !entrada.slots_locais[placeholder]?.trim());
  if (ausente) {
    return { ok: false, motivo: "slot_ausente", detalhe: ausente };
  }

  const numeros = numerosInventados(cena.texto, fato);
  if (numeros.length) {
    return { ok: false, motivo: "numero_inventado", detalhe: numeros.join(",") };
  }
  const temporal = problemaTemporal(cena.texto, fato);
  if (temporal) {
    return { ok: false, motivo: "data_inventada", detalhe: temporal };
  }
  if (temInferenciaVedada(cena.texto)) {
    return { ok: false, motivo: "inferencia_vedada" };
  }
  if (vazaConteudoInterno(cena.texto, opcoes.textosInternos ?? [])) {
    return { ok: false, motivo: "vazamento_interno" };
  }
  // Spec 034: o apelido é um nome curto criado sobre o assunto dominante, e
  // as palavras dele não vêm do fato. Com forma de apelido, a âncora é o fato
  // da persona; frase (como o fallback) segue ancorada no vocabulário.
  const apelido =
    cena.cena_id === "perfil" && fato.tipo === "persona" && temFormaDeApelido(cena.texto);
  if (!apelido) {
    const termosLivres = termosSemAncora(cena.texto, fato);
    if (termosLivres.length) {
      return {
        ok: false,
        motivo: "texto_sem_ancora",
        detalhe: termosLivres.join(","),
      };
    }
    if (usaValorLocalSemAncora(cena.texto, fato, entrada.slots_locais)) {
      return { ok: false, motivo: "texto_sem_ancora" };
    }
  }

  const interpolado = interpolarTextoRetro(cena.texto, entrada.slots_locais);
  if (!interpolado.ok) {
    return { ok: false, motivo: interpolado.motivo, detalhe: interpolado.detalhe };
  }
  return { ok: true, cena: { ...cena, texto: interpolado.texto } };
}

// ---------- fallback e omissões ----------

function fatosElegiveis(entrada: RetroEntradaEdicao): RetroFato[] {
  return Object.values(entrada.fatos).filter((fato) => fato.elegivel);
}

function fatoPorRef(entrada: RetroEntradaEdicao, ref: string): RetroFato | null {
  return fatosElegiveis(entrada).find((fato) => fato.ref === ref) ?? null;
}

function primeiroFatoPorPrefixo(
  entrada: RetroEntradaEdicao,
  prefixo: string,
): RetroFato | null {
  return (
    fatosElegiveis(entrada)
      .filter((fato) => fato.ref.startsWith(prefixo))
      .sort((a, b) => a.ref.localeCompare(b.ref))[0] ?? null
  );
}

/** Copy determinística de segurança. Ela só usa valores presentes no fato
 *  âncora ou slots derivados dele; quando a base não existe, devolve null e
 *  a cena é classificada como omissão. */
export function fallbackCenaRetro(
  cenaId: RetroCenaId,
  entrada: RetroEntradaEdicao,
): RetroCenaGerada | null {
  const slots = entrada.slots_locais;
  switch (cenaId) {
    case "abertura": {
      const fato = fatoPorRef(entrada, "encontro:primeiro") ?? fatoPorRef(entrada, "edicao:periodo");
      if (!fato) return null;
      if (fato.ref === "encontro:primeiro" && slots.data_primeiro_encontro) {
        return {
          cena_id: cenaId,
          texto: "A jornada começou em {data_primeiro_encontro}.",
          fato_origem: fato.ref,
          confianca: "alta",
        };
      }
      return {
        cena_id: cenaId,
        texto: "Esta retrospectiva registra o período da jornada.",
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "primeira_conversa": {
      const fato = fatoPorRef(entrada, "encontro:primeiro");
      if (!fato || !slots.data_primeiro_encontro) return null;
      return {
        cena_id: cenaId,
        texto: slots.tema_primeiro
          ? "O primeiro encontro aconteceu em {data_primeiro_encontro}: {tema_primeiro}."
          : "O primeiro encontro aconteceu em {data_primeiro_encontro}.",
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "intervalo": {
      const fato = fatoPorRef(entrada, "encontros:contagem");
      if (!fato) return null;
      const realizados = Number(fato.valores.realizados ?? 0);
      const total = Number(fato.valores.total ?? 0);
      return {
        cena_id: cenaId,
        texto: `A contagem de encontros realizados é ${realizados} de ${total}.`,
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "encontros_horas": {
      const fato = fatoPorRef(entrada, "tempo:total");
      if (!fato || !slots.tempo_em_dupla) return null;
      return {
        cena_id: cenaId,
        texto: "{encontros_realizados} encontros somaram {tempo_em_dupla}.",
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "assuntos": {
      const fato = primeiroFatoPorPrefixo(entrada, "assunto:");
      const tema = fato?.valores.tema;
      if (!fato || typeof tema !== "string" || !tema.trim()) return null;
      return {
        cena_id: cenaId,
        texto: `Um assunto das conversas foi ${tema}.`,
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "perfil": {
      const fato = primeiroFatoPorPrefixo(entrada, "persona:");
      const frase = fato?.valores.frase;
      if (!fato || typeof frase !== "string" || !frase.trim()) return null;
      return {
        cena_id: cenaId,
        texto: frase,
        fato_origem: fato.ref,
        confianca: "media",
      };
    }
    case "combinados": {
      const fato = fatoPorRef(entrada, "combinados:contagem");
      if (!fato) return null;
      const feitos = Number(fato.valores.feitos ?? 0);
      const total = Number(fato.valores.total ?? 0);
      return {
        cena_id: cenaId,
        texto: `A contagem de combinados feitos é ${feitos} de ${total}.`,
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "liza": {
      const fato = fatoPorRef(entrada, "liza:mensagens");
      if (!fato) return null;
      const quantidade = Number(fato.valores.quantidade ?? 0);
      return {
        cena_id: cenaId,
        texto: quantidade === 1
          ? "Houve 1 mensagem para a Liza nesta jornada."
          : `Houve ${quantidade} mensagens para a Liza nesta jornada.`,
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
    case "roda": {
      const fato = primeiroFatoPorPrefixo(entrada, "roda:");
      if (!fato || !slots.area_roda || !slots.roda_inicial || !slots.roda_formal) return null;
      return {
        cena_id: cenaId,
        texto: "De {roda_inicial} para {roda_formal} em {area_roda}.",
        fato_origem: fato.ref,
        confianca: "alta",
      };
    }
  }
}

function haFatoCompativel(entrada: RetroEntradaEdicao, cena: RetroCenaId): boolean {
  return Object.values(entrada.fatos).some((fato) =>
    refFatoCompativelComCena(cena, fato.ref),
  );
}

function fatoInelegivelCompativel(
  entrada: RetroEntradaEdicao,
  cena: RetroCenaId,
): RetroFato | null {
  return (
    Object.values(entrada.fatos).find(
      (fato) => !fato.elegivel && refFatoCompativelComCena(cena, fato.ref),
    ) ?? null
  );
}

export function classificarOmissaoRetro(
  cena: RetroCenaId,
  entrada: RetroEntradaEdicao,
  respostaInvalida = false,
): RetroOmissao {
  const temElegivel = Object.values(entrada.fatos).some(
    (fato) => fato.elegivel && refFatoCompativelComCena(cena, fato.ref),
  );
  if (respostaInvalida && temElegivel) {
    return { cena_id: cena, motivo: "resposta_invalida" };
  }
  if (cena === "roda" && !primeiroFatoPorPrefixo(entrada, "roda:")) {
    return { cena_id: cena, motivo: "roda_sem_par_confiavel" };
  }
  if (!temElegivel) {
    const inelegiveis = Object.values(entrada.fatos).filter(
      (fato) => !fato.elegivel && refFatoCompativelComCena(cena, fato.ref),
    );
    const retencao = inelegiveis.find(
      (fato) => fato.motivo_exclusao === "retencao_insuficiente",
    );
    if (retencao) {
      return { cena_id: cena, motivo: "retencao_insuficiente" };
    }
    const inelegivel = fatoInelegivelCompativel(entrada, cena);
    if (inelegivel) {
      return {
        cena_id: cena,
        motivo: "fato_implausivel",
        detalhe: inelegivel.motivo_exclusao,
      };
    }
    if (!haFatoCompativel(entrada, cena)) {
      return { cena_id: cena, motivo: "sem_fato_elegivel" };
    }
  }
  return { cena_id: cena, motivo: "slot_ausente" };
}

export type RetroProcessarOpcoes = RetroValidacaoOpcoes & {
  cenaIds?: readonly RetroCenaId[];
};

/** Processa a resposta bruta do modelo: parse estrito, validação por cena,
 *  fallback determinístico e omissões classificadas. Resposta truncada ou
 *  inválida não gera retry; a edição fica parcial e depende do fallback. */
export function processarCopyRetrospectiva(
  raw: string,
  entrada: RetroEntradaEdicao,
  opcoes: RetroProcessarOpcoes = {},
): RetroResultadoCopy {
  const cenaIds = [...new Set(opcoes.cenaIds ?? RETRO_CENAS_GERAVEIS)];
  const parse = parseEnvelopeRetro(raw);
  const erros: RetroErroCopy[] = [];
  const cenas: RetroCenaPronta[] = [];
  const omissoes: RetroOmissao[] = [];
  const porCena = new Map<RetroCenaId, RetroCenaGerada>();

  if (!parse.ok) {
    erros.push({ motivo: parse.motivo, detalhe: parse.detalhe });
  } else {
    if (parse.cenas.length === 0) {
      erros.push({ motivo: "resposta_vazia", detalhe: "envelope sem cenas" });
    }
    for (const cena of parse.cenas) porCena.set(cena.cena_id, cena);
  }

  for (const cenaId of cenaIds) {
    const gerada = porCena.get(cenaId);
    let usouModelo = false;
    if (gerada) {
      const validacao = validarCenaRetro(gerada, entrada, opcoes);
      if (validacao.ok) {
        cenas.push({ ...validacao.cena, origem: "modelo" });
        usouModelo = true;
      } else {
        erros.push({
          cena_id: cenaId,
          motivo: validacao.motivo,
          ...(validacao.detalhe ? { detalhe: validacao.detalhe } : {}),
        });
      }
    }
    if (usouModelo) continue;

    const fallback = fallbackCenaRetro(cenaId, entrada);
    if (fallback) {
      const validacaoFallback = validarCenaRetro(fallback, entrada, opcoes);
      if (validacaoFallback.ok) {
        cenas.push({ ...validacaoFallback.cena, origem: "fallback" });
        continue;
      }
      erros.push({
        cena_id: cenaId,
        motivo: "fallback_invalido",
        ...(validacaoFallback.detalhe
          ? { detalhe: `${validacaoFallback.motivo}: ${validacaoFallback.detalhe}` }
          : { detalhe: validacaoFallback.motivo }),
      });
      omissoes.push(
        validacaoFallback.motivo === "slot_ausente"
          ? {
              cena_id: cenaId,
              motivo: "slot_ausente",
              ...(validacaoFallback.detalhe ? { detalhe: validacaoFallback.detalhe } : {}),
            }
          : classificarOmissaoRetro(cenaId, entrada, true),
      );
      continue;
    }
    omissoes.push(classificarOmissaoRetro(cenaId, entrada, !!gerada || !parse.ok));
  }

  const ordem = new Map(cenaIds.map((cena, indice) => [cena, indice]));
  cenas.sort((a, b) => (ordem.get(a.cena_id) ?? 0) - (ordem.get(b.cena_id) ?? 0));
  omissoes.sort((a, b) => (ordem.get(a.cena_id) ?? 0) - (ordem.get(b.cena_id) ?? 0));

  const status = !parse.ok || erros.length || omissoes.length ? "parcial" : "pronta";
  return { status, cenas, omissoes, erros };
}
