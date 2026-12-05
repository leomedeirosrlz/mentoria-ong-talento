"use client";

import { useEffect, useRef } from "react";
import { trackCampanha } from "./telemetria";

/** Beacon de abertura da página da campanha. Montado uma vez por página;
 *  a supressão de sessão de jovem já acontece dentro de trackCampanha. */
export function TelemetriaPaginaCampanha({ superficie }: { superficie: string }) {
  const emitido = useRef(false);
  useEffect(() => {
    if (emitido.current) return;
    emitido.current = true;
    trackCampanha("campanha_pagina_aberta", {}, superficie);
  }, [superficie]);
  return null;
}
