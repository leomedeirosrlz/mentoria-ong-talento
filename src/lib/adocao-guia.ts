// "O guia da Liza está ajudando?": agregação pura dos eventos que o guia
// emite (acao "dialog", superficie "guia_liza"). Só contagem de pessoas
// distintas: nenhum nome ou id sai daqui.

import { GUIAS, GUIA_IDS, ehGuiaId, type GuiaId } from "@/lib/guia-liza";
import { SUPERFICIE_GUIA, type EventoCru } from "@/lib/adocao";

// quem vê vai no nome: há telas "iniciais" de três públicos diferentes.
// Guia ou parada sem rótulo cai no nome cru (o teste cobre as atuais)
export const ROTULO_GUIA: Record<string, string> = {
  inicio: "Mentor: tela inicial",
  dupla: "Mentor: tela da dupla",
  agendar: "Mentor: agendar encontro",
  registrar: "Mentor: registrar encontro",
  apoio: "Mentor: pedir apoio",
  horarios: "Especialista: abrir horários",
  "jovem-inicio": "Jovem: tela inicial",
  "jovem-agenda": "Jovem: agenda",
  "jovem-agendar": "Jovem: marcar encontro",
  "jovem-avaliar": "Jovem: avaliar encontro",
  "jovem-ajuda": "Jovem: pedir ajuda",
  "equipe-inicio": "Equipe: tela inicial",
  "equipe-dupla": "Equipe: abrir uma dupla",
  "equipe-apoio": "Equipe: responder apoio",
};

const ONDE_REVER = { ajuda: "onde rever (Ajuda)", menu: "onde rever (Menu)" };

export const ROTULO_PASSO: Record<string, Record<string, string>> = {
  inicio: {
    semana: "o quadro da semana",
    vazio: "o aviso de boas-vindas",
    "abrir-dupla": "o botão de abrir a dupla",
    chamados: "o pedido de apoio",
    ...ONDE_REVER,
  },
  dupla: {
    acao: "o botão do próximo passo",
    apoio: "o pedido de apoio",
    abas: "as abas da dupla",
  },
  agendar: { porta: "o botão de agendar", "1": "a escolha do dia e horário" },
  registrar: {
    porta: "o botão de registrar",
    "1": "como foi o encontro",
    "2": "o que fizeram",
    "3": "os combinados",
  },
  apoio: { porta: "o botão de pedir apoio", "1": "o formulário de apoio" },
  horarios: { "1": "a escolha dos dias e horários" },
  "jovem-inicio": {
    proximo: "o quadro do próximo encontro",
    "sem-dupla": "o aviso de boas-vindas",
    fazer: "o que está esperando resposta",
    apoio: "o pedido de ajuda",
    ...ONDE_REVER,
  },
  "jovem-agenda": {
    marcar: "marcar encontro",
    remarcar: "remarcar encontro",
    fazer: "o que está esperando resposta",
  },
  "jovem-agendar": {
    porta: "o botão de marcar",
    "1": "a escolha do dia e hora",
  },
  "jovem-avaliar": { porta: "o botão Avaliar", "1": "a avaliação" },
  "jovem-ajuda": { porta: "o botão de ajuda", "1": "o pedido de ajuda" },
  "equipe-inicio": {
    precisa: "a lista do dia",
    vazio: "o aviso de lista vazia",
    ficha: "abrir a ficha",
    ...ONDE_REVER,
  },
  "equipe-dupla": { ficha: "o toque na dupla" },
  "equipe-apoio": { apoio: "o toque no pedido de apoio" },
};

export type SaidaGuia = { passo: string; rotulo: string; pessoas: number };

export type ResumoGuia = {
  guia: GuiaId;
  rotulo: string;
  abriram: number;
  /** abriram sozinho e pediram para ver podem ser a mesma pessoa */
  sozinho: number;
  pedido: number;
  terminaram: number;
  /** passos onde mais gente parou sem terminar (empate lista todos);
   *  vazio em guia de um passo só */
  saida: SaidaGuia[];
};

const EVS = new Set(["abriu", "passo", "concluiu", "pulou"]);

type Pessoa = {
  abriu: boolean;
  sozinho: boolean;
  pedido: boolean;
  concluiu: boolean;
  passo: string | null;
  quando: string;
};

/** Uma linha por guia do app, inclusive os que ninguém abriu. O `meta` vem
 *  do navegador: o que não bate com o contrato é ignorado. */
export function resumoGuias(eventos: EventoCru[]): ResumoGuia[] {
  const porGuia = new Map<GuiaId, Map<string, Pessoa>>();
  for (const e of eventos) {
    if (e.superficie !== SUPERFICIE_GUIA || e.acao !== "dialog") continue;
    const guia = e.meta?.guia;
    const ev = e.meta?.ev;
    if (!ehGuiaId(guia) || typeof ev !== "string" || !EVS.has(ev)) continue;
    const pessoas = porGuia.get(guia) ?? new Map<string, Pessoa>();
    porGuia.set(guia, pessoas);
    const p = pessoas.get(e.profile_id) ?? {
      abriu: false,
      sozinho: false,
      pedido: false,
      concluiu: false,
      passo: null,
      quando: "",
    };
    pessoas.set(e.profile_id, p);
    if (ev === "abriu") {
      p.abriu = true;
      if (e.meta?.origem === "auto") p.sozinho = true;
      if (e.meta?.origem === "pedido") p.pedido = true;
    }
    // na "porta" o guia só aponta o botão que abre o formulário: tocar nele
    // não é ter visto a explicação
    if (ev === "concluiu" && e.meta?.passo !== "porta") p.concluiu = true;
    // pela chave, nunca por `n`: paradas sem alvo somem e o mesmo n vira
    // outro passo (Ajuda no computador, Menu no celular)
    const passo = e.meta?.passo;
    if (
      (typeof passo === "string" || typeof passo === "number") &&
      ev !== "concluiu" &&
      e.created_at >= p.quando
    ) {
      p.passo = String(passo);
      p.quando = e.created_at;
    }
  }

  return GUIA_IDS.map((guia) => {
    const abriram = [...(porGuia.get(guia)?.values() ?? [])].filter(
      (p) => p.abriu
    );
    const paradas = new Map<string, number>();
    if (GUIAS[guia].paradas.length > 1) {
      for (const p of abriram) {
        if (p.concluiu || p.passo == null) continue;
        paradas.set(p.passo, (paradas.get(p.passo) ?? 0) + 1);
      }
    }
    const maior = Math.max(0, ...paradas.values());
    return {
      guia,
      rotulo: ROTULO_GUIA[guia] ?? guia,
      abriram: abriram.length,
      sozinho: abriram.filter((p) => p.sozinho).length,
      pedido: abriram.filter((p) => p.pedido).length,
      terminaram: abriram.filter((p) => p.concluiu).length,
      saida: [...paradas]
        .filter(([, n]) => n === maior)
        .map(([passo, pessoas]) => ({
          passo,
          rotulo: ROTULO_PASSO[guia]?.[passo] ?? `passo ${passo.slice(0, 20)}`,
          pessoas,
        })),
    };
  }).sort((a, b) => b.abriram - a.abriram);
}
