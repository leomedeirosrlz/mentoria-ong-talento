"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { salvarSelosDoPerfil } from "@/lib/actions-selos";
import { consomeAcaoPropria } from "@/lib/acao-propria";
import type {
  Conquista,
  ConquistaFutura,
  NiveisJornada,
} from "@/lib/conquistas";
import { demoAtivoClient } from "@/lib/demo/shared";
import { MAX_SELOS, type OpcaoSelo } from "@/lib/selos-perfil";
import { toast } from "@/lib/toast";
import { CartaoConquista } from "./cartao-conquista";
import { Comemoracao } from "./comemoracao";
import {
  conferir,
  festaDaDemo,
  festasDoJovem,
  lerMemoria,
  marcarVistas,
  progressoPorVir,
  type FestaNova,
  type Fonte,
  type Memoria,
} from "./novas";

const chaveDe = (dono: string) => `realiza:conquistas:${dono}`;
const DEMO_VISTA = "realiza:conquistas:demo-vista";
const SEM_FUTURAS: ConquistaFutura[] = [];

export const haJanelaAberta = () =>
  document.querySelector("[role=dialog], [role=alertdialog]") != null;

/** Acha o que é novo neste aparelho e comemora: sozinha logo depois de uma
 *  ação da própria pessoa, senão um cartão esperando o toque. Sem
 *  armazenamento, silêncio. */
export function ConquistasNovas({
  dono,
  conquistas,
  futuras = SEM_FUTURAS,
  nivel,
  fontes,
  perfil,
  compacto,
  aoComemorar,
  className,
}: {
  /** id do profile: a memória é por pessoa e o mesmo em toda página */
  dono: string;
  conquistas: Conquista[];
  /** guarda de onde a barra do primeiro degrau parte */
  futuras?: ConquistaFutura[];
  nivel: NiveisJornada | null;
  /** as leituras que a página fez com sucesso */
  fontes: Fonte[];
  /** só no perfil: habilita "Mostrar no perfil" */
  perfil?: { escolhidas: string[]; opcoes: OpcaoSelo[] };
  /** o cartão chega depois da página: onde ele empurraria o resto, use a
   *  versão de uma linha em um espaço reservado */
  compacto?: boolean;
  /** ao fechar a comemoração, com as chaves do que foi mostrado */
  aoComemorar?: (chaves: string[]) => void;
  className?: string;
}) {
  const router = useRouter();
  const [novas, setNovas] = useState<FestaNova[]>([]);
  const [aberta, setAberta] = useState(false);
  const memoria = useRef<Memoria | null>(null);
  // com a festa aberta nada é reavaliado: a lista na tela é a dela
  const abertaRef = useRef(false);
  const mudouSelo = useRef(false);
  const escolhidas = useRef(perfil?.escolhidas ?? []);
  const salvas = perfil?.escolhidas.join(",");
  useEffect(() => {
    if (salvas != null) escolhidas.current = salvas ? salvas.split(",") : [];
  }, [salvas]);
  useEffect(() => {
    abertaRef.current = aberta;
  }, [aberta]);

  function marcar(lista: FestaNova[]) {
    try {
      if (demoAtivoClient()) sessionStorage.setItem(DEMO_VISTA, "1");
      else if (memoria.current) {
        memoria.current = marcarVistas(memoria.current, lista);
        localStorage.setItem(chaveDe(dono), JSON.stringify(memoria.current));
      }
    } catch {
      // storage caiu no meio: a festa acontece mesmo assim
    }
  }

  const jaOlhou = useRef(false);
  const fontesTexto = fontes.join(",");
  useEffect(() => {
    // na chegada o cartão não espera (senão a tela pula); depois de salvar,
    // o respiro deixa a janela de edição fechar antes de olhar a tela
    const t = window.setTimeout(() => {
      if (abertaRef.current) return;
      const festas = festasDoJovem(conquistas, nivel);
      let achadas: FestaNova[];
      try {
        if (demoAtivoClient()) {
          achadas = sessionStorage.getItem(DEMO_VISTA) ? [] : festaDaDemo(festas);
        } else {
          const r = conferir(
            lerMemoria(localStorage.getItem(chaveDe(dono))),
            festas,
            fontesTexto.split(",") as Fonte[],
            progressoPorVir(futuras)
          );
          localStorage.setItem(chaveDe(dono), JSON.stringify(r.memoria));
          memoria.current = r.memoria;
          achadas = r.novas;
        }
      } catch {
        return;
      }
      jaOlhou.current = true;
      setNovas(achadas);
      if (
        achadas.length &&
        !demoAtivoClient() &&
        consomeAcaoPropria() &&
        !haJanelaAberta()
      )
        setAberta(true);
    }, jaOlhou.current ? 600 : 50);
    return () => clearTimeout(t);
  }, [dono, conquistas, futuras, nivel, fontesTexto]);

  // aberta = vista: fechar no meio ou recarregar não repete
  const vistaRef = useRef(false);
  useEffect(() => {
    if (!aberta) {
      vistaRef.current = false;
      return;
    }
    if (vistaRef.current) return;
    vistaRef.current = true;
    marcar(novas);
  });

  async function mostrar(festa: FestaNova): Promise<boolean> {
    const chave = festa.chaveSelo!;
    const atuais = escolhidas.current.filter((c) => c !== chave);
    const sai = atuais.length >= MAX_SELOS ? atuais[MAX_SELOS - 1] : null;
    const nova = [chave, ...atuais].slice(0, MAX_SELOS);
    const res = await salvarSelosDoPerfil(nova);
    if ("error" in res) {
      toast.error(res.error);
      return false;
    }
    escolhidas.current = nova;
    // o refresh espera a festa fechar
    mudouSelo.current = true;
    const nome = perfil!.opcoes.find((o) => o.chave === sai)?.titulo;
    if (nome) toast.success(`Entrou no lugar de ${nome}.`);
    return true;
  }

  if (!novas.length) return null;
  return (
    <>
      <CartaoConquista
        festa={novas[0]}
        quantas={novas.length}
        abrir={() => setAberta(true)}
        compacto={compacto}
        className={className}
      />
      <Comemoracao
        festas={novas}
        aberta={aberta}
        aoFechar={() => {
          aoComemorar?.(novas.flatMap((f) => [f.chave, ...f.tambem]));
          setAberta(false);
          setNovas([]);
          if (mudouSelo.current) router.refresh();
          mudouSelo.current = false;
        }}
        aoMostrar={perfil ? mostrar : undefined}
      />
    </>
  );
}
