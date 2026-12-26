import { Logo } from "@/components/logo";

/** Topo das páginas abertas por link: quem chega pode nunca ter ouvido falar
 *  do programa. */
export function CabecalhoPublico() {
  return (
    <header className="mb-6">
      {/* width/height naturais reservam a proporção, sem CLS */}
      <Logo size="lg" />
      <p className="mt-1.5 text-xs text-muted-foreground">
        Programa de Mentoria Social
      </p>
      <p className="text-xs text-muted-foreground">
        Voluntários acompanham jovens no começo da vida profissional.
      </p>
    </header>
  );
}
