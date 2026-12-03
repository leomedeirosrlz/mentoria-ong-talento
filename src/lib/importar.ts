import type { AppRole, CorRaca, DadosCivis, Escolaridade, Genero, PrefGeneroPar } from "./types";
import { UFS, normLinkExterno, parseDisponibilidade } from "./ciclo";
import { capitalizar, nomeProprio } from "./utils";
import {
  emailValido as emailValidoBase,
  normalizaCorRaca,
  normalizaData,
  normalizaEmail,
  normalizaEscolaridade,
  normalizaGenero,
  normalizaNomeSocial,
  normalizaPapel,
  normalizaPrefGenero,
  normalizaTelefone,
  normalizaTexto,
  normalizaUrl,
  semAcento,
  type NormResult,
} from "./forms/normaliza";

// semAcento mora na lib de normalização (REALIZA-118) — re-exportado aqui
// porque canonHeader e os mapas de header falam o mesmo dialeto
export { semAcento };

export const MAX_INTERESSES = 20;
export const INTERESSE_MAX_CHARS = 60;
export const MAX_IMPORT = 500;

/** Linha normalizada da planilha — união dos campos de pessoas (profiles +
 *  mentor_profiles) e de mentorados. Campos que não se aplicam ao tipo são
 *  ignorados na gravação; strings vazias viram null. */
export type LinhaImportada = {
  nome: string;
  email: string;
  whatsapp: string;
  papel: string;
  ong: string;
  notas: string;
  nome_social: string;
  data_nascimento: string;
  genero: string;
  cidade: string;
  uf: string;
  interesses: string;
  motivacao: string;
  pref_genero_par: string;
  cargo: string;
  empresa: string;
  origem: string;
  objetivos: string;
  escolaridade: string;
  experiencia_previa: string;
  formacao_externa: string;
  rg: string;
  cpf: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  resp_nome: string;
  resp_parentesco: string;
  resp_rg: string;
  resp_cpf: string;
  resp_nascimento: string;
  resp_cidade: string;
  resp_uf: string;
  resp_cep: string;
  resp_logradouro: string;
  resp_numero: string;
  resp_complemento: string;
  resp_bairro: string;
  // ---------- intake real (0054) ----------
  cor_raca: string;
  linkedin: string;
  bio: string;
  /** Link do currículo (Drive) do form de matching — vira curriculo_url. */
  curriculo: string;
  /** JSON da grade semanal — canônica {"celulas":[{"dia","periodo"}]};
   *  a forma legada {"dias","periodos"} também entra (o parse expande). */
  disponibilidade: string;
  /** JSON objeto — payload integral do form de origem. */
  form_bruto: string;
  /** ISO datetime — carimbo do consentimento LGPD (só profiles). */
  consent_lgpd_em: string;
};

const VAZIA: LinhaImportada = {
  nome: "",
  email: "",
  whatsapp: "",
  papel: "",
  ong: "",
  notas: "",
  nome_social: "",
  data_nascimento: "",
  genero: "",
  cidade: "",
  uf: "",
  interesses: "",
  motivacao: "",
  pref_genero_par: "",
  cargo: "",
  empresa: "",
  origem: "",
  objetivos: "",
  escolaridade: "",
  experiencia_previa: "",
  formacao_externa: "",
  rg: "",
  cpf: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  resp_nome: "",
  resp_parentesco: "",
  resp_rg: "",
  resp_cpf: "",
  resp_nascimento: "",
  resp_cidade: "",
  resp_uf: "",
  resp_cep: "",
  resp_logradouro: "",
  resp_numero: "",
  resp_complemento: "",
  resp_bairro: "",
  cor_raca: "",
  linkedin: "",
  bio: "",
  curriculo: "",
  disponibilidade: "",
  form_bruto: "",
  consent_lgpd_em: "",
};

/** Normaliza header pra casar com o alias exato: sem acento, pontuação
 *  interna vira espaço e a pontuação final do Google Forms ("...:", "...?")
 *  some — "E-mail:" e "E-mail" são a mesma coluna. Exportada pro parser de
 *  pareamento (importar-duplas.ts) falar o mesmo dialeto de cabeçalho. */
