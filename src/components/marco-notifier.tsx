"use client";

import { useEffect, useState } from "react";
import { CartaoConquista } from "@/components/conquistas/cartao-conquista";
import { Comemoracao } from "@/components/conquistas/comemoracao";
import { haJanelaAberta } from "@/components/conquistas/conquistas-novas";
import type { FestaNova } from "@/components/conquistas/novas";
import { consomeAcaoPropria } from "@/lib/acao-propria";
import {
  marcosEntre,
  progressoTrilha,
  type MarcoJornada,
} from "@/lib/ciclo";
import type { ConquistaPhosphor, RaridadeConquista } from "@/lib/conquistas";
import { demoAtivoClient } from "@/lib/demo/shared";

const ARTE_MARCO: Record<
  MarcoJornada,
  { icone: ConquistaPhosphor; forca: RaridadeConquista }
> = {
  primeiro: { icone: "flag", forca: "constancia" },
  metade: { icone: "medal", forca: "marco_grande" },
  reta_final: { icone: "flagCheckered", forca: "marco_grande" },
  completo: { icone: "trophy", forca: "lendaria" },
};

function textoMarco(marco: MarcoJornada, feitos: number, total: number, esp: boolean) {
  const [um, varios] = esp ? ["sessão", "sessões"] : ["encontro", "encontros"];
  switch (marco) {
    case "primeiro":
      return {
        titulo: esp ? "Primeira sessão realizada" : "Primeiro encontro realizado",
        descricao: "A jornada de vocês começou.",
      };
    case "metade":
      return {
        titulo: "Metade do caminho",
        descricao: `${progressoTrilha({ esp, feitos, total })}.`,
      };
    case "reta_final": {
      const faltam = total - feitos;
      return {
        titulo: "Reta final",
        descricao: faltam === 1
          ? `Falta só 1 ${um} pra fechar a jornada.`
          : `Faltam só ${faltam} ${varios} pra fechar a jornada.`,
      };
    }
    case "completo":
      return {
        titulo: "Jornada completa",
        descricao: `${progressoTrilha({ esp, feitos: total, total })} · jornada concluída.`,
      };
  }
}

// na demo, um cartão só na tela, mesmo com várias duplas
let donoDaDemo: string | null = null;
const DEMO_VISTA = "realiza:marco:demo-vista";

/** Comemora o marco quando `feitos` cruza um limiar. O baseline mora em
 *  localStorage (não em action): cobre registro retroativo, follow-up e
 *  correção feita pela coordenação — qualquer caminho que mude o número. Só o
 *  mais alto da leva; storage indisponível = silêncio. O maior visto nunca
 *  desce: correção que apaga um realizado não "des-atinge" o marco. */
export function MarcoNotifier({
  duplaId,
  feitos,
  total,
  sessao = false,
}: {
  duplaId: string;
  feitos: number;
  total: number;
  sessao?: boolean;
}) {
  const [festa, setFesta] = useState<FestaNova | null>(null);
  const [aberta, setAberta] = useState(false);

  useEffect(() => {
    if (total <= 0) return;
    const demo = demoAtivoClient();
    const chave = `realiza:marco:${duplaId}`;
    const t = window.setTimeout(() => {
      let visto = 0;
      let marco: MarcoJornada | undefined;
      try {
        if (demo) {
          if (sessionStorage.getItem(DEMO_VISTA)) return;
          if (donoDaDemo && donoDaDemo !== duplaId) return;
          marco = marcosEntre(0, feitos, total).at(-1);
          if (marco) donoDaDemo = duplaId;
        } else {
          const raw = localStorage.getItem(chave);
          visto = raw == null ? feitos : Number(raw);
          if (!Number.isFinite(visto)) visto = feitos;
          marco = marcosEntre(visto, feitos, total).at(-1);
          if (!marco) {
            localStorage.setItem(chave, String(Math.max(visto, feitos)));
          }
        }
      } catch {
        return;
      }
      if (!marco) {
        setFesta(null);
        return;
      }
      const { titulo, descricao } = textoMarco(marco, feitos, total, sessao);
      const { icone, forca } = ARTE_MARCO[marco];
      setFesta({
        chave: `marco:${marco}`,
        tambem: [],
        fonte: "encontros",
        forca,
        chamada: "Marco da dupla",
        titulo,
        frase: descricao,
        glifo: { tipo: "phosphor", nome: icone },
        tom: { cor: "var(--brand-ink)", tinta: "var(--brand-lime)" },
        chaveSelo: null,
        barra: {
          id: "trilha",
          rotulo: sessao ? "Sessões" : "Encontros",
          atual: Math.min(feitos, total),
          alvo: total,
        },
        barraDe: demo ? Math.max(0, feitos - 1) : visto,
      });
      if (!demo && consomeAcaoPropria() && !haJanelaAberta()) setAberta(true);
    }, 600);
    return () => {
      clearTimeout(t);
      if (donoDaDemo === duplaId) donoDaDemo = null;
    };
  }, [duplaId, feitos, total, sessao]);

  useEffect(() => {
    if (!aberta) return;
    try {
      if (demoAtivoClient()) sessionStorage.setItem(DEMO_VISTA, "1");
      else localStorage.setItem(`realiza:marco:${duplaId}`, String(feitos));
    } catch {
      // sem armazenamento não há o que lembrar
    }
  }, [aberta, duplaId, feitos]);

  if (!festa) return null;
  return (
    <>
      <CartaoConquista festa={festa} quantas={1} abrir={() => setAberta(true)} />
      <Comemoracao
        festas={[festa]}
        aberta={aberta}
        aoFechar={() => {
          setAberta(false);
          setFesta(null);
        }}
      />
    </>
  );
}
