import { disponibilidadeVazia } from "./ciclo";
import { enderecoCivilCompleto } from "./endereco-civil";
import type {
  Disponibilidade,
  Endereco,
  MentorProfile,
  Profile,
} from "./types";
import { temPapel } from "./types";

export type LacunaCadastroId =
  | "endereco"
  | "whatsapp"
  | "disponibilidade"
  | "foto"
  | "bio"
  | "dados_pessoais";

export type LacunaCadastroItem = {
  id: LacunaCadastroId;
  rotulo: string;
  /** Lacunas operacionais que afetam contato, logística ou pareamento. */
  prioritaria: boolean;
};

export type ResumoCadastroDinamico = {
  modo: "adulto" | "jovem";
  lacunas: LacunaCadastroItem[];
  precisaConfirmar: boolean;
  /** Grupos já preenchidos e apenas conferíveis — IDs, nunca valores. */
  gruposParaConferir: LacunaCadastroId[];
};

export type FonteCadastroJovem = {
  avatar_path?: string | null;
  disponibilidade?: Disponibilidade | null;
  objetivos?: string | null;
  motivacao?: string | null;
  escolaridade?: string | null;
};

const tem = (v: string | null | undefined) => !!v?.trim();

function item(id: LacunaCadastroId, rotulo: string): LacunaCadastroItem {
  return {
    id,
    rotulo,
    prioritaria: id === "endereco" || id === "whatsapp" || id === "disponibilidade",
  };
}

function montarResumo(
  modo: "adulto" | "jovem",
  aplicaveis: { id: LacunaCadastroId; rotulo: string; completo: boolean }[],
  cadastroConfirmadoEm: string | null | undefined
): ResumoCadastroDinamico {
  const lacunas = aplicaveis
    .filter((g) => !g.completo)
    .map((g) => item(g.id, g.rotulo));
  const gruposParaConferir = aplicaveis
    .filter((g) => g.completo)
    .map((g) => g.id);
  return {
    modo,
    lacunas,
    precisaConfirmar: cadastroConfirmadoEm == null && gruposParaConferir.length > 0,
    gruposParaConferir,
  };
}

/** Matriz adulta, incluindo híbridos: quem tem papel de mentor em qualquer
 *  linha de profile_papeis recebe as lacunas de mentor sem perder a regra de
 *  equipe quando o papel primário é supervisão/coordenação. */
export function calcularResumoCadastroAdulto({
  me,
  enderecoCivil = null,
  mentorProfile = null,
}: {
  me: Profile;
  enderecoCivil?: Endereco | null;
  mentorProfile?: Pick<MentorProfile, "disponibilidade"> | null;
}): ResumoCadastroDinamico {
  const ehMentor = temPapel(me, "mentor_dpp") || temPapel(me, "mentor_especialista");
  const dadosPessoaisCompletos = ehMentor
    ? !!me.data_nascimento && !!me.genero && tem(me.origem) && tem(me.motivacao) && !!me.pref_genero_par && !!me.consent_lgpd_em
    : !!me.data_nascimento && !!me.genero && tem(me.origem) && tem(me.motivacao) && !!me.consent_lgpd_em;

  const grupos = [
    { id: "endereco" as const, rotulo: "Endereço", completo: enderecoCivilCompleto(enderecoCivil) },
    { id: "whatsapp" as const, rotulo: "WhatsApp", completo: tem(me.whatsapp) },
    ...(mentorProfile != null
      ? [{ id: "disponibilidade" as const, rotulo: "Disponibilidade", completo: !disponibilidadeVazia(mentorProfile.disponibilidade) }]
      : []),
    { id: "foto" as const, rotulo: "Foto", completo: tem(me.avatar_path) },
    { id: "bio" as const, rotulo: "Sobre você", completo: tem(me.bio) },
    { id: "dados_pessoais" as const, rotulo: "Dados pessoais", completo: dadosPessoaisCompletos },
  ];
  return montarResumo("adulto", grupos, me.cadastro_confirmado_em);
}

/** Matriz do jovem autenticado. Grupos que dependem da ficha só entram
 *  quando ela existe; o retorno carrega somente IDs/rótulos para nunca
 *  transportar endereço, contato ou texto pessoal para a Home. */
export function calcularResumoCadastroJovem({
  me,
  perfil,
  enderecoCivil = null,
}: {
  me: Profile;
  perfil: FonteCadastroJovem | null;
  enderecoCivil?: Endereco | null;
}): ResumoCadastroDinamico {
  const grupos = [
    ...(perfil != null
      ? [{ id: "endereco" as const, rotulo: "Endereço", completo: enderecoCivilCompleto(enderecoCivil) }]
      : []),
    { id: "whatsapp" as const, rotulo: "WhatsApp", completo: tem(me.whatsapp) },
    ...(perfil != null
      ? [
          { id: "disponibilidade" as const, rotulo: "Disponibilidade", completo: !disponibilidadeVazia(perfil.disponibilidade) },
          { id: "foto" as const, rotulo: "Foto", completo: tem(perfil.avatar_path) },
        ]
      : []),
    { id: "bio" as const, rotulo: "Sobre você", completo: tem(me.bio) },
    ...(perfil != null
      ? [{
          id: "dados_pessoais" as const,
          rotulo: "Ficha do programa",
          completo: tem(perfil.objetivos) && tem(perfil.motivacao) && !!perfil.escolaridade,
        }]
      : []),
  ];
  return montarResumo("jovem", grupos, me.cadastro_confirmado_em);
}