export function normHeader(h: string): string {
  return semAcento(h)
    .replace(/[,.;:!?()[\]]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Headers reais dos Google Forms do intake (matching mentores/mentorados,
 *  cadastro Brasil Participativo) — exatos, conferidos antes do fuzzy pra
 *  não caírem em padrão genérico ("documento de identidade oficial" no nome
 *  civil pegaria `rg`; "foto de perfil" pegaria `papel`). null = coluna
 *  ignorada de propósito (anexo, carimbo, pergunta sim/não auxiliar). */
const ALIAS_EXATO: Record<string, keyof LinhaImportada | null> = {
  // headers canônicos com "_" — \b não dispara depois de underscore (é \w),
  // então "cor_raca" caía em null e perdia o campo inteiro na importação
  cor_raca: "cor_raca",
  consent_lgpd_em: "consent_lgpd_em",
  "carimbo de data/hora": null,
  "nome completo civil como esta no seu documento de identidade oficial": "nome",
  "nome completo": "nome",
  "nome social": "nome_social",
  "nome social se houver": "nome_social",
  "data de nascimento": "data_nascimento",
  "como voce se identifica em relacao a genero": "genero",
  "como voce se identifica em relacao a cor/raca": "cor_raca",
  "autodeclaracao marque todas as opcoes que se aplicam": "cor_raca",
  "estado/municipio de residencia": "cidade",
  "uf estado": "uf",
  "voce tem preferencia de ser mentor para mentorado homem ou mulher": "pref_genero_par",
  "voce tem preferencia de ser mentorando por um mentor homem ou mulher": "pref_genero_par",
  "perfil no linkedin": "linkedin",
  "perfil no linkedin opcional": "linkedin",
  // o form de matching pede o CV como upload — no export do Forms vira o
  // link do Drive; confidencial (mentorados.curriculo_url, 0081)
  curriculo: "curriculo",
  // "empresa/instituição" pegaria `ong` (instituicao) antes de empresa
  "empresa/instituicao": "empresa",
  // S/N auxiliar — a descrição que vale é a coluna seguinte
  "possui experiencia previa no trabalho como mentor": null,
  "caso possua experiencia previa como mentor por favor descreva-a": "experiencia_previa",
  "possui a formacao no metodo mentoring autentico dada pela erlich mentoring": "formacao_externa",
  "autorizacao de uso dos dados lgpd": "consent_lgpd_em",
  // bio = a descrição em 1º pessoa; a 3ª pessoa (esposa/amigos) fica no form_bruto
  "por favor faca uma descricao de voce mesmo em um paragrafo inserindo suas caracteristicas mais marcantes": "bio",
  "se a sua esposa ou seu marido ou seu companheiro a fossem fazer uma breve descricao de voce como eles lhe descreveriam": null,
  "se seus amigos/familiares fossem fazer uma breve descricao de voce como eles lhe descreveriam": null,
  // Brasil Participativo cru: "Tipo de conta bancária" casaria `tipo`->papel
  // e pulava a linha ("papel não reconhecido"); "CPF - documento" é upload
  // (link Drive) e escaparia do guard de anexo por não dizer "anexo"
  "tipo de conta bancaria": null,
  "cpf - documento": null,
};

/** header da planilha -> campo canônico (colunas desconhecidas são ignoradas).
 *  \b só no início da palavra: aceita plurais ("notas", "organizações")
 *  sem sequestrar substrings ("longo" não é ong, "sobrenome" não é nome).
 *  Ordem importa: alias exato do intake primeiro; depois anexos (uma coluna
 *  de upload nunca é campo de texto); padrões mais específicos (nome_social,
 *  pref_genero_par) vêm antes dos genéricos (nome, genero). */
function canonHeader(h: string): keyof LinhaImportada | null {
  const exato = normHeader(h);
  if (exato in ALIAS_EXATO) return ALIAS_EXATO[exato];
  const n = semAcento(h);
  // a coluna do currículo É um campo de verdade (mentorados.curriculo_url,
  // 0081) — casa antes do guard de anexo porque o header do upload ("Anexe
  // seu currículo") também diz "anex"; o resto do regex segue ignorando
  // colunas de arquivo que não têm campo dedicado
  if (/curriculo/.test(n)) return "curriculo";
  // coluna de arquivo (link do Drive) nunca é campo de texto — "Anexo do RG"
  // pegaria rg, "CPF - documento" pegaria cpf, "foto de perfil" pegaria papel
  if (/\banex|\barquivo|upload|\bfoto\b|comprovante|frente e verso|adicione/.test(n))
    return null;
  // grade de horários do form ("disponibilidade de agenda: [09h às 10h]")
  // são N colunas — o transform funde num JSON só; aqui ignora, não quebra
  if (/disponibilidade.*\d{1,2}h/.test(n)) return null;
  // responsável do menor primeiro — "nome do responsável" não pode cair no
  // "nome" genérico; qualquer campo civil seguido de "responsável" é dele.
  // `\bresp[_. ]` cobre os headers crus do modelo CSV (resp_nome, resp_cpf).
  if (/\brespons|\bresp[_. ]/.test(n)) {
    // dentro do bloco os \b não valem: "resp_cpf" tem "_" antes de "cpf" —
    // como a entrada já garante que é campo do responsável, casa substring
    if (/parentesco|grau/.test(n)) return "resp_parentesco";
    if (/\brg\b|_rg\b|registro|identidade/.test(n)) return "resp_rg";
    if (/cpf/.test(n)) return "resp_cpf";
    if (/nascimento|aniversario/.test(n)) return "resp_nascimento";
    if (/cep/.test(n)) return "resp_cep";
    if (/bairro/.test(n)) return "resp_bairro";
    if (/complemento|apto?|bloco/.test(n)) return "resp_complemento";
    if (/cidade|municipio|localidade/.test(n)) return "resp_cidade";
    if (/uf|estado/.test(n)) return "resp_uf";
    if (/endereco|logradouro|rua|avenida/.test(n)) return "resp_logradouro";
    // telefone/e-mail do responsável não entram no bloco civil — não vira nome
    if (/whats|telefone|celular|fone|phone|e-?mail/.test(n)) return null;
    // "resp_nome" não é número: o "no" precisa ser token próprio
    if (/numero|_n[ºo°](_|$)/.test(n)) return "resp_numero";
    return "resp_nome";
  }
  // "parentesco" sozinho também é campo do responsável
  if (/\bparentesco/.test(n)) return "resp_parentesco";
  // dados civis (0046) — documentos e endereço que preenchem os termos
  if (/\brg\b|registro geral|\bidentidade/.test(n)) return "rg";
  if (/\bcpf\b/.test(n)) return "cpf";
  if (/\bcep\b/.test(n)) return "cep";
  if (/\bbairro/.test(n)) return "bairro";
  if (/\bcomplemento|\bapto?\b|\bbloco/.test(n)) return "complemento";
  // "nº" não tem \b depois do símbolo — o lookahead cobre fim de linha
  if ((/\bnumero|\bn[ºo°](?=\s|$)/.test(n)) && !/telefone|celular|whats/.test(n)) return "numero";
  if (/\b(endereco|logradouro)/.test(n)) return "logradouro";
  if (/\b(e-?mail|correio)/.test(n)) return "email";
  if (/\b(whats|telefone|celular|fone|phone)/.test(n)) return "whatsapp";
  if (/\b(nome social|nome_social)/.test(n)) return "nome_social";
  if (/\b(papel|role|funcao|perfil|tipo)\b/.test(n) && !/genero/.test(n)) return "papel";
  if (/\bpref.*genero|\bgenero.*pref|\bpreferencia.*(homem|mulher|mentor)/.test(n)) return "pref_genero_par";
  if (/\braca|\betnia|autodeclar/.test(n)) return "cor_raca";
  if (/\bgenero|sexo\b/.test(n)) return "genero";
  if (/\b(nascimento|aniversario|data_nascimento)/.test(n)) return "data_nascimento";
  if (/\bcidade|municipio|localidade/.test(n)) return "cidade";
  if (n === "uf" || n === "estado" || /\buf\b/.test(n)) return "uf";
  if (/\binteresse|hobb/.test(n)) return "interesses";
  if (/\bmotivac|por que|porque\b/.test(n)) return "motivacao";
  if (/\b(ong|organizacao|instituicao)/.test(n)) return "ong";
  if (/\b(nota|obs)/.test(n)) return "notas";
  if (/\bobjetivo|\bmeta/.test(n)) return "objetivos";
  if (/\b(escolaridade|instrucao)/.test(n)) return "escolaridade";
  if (/\bexperiencia/.test(n)) return "experiencia_previa";
  if (/\bformacao externa|formacao_externa/.test(n)) return "formacao_externa";
  if (/\bcargo|profissao|ocupacao/.test(n)) return "cargo";
  if (/\bempresa|companhia|\btrabalha em\b/.test(n)) return "empresa";
  if (/linkedin/.test(n)) return "linkedin";
  if (/\bbio\b|descricao de voce|autodescri/.test(n)) return "bio";
  if (/\bdisponibilidade/.test(n)) return "disponibilidade";
  if (/\bform_bruto|\bpayload|\bresposta bruta/.test(n)) return "form_bruto";
  if (/\blgpd|consentimento|autorizacao.*dados|uso dos dados/.test(n)) return "consent_lgpd_em";
  if (/\borigem|como conheceu|como chegou/.test(n)) return "origem";
  if (/\b(nome|name)/.test(n)) return "nome";
  return null;
}

function splitLinha(linha: string, delim: string): string[] {
  const out: string[] = [];
  let cur = "", aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (aspas) {
      if (c === '"') {
        if (linha[i + 1] === '"') { cur += '"'; i++; }
        else aspas = false;
      } else cur += c;
    } else if (c === '"') aspas = true;
    else if (c === delim) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

/** Quebra o texto em registros respeitando aspas — campo entre aspas pode ter quebra de linha. */
function splitRegistros(text: string): string[] {
  const registros: string[] = [];
  let cur = "", aspas = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      cur += c;
      if (aspas && text[i + 1] === '"') cur += text[++i];
      else aspas = !aspas;
    } else if (!aspas && (c === "\n" || c === "\r")) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      if (cur.trim()) registros.push(cur);
      cur = "";
    } else {
      cur += c;
    }
  }
  if (cur.trim()) registros.push(cur);
  return registros;
}

