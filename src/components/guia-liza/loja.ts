"use client";

// Estado compartilhado do guia, fora do React: a página declara os fatos
// antes de o motor (lazy) montar, e a bolha da Liza só precisa saber se há
// outra Liza falando. Não importa o motor, pra não haver ciclo nem peso.

import { useSyncExternalStore } from "react";
import { trackProduto } from "@/components/produto-telemetry";
import {
  chaveMemoria,
  chaveVisto,
  CHAVE_SEM_AUTO,
  criarRastroGuia,
  ehGuiaInicio,
  gravarMemoriaGuia,
  lerMemoriaGuia,
  type FatosGuia,
  type GuiaId,
  type MemoriaGuia,
  type MetaGuia,
  type OrigemGuia,
  type RastroGuia,
} from "@/lib/guia-liza";

export type Contexto = { pessoa: string; demo: boolean };
export type Chegada = { guia: GuiaId; fatos: FatosGuia };
export type Candidato = {
  guia: GuiaId;
  /** pedido por `?guia=` */
  forcado: boolean;
  pathname: string;
  n: number;
};

type Estado = {
  contexto: Contexto | null;
  chegada: Chegada | null;
  /** falas pedidas por `?guia=`: aparecem mesmo já vistas */
  armadas: readonly GuiaId[];
  /** falas armadas que a pessoa já leu ("registrar:2") */
  lidas: readonly string[];
  /** guia de página na fila do motor */
  candidato: Candidato | null;
  /** quantas Lizas do guia estão falando agora */
  falando: number;
  /** muda a cada escrita na memória */
  versao: number;
};

let estado: Estado = {
  contexto: null,
  chegada: null,
  armadas: [],
  lidas: [],
  candidato: null,
  falando: 0,
  versao: 0,
};
const ouvintes = new Set<() => void>();

function mudar(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((f) => f());
}

const assinar = (f: () => void) => {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
};

const ESTADO_SERVIDOR = estado;
export const lerEstado = () => estado;
export const useLoja = () =>
  useSyncExternalStore(assinar, lerEstado, () => ESTADO_SERVIDOR);
export const useGuiaAberto = () =>
  useSyncExternalStore(
    assinar,
    // o candidato conta: a bolha não pode falar enquanto o motor baixa e
    // espera os alvos
    () => estado.falando > 0 || estado.candidato !== null,
    () => false
  );

export function definirContexto(contexto: Contexto) {
  mudar({ contexto });
}

export function declararChegada(chegada: Chegada) {
  mudar({ chegada });
  return () => {
    if (estado.chegada === chegada) mudar({ chegada: null });
  };
}

export function armar(guia: GuiaId) {
  mudar({
    armadas: [...estado.armadas.filter((g) => g !== guia), guia],
    lidas: estado.lidas.filter((c) => !c.startsWith(`${guia}:`)),
  });
}

export function desarmar(guia: GuiaId) {
  if (estado.armadas.includes(guia))
    mudar({ armadas: estado.armadas.filter((g) => g !== guia) });
}

/** "Entendi" numa fala: não volta, nem pedida por `?guia=`. */
export function dispensarFala(guia: GuiaId, parada: string) {
  mudar({ lidas: [...estado.lidas, `${guia}:${parada}`] });
  marcarVisto(guia, parada);
}

// ---------- medição ----------

// a RPC só aceita ações de uma lista fechada: "dialog" é a que serve
const emitir = (meta: MetaGuia) => trackProduto("dialog", meta, "guia_liza");

export const novoRastro = (
  guia: GuiaId,
  passos: readonly string[],
  origem: OrigemGuia
) => criarRastroGuia({ guia, passos, origem, emitir });

/** falas na tela: a ação feita no formulário conclui a abertura delas */
const falas = new Set<{ guia: GuiaId; rastro: RastroGuia }>();
export function acompanharFala(guia: GuiaId, rastro: RastroGuia) {
  const item = { guia, rastro };
  falas.add(item);
  return () => {
    falas.delete(item);
  };
}

