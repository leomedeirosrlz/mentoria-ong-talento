import { BookOpen, FileText, LinkSimple, PuzzlePiece } from "@phosphor-icons/react";
import { guiaDoEncontro } from "@/lib/como-conduzir";
import { linkSeguro, semanaBounds } from "@/lib/ciclo";
import { dataCurta } from "@/lib/calendario/datas";
import { hrefMaterial } from "@/lib/materiais";
import type { CicloEvento, Material } from "@/lib/types";

const ICONE = { guia: BookOpen, template: FileText, conteudo: PuzzlePiece, link: LinkSimple } as const;
const TIPO = { guia: "guia", template: "modelo", conteudo: "conteúdo", link: "link" } as const;

function Item({ m }: { m: Material }) {
  const Icone = ICONE[m.tipo];
  const href = hrefMaterial(m);
  const externo = !m.path && linkSeguro(m.url) != null;
  const conteudo = (
    <>
      <Icone aria-hidden size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0">
        <span className="block text-sm">{m.titulo}</span>
        <span className="block text-xs text-muted-foreground">
          {TIPO[m.tipo]}
          {m.path?.startsWith("doc:") ? " · documento" : m.path ? " · arquivo" : externo && m.tipo !== "link" ? " · link externo" : ""}
          {href ? " (abre em nova aba)" : " · em breve"}
        </span>
      </span>
    </>
  );
  const linha = "flex min-h-11 items-start gap-2.5 rounded-lg py-2";
  return (
    <li>
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`${linha} hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
        >
          {conteudo}
        </a>
      ) : (
        <div className={linha}>{conteudo}</div>
      )}
    </li>
  );
}

/** O que ler antes de um encontro: tema, como conduzir e material. */
export function Preparar({
  numero,
  evento,
  titulo,
  ehMentor,
  materiais,
  comTitulo = true,
}: {
  numero: number | null;
  /** o compromisso oficial deste número, quando há */
  evento: CicloEvento | null;
  /** tema do passo quando não há data oficial (trilha especialista) */
  titulo?: string | null;
  ehMentor: boolean;
  materiais: Material[];
  comTitulo?: boolean;
}) {
  const guia = evento?.tipo === "encontro" && numero != null ? guiaDoEncontro(numero) : null;
  const tema = evento?.titulo ?? titulo;
  const semana = evento?.data ? semanaBounds(new Date(`${evento.data}T12:00:00Z`)) : null;
  return (
    <div className="space-y-2 text-sm">
      {comTitulo && tema && <p>{tema}</p>}
      {guia && (
        <p className="leading-relaxed text-muted-foreground">
          <span className="text-foreground">{ehMentor ? "Como conduzir: " : "O que cobre: "}</span>
          {ehMentor ? guia.conduzir : guia.cobre}
        </p>
      )}
      {semana && evento?.tipo === "encontro" && (
        <p className="text-muted-foreground">
          Semana sugerida: {dataCurta(semana.seg)} a {dataCurta(semana.dom)}
          {evento.fase ? `. ${evento.fase}` : ""}
        </p>
      )}
      {evento?.observacao && <p className="text-muted-foreground">{evento.observacao}</p>}
      {!!evento?.instrumentos.length && (
        <p className="text-muted-foreground">Instrumentos: {evento.instrumentos.join(", ")}</p>
      )}
      {materiais.length > 0 && (
        <ul>
          {materiais.map((m) => (
            <Item key={m.id} m={m} />
          ))}
        </ul>
      )}
    </div>
  );
}