/** Conta delimitadores fora de aspas — delimitador dentro de campo não vale. */
function contaDelim(linha: string, delim: string): number {
  let n = 0, aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"') {
      if (aspas && linha[i + 1] === '"') i++;
      else aspas = !aspas;
    } else if (!aspas && c === delim) n++;
  }
  return n;
}

/** Núcleo do parser de planilha — o vocabulário de colunas vem do chamador
 *  (`canon`), o resto é sempre o mesmo: delimitador por heurística do header,
 *  aspas com escape duplo, quebra de linha dentro de campo, linha de outro
 *  separador ignorada. `exigidas` precisa aparecer no cabeçalho — sem elas o
 *  arquivo inteiro é descartado como ignoradas (mesmo critério do "sem
 *  coluna nome"). `temDado` decide o que conta como linha de dado. */
export function parseCsvCom<K extends string>(
  text: string,
  canon: (h: string) => K | null,
  exigidas: readonly K[],
  temDado: (row: Record<K, string>) => boolean
): { linhas: Record<K, string>[]; ignoradas: number } {
  const registros = splitRegistros(text);
  if (registros.length < 2) return { linhas: [], ignoradas: 0 };

  const header = registros[0];
  const delim = [";", ",", "\t"].reduce((a, b) =>
    contaDelim(header, b) > contaDelim(header, a) ? b : a
  );
  const mapa = splitLinha(header, delim).map(canon);
  if (!exigidas.every((e) => mapa.includes(e)))
    return { linhas: [], ignoradas: registros.length };

  let ignoradas = 0;
  const parsed = registros.slice(1).flatMap((l) => {
    const celulas = splitLinha(l, delim);
    // header multi-coluna mas a linha veio sem o delimitador (outro separador) — não é dado válido
    if (mapa.length > 1 && celulas.length === 1) { ignoradas++; return []; }
    const row = {} as Record<K, string>;
    mapa.forEach((campo, i) => {
      if (campo && !row[campo]) row[campo] = celulas[i] ?? "";
    });
    if (!temDado(row)) { ignoradas++; return []; }
    return [row];
  });
  return { linhas: parsed, ignoradas };
}

/** CSV/TSV com cabeçalho na 1ª linha; detecta ; (Excel BR), , ou tab. */
export function parseCsv(text: string): { linhas: LinhaImportada[]; ignoradas: number } {
  const { linhas, ignoradas } = parseCsvCom(
    text,
    canonHeader,
    ["nome"],
    (r) => !!(r.nome ?? "").trim()
  );
  return { linhas: linhas.map((l) => ({ ...VAZIA, ...l })), ignoradas };
}

