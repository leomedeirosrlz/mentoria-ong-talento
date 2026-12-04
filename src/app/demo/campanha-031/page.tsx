import { cookies } from "next/headers";
import type { Metadata } from "next";
import { TEMA_COOKIE, temaValido } from "@/lib/tema";
import { VitrineCampanha031 } from "./vitrine-campanha-031";

export const metadata: Metadata = {
  title: "Preview Campanha 031",
  robots: { index: false, follow: false },
};

export default async function DemoCampanha031Page() {
  const tema = temaValido((await cookies()).get(TEMA_COOKIE)?.value);
  return <VitrineCampanha031 temaInicial={tema} />;
}
