import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { avatarPublicUrl } from "@/lib/avatar";

type Pessoa = {
  id: string;
  nome: string;
  nome_social?: string | null;
  avatar_path?: string | null;
  email?: string | null;
  /** URL do Gravatar já confirmada no server (lib/gravatar) — sem ela o
   *  Avatar não tenta o fallback e vai direto às iniciais, sem o
   *  /_next/image?d=404 condenado por pessoa na lista. */
  gravatar_url?: string | null;
};

/** Os dois discos lado a lado que representam a dupla como unidade visual
 *  (mentor com anel verde, mentorado com anel amarelo). Sem sobreposição
 *  agressiva: os dois rostos e as duas bordas de papel ficam inteiros em
 *  qualquer largura. Com `linkar`, cada avatar abre o perfil da pessoa;
 *  sem, é só o símbolo decorativo. */
export function DuplaAvatares({
  mentor,
  mentorado,
  size = 32,
  linkar = false,
}: {
  mentor: Pessoa;
  mentorado: Pessoa;
  size?: number;
  linkar?: boolean;
}) {
  // sem className ring-* aqui: tailwind-merge sobrescreveria o anel de papel
  // emitido pelo <Avatar> (mentor verde, mentorado amarelo)
  const discos = [
    {
      pessoa: mentor,
      el: (
        <Avatar
          papel="mentor"
          nome={mentor.nome_social ?? mentor.nome}
          src={mentor.avatar_path ? avatarPublicUrl(mentor.avatar_path) : null}
          fallbackSrc={mentor.gravatar_url ?? undefined}
          size={size}
        />
      ),
    },
    {
      pessoa: mentorado,
      el: (
        <Avatar
          papel="mentorado"
          nome={mentorado.nome_social ?? mentorado.nome}
          src={mentorado.avatar_path ? avatarPublicUrl(mentorado.avatar_path) : null}
          size={size}
        />
      ),
    },
  ];
  return (
    // gap-1.5 (6px) abre 2px de respiro entre os dois anéis externos de 2px;
    // p-0.5 evita corte da borda em contêineres com overflow
    <span className="inline-flex shrink-0 items-center gap-1.5 p-0.5">
      {discos.map(({ pessoa, el }) => {
        return linkar ? (
          <Link
            key={pessoa.id}
            href={`/pessoas/${pessoa.id}`}
            aria-label={`Abrir perfil de ${pessoa.nome_social ?? pessoa.nome}`}
            className="relative rounded-full transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {el}
          </Link>
        ) : (
          <span key={pessoa.id} className="relative rounded-full">
            {el}
          </span>
        );
      })}
    </span>
  );
}