export const normNome = (s: string) => s.trim().replace(/\s+/g, " ");
/** E-mail da planilha → lowercase válido ou "" (REALIZA-118): a lib
 *  conserta `@@`, espaços e `gmail,com` antes de validar — o que não
 *  resgatar volta vazio pro validador decidir. */
export const normEmail = (s: string) => normalizaEmail(s).valor ?? "";
export const emailValido = emailValidoBase;

/** whatsapp -> só dígitos `55DDDNUMERO`; completa 55 quando vem
 *  DD+número BR (0800/curto não é whatsapp). Com "+" no input o número já
 *  vem com DDI — nunca prefixar 55. Notação científica de planilha
 *  ("1.1984788783E10") expande antes; "0 11 ..." resgata o zero de DDD. */
export function normWhatsapp(s: string): string | null {
  return normalizaTelefone(s).valor;
}

export function mapRole(s: string): AppRole | null {
  return normalizaPapel(s).valor;
}

// ---------- campos do matching (0034) ----------
// mesmos CHECKs do banco, validados aqui pra linha inválida virar skip
// com motivo em pt-BR em vez de erro de banco no meio do import.

/** "dd/mm/aaaa", "dd-mm-aaaa", "dd.mm.aaaa", ISO "aaaa-mm-dd" (e com
 *  barra/ponto), ano de 2 dígitos, horário colado no fim ou serial de
 *  planilha ("30762" — dias desde 1899-12-30) → ISO; null = inválida. A
 *  implementação é a normalizaData da lib (REALIZA-118) — mais formatos
 *  que a versão anterior, mesma rejeição de data impossível. */
export function normData(s: string): string | null {
  return normalizaData(s).valor;
}

/** "sp", "São Paulo - SP" -> "SP"; null = não reconhecida. */
export function normUf(s: string): string | null {
  const m = /\b([A-Za-z]{2})\b/.exec(s.trim());
  return m ? m[1].toUpperCase() : null;
}

/** Lista -> array limpo (interesses na planilha). A resposta do form de
 *  intake chega em formatos livres — lista numerada ("1. Ler\n2. Viajar"),
 *  rótulos ("Música: sou baterista"), bullets, prosa com vírgulas
 *  ("restaurantes, cafés e lugares") e separadores ; | & / — o splitter
 *  antigo (só [;|,]) triturava frases no meio e colava itens com o número
 *  da lista dentro ("cafés e lugares 2. Brincar com pets").
 *
 *  Regras:
 *  - quebra em \n e ANTES de marcador de lista colado ("…)2. Arte" —
 *    o form_bruto já perdeu a quebra de linha original);
 *  - linha que abre com numeração/bullet é UM item: a vírgula dentro dela
 *    faz parte do interesse ("1. Conhecer restaurantes, cafés e lugares");
 *  - linha solta: divide em ; | & " / " , e ponto+maiúscula ("Música. Leitura");
 *  - cada pedaço perde numeração/bullet inicial, rótulo curto antes de
 *    ":"/"–" ("Tênis: jogo toda semana" -> "Tênis"), parênteses,
 *    "e"/"ou" pendurados, advérbio de abertura ("principalmente") e
 *    pontuação final;
 *  - fragmento que é só conector ("e", "etc") ou começa como continuação
 *    de prosa ("embora…", "que…") cai fora; dedupe case-insensitive. */
const LISTA_CONECTOR =
  /^(?:e|ou|etc|ae|tipo|sim|mas|porém|então|contudo|todavia|verdade|certeza|nenhum|nenhuma|nrnhum|escuto|assisto|acompanho|ouço|tranquilo|praticar|assistir|jogar|fazer|coisas)\.?$/i;
// advérbios/muletas de abertura, em sequência ("hoje em dia só estou…"):
// "hoje" mora aqui e não na prosa porque "hoje em dia só estou praticando
// musculação" carrega a atividade ATUAL — não pode ser descartada
const LISTA_ADVERBIO =
  /^(?:(?:principalmente|sobretudo|especialmente|basicamente|geralmente|normalmente|atualmente|ultimamente|recentemente|também|somente|apenas|só|lá|aqui|me|eu|hoje(?:\s+em\s+dia)?)(?!\p{L})\s*)+/iu;
const LISTA_PROSA_INICIO =
  /^(?:embora|mas|porque|pois|que|sempre|nunca|além|apesar|quando|sendo|contudo|todavia|ainda|não|nao|nada|já|depois|durante|meu[s]?|minha[s]?|sou|tenho|fui|sinto|para|é|dois|duas|ambos|ambas)(?!\p{L})/iu;
// "estou X" cai fora só quando X não é atividade — "estou vivendo uma fase
// de adaptação" é prosa, mas "estou praticando musculação" é o interesse
// mais atual que existe
const LISTA_PROSA_ESTADO =
  /^est(?:ou|ava|amos)(?!\p{L})\s+(?!(?:praticando|fazendo|aprendendo|jogando|tocando|estudando|treinando|começando)(?!\p{L}))/iu;
// "estou praticando X" -> "X" — gerúndio de atividade é invólucro
const LISTA_GERUNDIO =
  /^(?:estou|estava|estamos|ando|venho)\s+(?:praticando|fazendo|aprendendo|jogando|tocando|estudando|treinando|começando)(?!\p{L})\s*/iu;
// pedaço que sobrou só como sequência de verbos de atividade com conector
// ("praticar e assistir" é continuação de "gosto de praticar e assistir X"
// — o objeto ficou noutro pedaço). Verbo nu NÃO cai: "ler" é interesse.
const LISTA_SO_VERBOS =
  /^(?:praticar|assistir|jogar|fazer|ver|acompanhar|ouvir|ler|estudar)(?:\s*(?:e|ou|,|&)\s*(?:praticar|assistir|jogar|fazer|ver|acompanhar|ouvir|ler|estudar))+\.?$/i;