// o guia de página acaba por vários caminhos (Pular, Esc, troca de rota,
// outro pedido): todos passam por aqui
let daPagina: { n: number; rastro: RastroGuia } | null = null;
export function acompanharPagina(n: number, rastro: RastroGuia) {
  daPagina = { n, rastro };
}
function soltarPagina() {
  daPagina?.rastro.pular();
  daPagina = null;
}

let pedidos = 0;
export function propor(c: Omit<Candidato, "n">) {
  soltarPagina();
  mudar({ candidato: { ...c, n: ++pedidos } });
}
export function encerrarCandidato(n: number) {
  if (daPagina?.n === n) soltarPagina();
  if (estado.candidato?.n === n) mudar({ candidato: null });
}

export function contarFala() {
  mudar({ falando: estado.falando + 1 });
  return () => mudar({ falando: Math.max(0, estado.falando - 1) });
}

// ---------- storage ----------

// storage bloqueado: a memória vale enquanto a página viver
const reserva = new Map<string, string>();

// na demo a memória é da aba
const armazem = (demo: boolean) => (demo ? sessionStorage : localStorage);

export function lerMemoriaDe({ pessoa, demo }: Contexto): MemoriaGuia {
  const chave = chaveMemoria(pessoa);
  let bruto: string | null = null;
  try {
    bruto = armazem(demo).getItem(chave);
  } catch {}
  return lerMemoriaGuia(bruto ?? reserva.get(chave));
}

function escrever(ctx: Contexto, muda: (m: MemoriaGuia) => MemoriaGuia) {
  const chave = chaveMemoria(ctx.pessoa);
  const texto = gravarMemoriaGuia(muda(lerMemoriaDe(ctx)));
  reserva.set(chave, texto);
  try {
    armazem(ctx.demo).setItem(chave, texto);
  } catch {}
  mudar({ versao: estado.versao + 1 });
}

export function marcarVisto(guia: GuiaId, parada?: string) {
  const ctx = estado.contexto;
  if (!ctx) return;
  const visto = chaveVisto(guia, parada);
  escrever(ctx, (m) => ({
    ...m,
    pendente: ehGuiaInicio(guia) ? false : m.pendente,
    vistos: m.vistos.includes(visto) ? m.vistos : [...m.vistos, visto],
  }));
}

/** Chame no sucesso da ação (agendou, registrou, pediu apoio, abriu
 *  horário): a fala some e não volta. */
export function marcarAcaoFeita(guia: GuiaId) {
  // antes de desarmar: a fala some e o fim dela viraria "pulou"
  falas.forEach((f) => f.guia === guia && f.rastro.concluir());
  desarmar(guia);
  const ctx = estado.contexto;
  if (!ctx) return;
  escrever(ctx, (m) =>
    m.feitos.includes(guia) ? m : { ...m, feitos: [...m.feitos, guia] }
  );
}

/** Fim do wizard: o `inicio` abre na próxima home. Recebe a pessoa porque o
 *  wizard substitui o shell e o host do guia ainda não montou. */
export function deixarInicioPendente(pessoa: string, demo = false) {
  escrever({ pessoa, demo }, (m) => ({
    ...m,
    pendente: true,
    vistos: m.vistos.filter((v) => !ehGuiaInicio(v)),
  }));
}

const CHAVE_PAGINA = "guia-liza:pagina";
let paginaNestaCarga = false;

/** Só um guia de página por sessão. */
export function paginaJaMostrada() {
  try {
    return sessionStorage.getItem(CHAVE_PAGINA) === "1";
  } catch {
    return paginaNestaCarga;
  }
}

export function registrarPaginaMostrada() {
  paginaNestaCarga = true;
  try {
    sessionStorage.setItem(CHAVE_PAGINA, "1");
  } catch {}
}

export function semAuto() {
  try {
    return localStorage.getItem(CHAVE_SEM_AUTO) === "1";
  } catch {
    return false;
  }
}
