import Link from "next/link";
import { VideoCamera } from "@phosphor-icons/react/dist/ssr";
import { CopiarChamada } from "@/components/copiar-chamada";
import { buttonVariants } from "@/components/ui/button";
import type { InstrumentoDupla } from "@/lib/forms/queries";

/** O encontro marcado quando ele não é o passo que a aba Agora está
 *  mostrando: a tela diz que são dois. */
export function ProximoMarcado({
  texto,
  link,
  naJanela,
  souMentor,
  registrarHref,
}: {
  /** "4º encontro com Bia, qui., 24/12 19h" */
  texto: string;
  link: string | null;
  naJanela: boolean;
  souMentor: boolean;
  /** só depois do início: quem terminou antes da hora registra por aqui */
  registrarHref?: string | null;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg bg-muted/50 px-3.5 py-3 text-sm">
      <p>
        <span className="font-medium">Próximo marcado:</span> {texto}.
      </p>
      {link &&
        (souMentor ? (
          <a
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({
              variant: naJanela ? "default" : "outline",
              size: "lg",
            })}
          >
            <VideoCamera aria-hidden />
            {naJanela ? "Entrar na chamada" : "Link da chamada"}
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        ) : (
          <CopiarChamada url={link} />
        ))}
      {registrarHref && (
        <Link
          href={registrarHref}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          Já terminou? Registrar
        </Link>
      )}
    </div>
  );
}

/** Uma linha quando há instrumento com link enviado e sem resposta. */
export function InstrumentoEsperando({
  duplaId,
  instrumentos,
  mentor,
  mentorado,
  souMentor,
}: {
  duplaId: string;
  instrumentos: InstrumentoDupla[];
  /** primeiros nomes */
  mentor: string;
  mentorado: string;
  souMentor: boolean;
}) {
  const esperando = instrumentos.flatMap((i) => {
    const entrega = i.entregas.find((e) => e.status === "pendente");
    return entrega ? [{ titulo: i.titulo, destino: entrega.destino }] : [];
  });
  if (esperando.length === 0) return null;
  const [{ titulo, destino }] = esperando;
  const texto =
    esperando.length > 1
      ? `${esperando.length} instrumentos esperando resposta.`
      : destino === "mentorado"
        ? `Falta ${mentorado} responder: ${titulo}.`
        : destino === "mentor"
          ? `Falta ${souMentor ? "você" : mentor} responder: ${titulo}.`
          : `${titulo} espera resposta.`;
  return (
    <p className="mt-3 flex flex-wrap items-center gap-x-2 border-t border-border/60 pt-2 text-sm">
      <span>{texto}</span>
      <Link
        href={`/duplas/${duplaId}?aba=instrumentos#instrumentos`}
        className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8"
      >
        Ver instrumentos
      </Link>
    </p>
  );
}