/** "Gosto de X", "pratico X" — o interesse é o objeto; o verbo de 1ª pessoa
 *  é invólucro de formulário. Só verbos seguros (sem "sou"/"tenho": "sou
 *  viciado" viraria "viciado" e mente). Inclui pretérito ("eu adorava
 *  criar poesia" -> "criar poesia"). As fronteiras são (?!\p{L}) porque
 *  \b é ASCII-only e fura depois de "á"/"ó"; a da cauda impede que "a"
 *  morda "aprender". */
const LISTA_VERBO =
  /^(?:eu\s+)?(?:gosto|adoro|amo|curto|pratico|jogo|faço|adorava|amava|gostava|curtia|praticava|jogava|fazia)(?!\p{L})(?:\s+(?:de|do|da|dos|das|em|no|na|com|o|a|os|as|um|uma|muito|bastante|somente|apenas|só|também)(?!\p{L}))*\s*/iu;
/** Verbo de gosto no MEIO da frase — "nas minhas horas vagas gosto muito de
 *  pintar" -> "pintar"; "as coisas que mais gosto são ouvir música" ->
 *  "ouvir música". O lazy `.*?` para no primeiro verbo e a cauda exige
 *  preposição/cópula depois dele — "a comida que gosto" (verbo no fim) não
 *  casa e fica intacto. */
const LISTA_VERBO_MEIO =
  /^.*?\b(?:gosto|adoro|amo|curto|gostava|adorava|amava|curtia)\s+(?:(?:muito|bastante)\s+)?(?:de|do|da|dos|das|são|é)\s+/i;

function limpaItemLista(x: string): string {
  let v = x
    .trim()
    .replace(/^[-–—•*·]\s+/, "")
    .replace(/^\d{1,2}[.)]\s*/, "")
    .replace(/\([^)]*\)/g, " ")
    .trim();
  // parêntese sem par (o split protege o par balanceado; texto cortado na
  // origem pode chegar com "(" aberto ou ")" solto) — some só o char
  if (!v.includes("(")) v = v.replace(/\)/g, " ");
  if (!v.includes(")")) v = v.replace(/\(/g, " ");
  v = v.trim();
  // "Música: sou baterista" / "Leitura – especialmente livros" -> "Música"
  const rotulo = /^(.{1,28}?)\s*[:–—]\s+\S/.exec(v);
  if (rotulo && rotulo[1].trim().split(/\s+/).length <= 3) v = rotulo[1].trim();
  return v
    // conjunção de abertura antes do verbo: "mas adoro vôlei" precisa chegar
    // no strip de verbo como "adoro vôlei" pra render só "vôlei"
    .replace(/^(?:(?:e|ou|sim|mas|porém|então|contudo|todavia)[\s!,.;]+)+/i, "")
    // advérbio ANTES do verbo: "só pratico natação" precisa virar "pratico
    // natação" pro strip de verbo render "natação" ("lá eu faço" idem)
    .replace(LISTA_ADVERBIO, "")
    .replace(LISTA_VERBO, "")
    .replace(LISTA_VERBO_MEIO, "")
    .replace(LISTA_GERUNDIO, "")
    // infinitivo de ação puro é invólucro: "fazer yoga" == "yoga" (dedupa),
    // "jogar basket" == "basket". Verbos de assistir/ler ficam — a
    // distinção ver×fazer é honesta pro matching
    .replace(/^(?:fazer|praticar|jogar)(?!\p{L})\s+/iu, "")
    .replace(/^(?:(?:e|ou)[\s!,.;]+)+/i, "")
    // "de fotografar" é continuação de "gosto de X" de um item anterior —
    // a preposição sozinha não é o interesse; idem artigo solto ("a leitura",
    // "o João Gomes" -> "leitura", "João Gomes")
    .replace(/^(?:de|do|da|dos|das|em|no|na|com|o|a|os|as)\s+/i, "")
    .replace(/\s+(?:e|ou)$/i, "")
    // oração subordinada pendurada não é parte do interesse:
    // "handball quando estava na escola" -> "handball"
    .replace(/\s+(?:quando|enquanto|porque|pois|embora|desde|apesar\s+de)\s+.+$/i, "")
    .replace(/[.,;:!?–—-]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Split de linha solta — separa em ; | & , " / " e sentença terminada
 *  ("texto. Maiúscula" / "texto! Maiúscula"). Consciência de parênteses:
 *  "(RPG, tabuleiro, cartas)" é UM item — vírgula dentro de ( ) não corta. */
function splitListaLinha(linha: string): string[] {
  const out: string[] = [];
  let cur = "";
  let depth = 0;
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0) {
      if (";|&,".includes(ch)) {
        out.push(cur);
        cur = "";
        continue;
      }
      if (
        ch === "/" &&
        /\s/.test(linha[i - 1] ?? "") &&
        /\s/.test(linha[i + 1] ?? "")
      ) {
        out.push(cur);
        cur = "";
        continue;
      }
      if ((ch === "." || ch === "!" || ch === "?") && depth === 0) {
        const proximo = linha.slice(i + 1).replace(/^\s+/, "").charAt(0);
        if (/[\p{Lu}]/u.test(proximo)) {
          out.push(cur);
          cur = "";
          continue;
        }
      }
    }
    cur += ch;
  }
  out.push(cur);
  return out;
}

