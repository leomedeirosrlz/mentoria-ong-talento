import { createHash } from "node:crypto";

// Snapshots civis fictícios do seed demo. O seed roda fora do app e não pode
// importar TS de src/, então o shape aqui espelha DadosCivis/DadosAutorizacao.
const hex = (seed, salt) =>
  createHash("sha256").update(`${salt}:${seed}`).digest("hex");

const inteiro = (seed, salt) => parseInt(hex(seed, salt).slice(0, 8), 16);

const digitos = (seed, len, salt) => {
  let out = "";
  for (const ch of hex(seed, salt)) {
    out += String(parseInt(ch, 16) % 10);
    if (out.length === len) return out;
  }
  return out;
};

// CPF de mentira, mas com dígitos verificadores consistentes: documentos
// seedados passam por máscaras/validações sem parecerem uma sequência fixa.
function cpfDemo(seed) {
  const base = digitos(seed, 9, "cpf-base").split("").map(Number);
  if (base.every((d) => d === base[0])) base[8] = (base[8] + 1) % 10;
  const dv = (nums, pesoInicial) => {
    const soma = nums.reduce((acc, n, i) => acc + n * (pesoInicial - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = dv(base, 10);
  const d2 = dv([...base, d1], 11);
  return [...base, d1, d2].join("");
}

function rgDemo(seed) {
  const d = digitos(seed, 8, "rg");
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}-${digitos(seed, 1, "rg-dv")}`;
}

function dataAdultaDemo(seed) {
  const ano = 1968 + (inteiro(seed, "ano") % 28);
  const mes = 1 + (inteiro(seed, "mes") % 12);
  const dia = 1 + (inteiro(seed, "dia") % 28);
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function enderecoDemo(seed) {
  const ruas = ["Rua das Palmeiras", "Avenida Central", "Rua do Comércio", "Travessa da Praça"];
  const bairros = ["Vila Esperança", "Jardim Brasil", "Centro", "Santa Luzia"];
  const rua = ruas[inteiro(seed, "rua") % ruas.length];
  const bairro = bairros[inteiro(seed, "bairro") % bairros.length];
  return {
    logradouro: rua,
    numero: String(40 + (inteiro(seed, "numero") % 860)),
    complemento: null,
    bairro,
    cidade: "São Paulo",
    uf: "SP",
    cep: `01${digitos(seed, 6, "cep")}`,
  };
}

/** DadosCivis fictícios completos e determinísticos para documentos do seed.
 * @param {string} nome
 * @param {string | null} [dataNascimento]
 */
export function snapshotTermoDemo(nome, dataNascimento = null) {
  return {
    nome_civil: nome,
    rg: rgDemo(nome),
    cpf: cpfDemo(nome),
    data_nascimento: dataNascimento ?? dataAdultaDemo(nome),
    endereco: enderecoDemo(nome),
  };
}

/** DadosAutorizacao fictício: o responsável é adulto e o parentesco vem do cadastro.
 * @param {string} mentoradoNome
 * @param {string} responsavelNome
 * @param {string} parentesco
 */
export function snapshotAutorizacaoDemo(mentoradoNome, responsavelNome, parentesco) {
  return {
    mentorado_nome: mentoradoNome,
    responsavel: {
      ...snapshotTermoDemo(responsavelNome),
      parentesco,
    },
  };
}
