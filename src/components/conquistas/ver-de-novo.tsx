"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Comemoracao } from "./comemoracao";
import type { Festa } from "./novas";

/** "Ver de novo" no detalhe de uma peça ganha: a mesma animação, por cima do
 *  detalhe. */
export function VerDeNovo({ festa }: { festa: Festa }) {
  const [aberta, setAberta] = useState(false);
  return (
    <>
      <Button variant="outline" className="min-h-11 w-full" onClick={() => setAberta(true)}>
        Ver de novo
      </Button>
      <Comemoracao
        festas={[festa]}
        aberta={aberta}
        aoFechar={() => setAberta(false)}
      />
    </>
  );
}