export function normLista(s: string): string[] {
  const linhas = s
    .replace(/\r/g, "\n")
    // "relações humanas)2. Arte" — numeração sem quebra vira quebra; o
    // lookbehind não morde "2.5" nem "13.709" (dígito/ponto antes)
    .replace(/(?<![\d.])(\d{1,2}[.)])(?=\s*\S)/g, "\n$1")
    .split("\n");

  const itens: string[] = [];
  for (const linha of linhas) {
    const numerada = /^\s*(?:\d{1,2}[.)]|[-–—•*·])\s+\S/.test(linha);
    const pedacos = numerada
      ? linha.split(/[;|&]/)
      : splitListaLinha(linha);
    for (const ped of pedacos) {
      // a negação decide no pedaço cru: tira só conjunções de continuação
      // antes do teste — "mas não gosto" tem que bater no "não", não virar
      // "gosto" (strip de negação como prefixo mentiria)
      const cru = ped
        .trim()
        .replace(/^(?:(?:e|ou|sim|mas|porém|então|contudo|todavia)[\s!,.;]+)+/i, "");
      if (!cru || LISTA_PROSA_INICIO.test(cru) || LISTA_PROSA_ESTADO.test(cru))
        continue;
      const v = limpaItemLista(ped);
      if (
        !v ||
        LISTA_CONECTOR.test(v) ||
        LISTA_PROSA_INICIO.test(v) ||
        LISTA_PROSA_ESTADO.test(v) ||
        LISTA_SO_VERBOS.test(v)
      )
        continue;
      itens.push(capitalizaItemLista(v));
    }
  }

  const vistos = new Set<string>();
  return itens.filter((i) => {
    const k = i.toLowerCase();
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** Caixa do badge: GRITADO (≥4 letras, sem minúscula) vira title case;
 *  inicial minúscula sobe ("fazer cursos de Teatro" -> "Fazer …"); sigla
 *  curta ("RPG", "F1") e misto sem letra minúscula inicial ficam. */
export function capitalizaItemLista(v: string): string {
  const letras = v.replace(/\P{L}/gu, "");
  if (letras.length >= 4 && v === v.toUpperCase()) return nomeProprio(v);
  if (/^\p{Ll}/u.test(v)) return v.charAt(0).toUpperCase() + v.slice(1);
  return v;
}

/** Fuzzy → enum — os mapas moram na lib (REALIZA-118); estes wrappers
 *  mantêm a assinatura Enum|null dos callers antigos. */
export function mapGenero(s: string): Genero | null {
  return normalizaGenero(s).valor;
}

export function mapPrefGenero(s: string): PrefGeneroPar | null {
  return normalizaPrefGenero(s).valor;
}

export function mapEscolaridade(s: string): Escolaridade | null {
  return normalizaEscolaridade(s).valor;
}

// ---------- intake real (0054) ----------

/** Autodeclaração de cor/raça -> vocabulário do CHECK. Campo de texto livre
 *  no form (gente coloca sobrenome, resposta torta) — não reconhecido vira
 *  null e o valor cru fica preservado no form_bruto, nunca derruba a linha. */
export function mapCorRaca(s: string): CorRaca | null {
  return normalizaCorRaca(s).valor;
}

/** LinkedIn -> URL http(s) (CHECK profiles_linkedin_http). Sem scheme ganha
 *  https://; o que não virar URL com domínio volta null — texto solto
 *  ("não tenho") não derruba a linha, fica só no form_bruto. */
export function normLinkedin(s: string): string | null {
  return normalizaUrl(s).valor;
}

/** Campo de documento/endereço corrompido pela planilha: notação científica
 *  ("2.2849975893E10" -> "22849975893") e float de número de casa ("207.0"
 *  -> "207"). Texto misto ("4075010-8 /SEDS/AL") passa intacto — órgão
 *  emissor junto do RG é informação, não ruído. */
function numDoc(s: string): string {
  const v = s.trim();
  if (/^\d+(\.\d+)?[eE]\+?\d+$/.test(v)) return Number(v).toFixed(0);
  const m = /^(\d+)\.0+$/.exec(v);
  return m ? m[1] : v;
}

/** Papel que declara "sem papel na plataforma" (cadastro Brasil Participativo
 *  importado como registro, não como usuário) — role null, não linha pulada. */
export function papelNulo(s: string): boolean {
  return /^(nenhum|sem papel|voluntari[oa]s?|cadastro)$/i.test(semAcento(s));
}

// ---------- dados civis (0046) ----------

/** Colunas civis da linha → jsonb pra dados_civis / responsavel. `prefix`
 *  "" lê o bloco da própria pessoa, "resp_" o do responsável. `fixos`
 *  injeta o que a ficha já tem (nome/nascimento/cidade/UF) — a planilha só
 *  precisa trazer documento e endereço. Tudo vazio → null (não grava
 *  esqueleto); CPF de planilha não é validado aqui — o termo exige de
 *  novo na hora de assinar, e bloquear a linha inteira por um campo
 *  opcional perderia o cadastro. */
export function civisImportado(
  l: LinhaImportada,
  prefix: "" | "resp_" = "",
  fixos: Partial<Pick<DadosCivis, "nome_civil" | "data_nascimento">> & {
    cidade?: string;
    uf?: string | null;
  } = {}
): DadosCivis | null {
  const g = (k: string) =>
    normNome(String(l[`${prefix}${k}` as keyof LinhaImportada] ?? ""));
  const vazio = (s: string) => s || null;
  const dados: DadosCivis = {
    nome_civil: vazio(fixos.nome_civil ?? "") ?? vazio(nomeProprio(g("nome"))),
    rg: vazio(numDoc(g("rg"))),
    cpf: vazio(numDoc(g("cpf")).replace(/\D/g, "")),
    data_nascimento: fixos.data_nascimento ?? normData(g("nascimento")),
    endereco: {
      logradouro: vazio(nomeProprio(g("logradouro"))),
      numero: vazio(numDoc(g("numero"))),
      complemento: g("complemento") || null,
      bairro: vazio(nomeProprio(g("bairro"))),
      cidade: vazio(fixos.cidade ?? "") ?? vazio(nomeProprio(g("cidade"))),
      uf: vazio(fixos.uf ?? "") ?? normUf(g("uf")),
      cep: vazio(numDoc(g("cep")).replace(/\D/g, "")),
    },
  };
  const temAlgo =
    dados.rg ||
    dados.cpf ||
    dados.endereco.logradouro ||
    dados.endereco.bairro ||
    dados.endereco.cep ||
    dados.endereco.numero ||
    (!fixos.nome_civil && dados.nome_civil);
  return temAlgo ? dados : null;
}

/** Mesma validação da ficha, mas sobre uma linha da planilha — valor bruto
 *  preenchido e irreconhecível devolve motivo pra pular a linha (em vez de
 *  gravar null ou estourar no CHECK do insert em lote). Vive aqui (e não em
 *  actions.ts) porque o script de import real (scripts/importar-intake.ts)
 *  roda fora do Next e precisa montar o mesmo registro. */
export function fichaLinha(
  l: LinhaImportada,
  de: "pessoa" | "mentorado"
): Record<string, unknown> | { error: string } {
  const out: Record<string, unknown> = {};
  const texto = (campo: keyof LinhaImportada, col: string, max: number, rotulo: string) => {
    const v = normNome(String(l[campo] ?? ""));
    if (v.length > max) return `${rotulo} passa de ${max} caracteres`;
    out[col] = v || null;
    return null;
  };
  const specs: [keyof LinhaImportada, string, number, string][] = [
    ["nome_social", "nome_social", 150, "nome social"],
    ["cidade", "cidade", 100, "cidade"],
    ["origem", "origem", 300, "origem"],
    ["motivacao", "motivacao", 2000, "motivação"],
    ...(de === "pessoa"
      ? [["cargo", "cargo", 120, "cargo"], ["empresa", "empresa", 150, "empresa"]] as [keyof LinhaImportada, string, number, string][]
      : [["objetivos", "objetivos", 2000, "objetivos"]] as [keyof LinhaImportada, string, number, string][]),
  ];
  for (const [campo, col, max, rotulo] of specs) {
    const erro = texto(campo, col, max, rotulo);
    if (erro) return { error: erro };
  }

  // REALIZA-224 — guarda final: mesmo vindo por caminho que não passou pelo
  // normalizaLinha (script de import antigo, chamada direta), resposta de
  // outra pergunta em nome social não é gravada.
  if (typeof out.nome_social === "string") {
    const ns = normalizaNomeSocial(out.nome_social);
    if (ns.valor === null) out.nome_social = null;
  }

  const nasc = normData(String(l.data_nascimento ?? ""));
  if (String(l.data_nascimento ?? "").trim() && !nasc)
    return { error: "data de nascimento inválida (use dd/mm/aaaa)" };
  out.data_nascimento = nasc;

  const genero = mapGenero(String(l.genero ?? ""));
  if (String(l.genero ?? "").trim() && !genero) return { error: "gênero não reconhecido" };
  out.genero = genero;

  const uf = normUf(String(l.uf ?? ""));
  if (String(l.uf ?? "").trim() && (!uf || !(UFS as readonly string[]).includes(uf)))
    return { error: "UF inválida (use a sigla, ex.: SP)" };
  out.uf = uf;

  const interesses = normLista(String(l.interesses ?? ""));
  if (interesses.length > MAX_INTERESSES) return { error: `mais de ${MAX_INTERESSES} interesses` };
  if (interesses.some((t) => t.length > INTERESSE_MAX_CHARS))
    return { error: `interesse com mais de ${INTERESSE_MAX_CHARS} caracteres` };
  out.interesses = interesses;

  const pref = mapPrefGenero(String(l.pref_genero_par ?? ""));
  if (String(l.pref_genero_par ?? "").trim() && !pref)
    return { error: "preferência de gênero do par não reconhecida" };
  out.pref_genero_par = pref;

  // cor/raça é texto livre no form de intake — irreconhecível vira null
  // (o cru fica preservado no form_bruto), não derruba a linha
  out.cor_raca = mapCorRaca(String(l.cor_raca ?? ""));

  // payload integral do form (0054) — objeto JSON, teto de 32 KB
  const fb = String(l.form_bruto ?? "").trim();
  if (fb) {
    if (fb.length > 32_768) return { error: "form_bruto passa de 32 KB" };
    try {
      const obj: unknown = JSON.parse(fb);
      if (!obj || typeof obj !== "object" || Array.isArray(obj))
        return { error: "form_bruto deve ser um objeto JSON" };
      out.form_bruto = obj;
    } catch {
      return { error: "form_bruto não é JSON válido" };
    }
  }

  if (de === "pessoa") {
    // linkedin/bio são colunas de profiles (0030); texto que não vira URL
    // e cor/raça torta não derrubam a linha — o cru fica no form_bruto
    out.linkedin = normLinkedin(String(l.linkedin ?? ""));
    const bio = String(l.bio ?? "").trim();
    if (bio.length > 1000) return { error: "bio passa de 1.000 caracteres" };
    out.bio = bio || null;
    const lgpd = String(l.consent_lgpd_em ?? "").trim();
    if (lgpd) {
      const t = new Date(lgpd);
      out.consent_lgpd_em = isNaN(t.getTime()) ? null : t.toISOString();
    }
  }

  if (de === "mentorado") {
    const esc = mapEscolaridade(String(l.escolaridade ?? ""));
    if (String(l.escolaridade ?? "").trim() && !esc)
      return { error: "escolaridade não reconhecida" };
    out.escolaridade = esc;

    // grade semanal do jovem (0038) — JSON {"dias":[],"periodos":[]}
    const disp = parseDisponibilidade(String(l.disponibilidade ?? ""));
    if (disp && "error" in disp) return { error: disp.error };
    out.disponibilidade = disp;

    // currículo do matching (0081): link Drive normalizado — o que não vira
    // URL some daqui mas fica no form_bruto; confidencial (coord + aux)
    out.curriculo_url = normLinkExterno(String(l.curriculo ?? ""));

    const resp = civisImportado(l, "resp_");
    const parentesco = capitalizar(String(l.resp_parentesco ?? ""));
    if (resp) out.responsavel = { ...resp, parentesco: parentesco || null };
  }

  // dados civis (0046) — as colunas de documento/endereço viram o jsonb que
  // preenche os termos; nome/nascimento/cidade/UF vêm da própria ficha
  const civis = civisImportado(l, "", {
    nome_civil: nomeProprio(l.nome),
    data_nascimento: out.data_nascimento as string | null,
    cidade: (out.cidade as string | null) ?? "",
    uf: (out.uf as string | null) ?? "",
  });
  if (civis) out.dados_civis = civis;

  return out;
}

// ---------- normalização da linha inteira (REALIZA-118) ----------

/** Um ajuste feito pela normalização na linha — o "de → para" que a
 *  prévia do import mostra por campo. `revisar` sinaliza resgate ambíguo
 *  (a lib marcou `aviso`) ou valor descartado por ilegível — flag em
 *  amber pedindo conferência humana, nunca rejeição automática. */
export type DiffNormalizacao = {
  /** coluna da linha — casa o diff com a célula da tabela da prévia */
  campo: keyof LinhaImportada;
  /** rótulo amigável do campo no diff */
  label: string;
  /** valor bruto da planilha */
  de: string;
  /** valor gravado ("" quando o campo foi descartado por ilegível) */
  para: string;
  /** true = conferir antes de importar (resgate ambíguo ou descarte) */
  revisar: boolean;
  /** motivo — o `aviso` da lib ou o descarte padrão */
  aviso: string | null;
};

/** Normalização agressiva por linha: e-mail, WhatsApp, LinkedIn, datas e
 *  enums passam pela lib; o que vira valor gravável entra na `linha` de
 *  saída, o que não vira sai vazio — e TUDO que mudou vira um Diff pra
 *  prévia mostrar. A linha nunca morre aqui: campo obrigatório que esvaziou
 *  (e-mail da equipe) é o linhaValida/fichaLinha que reprova, na mesma
 *  régua de "rejeitar só o impossível".
 *
 *  Idempotente: normalizar a saída de novo não gera diff novo — o dialog
 *  manda a linha já normalizada e a action re-normaliza sem custo. */
export function normalizaLinha(l: LinhaImportada): {
  linha: LinhaImportada;
  diffs: DiffNormalizacao[];
} {
  const linha = { ...l };
  const diffs: DiffNormalizacao[] = [];

  const aplica = (
    campo: keyof LinhaImportada,
    label: string,
    r: NormResult<string>,
    opts?: {
      /** quando o normalizador distingue "vazio de propósito" (URL: "não
       *  tenho" → null/mudou/sem aviso), esse descarte não pede revisão —
       *  é resposta legítima, não sujeira. Nos demais campos null em célula
       *  preenchida é sempre suspeito. */
      descartaSemFlag?: boolean;
      /** motivo do flag quando o campo foi descartado por ilegível */
      falha?: string;
    }
  ) => {
    const de = String(l[campo] ?? "").trim();
    if (!de) return; // vazio não é sujeira nem diff
    const para = r.valor ?? "";
    if (para === de) return; // já veio limpo — nada a auditar
    const descarteIntencional =
      r.valor === null && !!opts?.descartaSemFlag && r.mudou && !r.aviso;
    const revisar = r.valor === null ? !descarteIntencional : !!r.aviso;
    diffs.push({
      campo,
      label,
      de,
      para,
      revisar,
      aviso:
        r.aviso ??
        (r.valor === null && revisar
          ? (opts?.falha ?? "não reconhecido: descartado")
          : null),
    });
    linha[campo] = para;
  };

  aplica("nome", "nome", normalizaTexto(l.nome));
  // nome social é opcional e responde pergunta errada com frequência
  // (REALIZA-224) — pronome, negativa ou rótulo viram null + flag, nunca
  // nome de gente na jornada
  aplica("nome_social", "nome social", normalizaNomeSocial(l.nome_social));

  aplica("email", "e-mail", normalizaEmail(l.email));
  aplica("whatsapp", "WhatsApp", normalizaTelefone(l.whatsapp));
  aplica("linkedin", "LinkedIn", normalizaUrl(l.linkedin), {
    descartaSemFlag: true,
  });
  aplica("curriculo", "currículo", normalizaUrl(l.curriculo), {
    descartaSemFlag: true,
  });
  aplica("data_nascimento", "nascimento", normalizaData(l.data_nascimento));
  aplica(
    "resp_nascimento",
    "nascimento do responsável",
    normalizaData(l.resp_nascimento)
  );

  // enums do matching — irreconhecível esvazia + flag em vez de derrubar a
  // linha (o fichaLinha antigo reprovava genero/UF/escolaridade/pref sujos)
  aplica("genero", "gênero", normalizaGenero(l.genero));
  aplica("cor_raca", "cor/raça", normalizaCorRaca(l.cor_raca));
  aplica("escolaridade", "escolaridade", normalizaEscolaridade(l.escolaridade));
  aplica("pref_genero_par", "pref. de gênero do par", normalizaPrefGenero(l.pref_genero_par));

  const uf = normUf(l.uf);
  const ufOk = uf && (UFS as readonly string[]).includes(uf) ? uf : null;
  aplica(
    "uf",
    "UF",
    { valor: ufOk, mudou: ufOk !== String(l.uf ?? "").trim() },
    { falha: "UF não reconhecida: descartada" }
  );

  return { linha, diffs };
}
