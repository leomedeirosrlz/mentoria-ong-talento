"use client";

// Porteiro do guia, montado nos layouts: lê `?guia=`, aplica a
// régua ao que a página declarou e só então baixa o motor.

import { Suspense, useEffect } from "react";
import dynamic from "next/dynamic";
import { usePathname, useSearchParams } from "next/navigation";
import { guiaParaAbrir, GUIAS, lerGuiaDaUrl } from "@/lib/guia-liza";
import {
  armar,
  definirContexto,
  encerrarCandidato,
  lerEstado,
  lerMemoriaDe,
  paginaJaMostrada,
  propor,
  semAuto,
  useLoja,
  type Contexto,
} from "./loja";

const GuiaLiza = dynamic(() => import("./motor").then((m) => m.GuiaLiza), {
  ssr: false,
});

let saida: ReturnType<typeof setTimeout> | undefined;

export function GuiaLizaHost(props: Contexto) {
  // saiu do layout com o guia aberto. No tick seguinte, porque o StrictMode
  // desmonta e monta de novo na hora
  useEffect(() => {
    clearTimeout(saida);
    return () => {
      saida = setTimeout(() => {
        const { candidato } = lerEstado();
        if (candidato) encerrarCandidato(candidato.n);
      });
    };
  }, []);
  return (
    <Suspense fallback={null}>
      <Porteiro {...props} />
    </Suspense>
  );
}

function Porteiro({ pessoa, demo }: Contexto) {
  const pathname = usePathname();
  const busca = useSearchParams().toString();
  const { contexto, chegada, candidato } = useLoja();

  useEffect(() => definirContexto({ pessoa, demo }), [pessoa, demo]);

  useEffect(() => {
    const guia = lerGuiaDaUrl(busca);
    if (!guia) return;
    // consome só o `guia`: aba, âncora e o resto ficam. No tick seguinte
    // porque na carga o effect do filho roda antes de o router do Next
    // estar pronto pro replaceState
    setTimeout(() => {
      const url = new URL(window.location.href);
      url.searchParams.delete("guia");
      window.history.replaceState(null, "", url);
    });
    const { formato, porta } = GUIAS[guia];
    if (formato === "fala") armar(guia);
    if (formato === "pagina" || porta) propor({ guia, forcado: true, pathname });
  }, [busca, pathname]);

  useEffect(() => {
    if (!contexto || !chegada || lerEstado().candidato) return;
    const { guia, fatos } = chegada;
    if (GUIAS[guia].formato !== "pagina") return;
    // link profundo tem destino próprio: o guia não passa na frente
    if (semAuto() || window.location.hash) return;
    const memoria = lerMemoriaDe(contexto);
    if (paginaJaMostrada() && !memoria.pendente) return;
    if (!guiaParaAbrir({ guia, fatos, memoria, demo: contexto.demo })) return;
    propor({ guia, forcado: false, pathname: window.location.pathname });
  }, [chegada, contexto]);

  const daqui = candidato?.pathname === pathname;
  useEffect(() => {
    if (candidato && !daqui) encerrarCandidato(candidato.n);
  }, [candidato, daqui]);

  return candidato && daqui ? (
    <GuiaLiza key={candidato.n} candidato={candidato} />
  ) : null;
}
