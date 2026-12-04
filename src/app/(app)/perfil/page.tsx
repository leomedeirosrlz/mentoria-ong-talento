import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getMe, getMeuMentorProfile, getMeusDadosPessoais } from "@/lib/queries";
import { getMeuEnderecoCivil } from "@/lib/queries-cadastro";
import { getMinhaAssinaturaTermo } from "@/lib/queries-assinaturas";
import { getMinhaGrade, getMinhasExcecoes } from "@/lib/queries-especialista";
import { avatarPublicUrl } from "@/lib/avatar";
import { gravatarUrlSeExiste } from "@/lib/gravatar";
import { demoRole } from "@/lib/demo/mode";
import { temPapel } from "@/lib/types";
import { TEMA_COOKIE, temaValido } from "@/lib/tema";
import { EspecialistaHorarios } from "@/components/especialista-horarios";
import { EnderecoCivilSecao } from "@/components/endereco-civil-secao";
import { calcularResumoCadastroAdulto } from "@/lib/cadastro-lacunas";
import { PerfilForm } from "./perfil-form";

export const metadata: Metadata = {
  title: "Meu perfil",
};

export default async function PerfilPage() {
  const [me, mentorProfile, pessoal, assinaturaTermo, enderecoCivil] =
    await Promise.all([
    getMe(),
    getMeuMentorProfile(),
    // os 4 sensíveis da 0034 ficam fora do grant de coluna — nem o próprio
    // usuário os recebe via getMe. A RPC meus_dados_pessoais (0048) é
    // self-scoped e devolve pra qualquer papel, então os inputs sensíveis
    // nascem pré-preenchidos pra todo mundo e a detecção
    // pendente×preenchido do form reflete o cadastro de verdade.
    getMeusDadosPessoais(),
    getMinhaAssinaturaTermo(),
    // deploy fora de ordem da migration degrada só a seção nova, não a página
    getMeuEnderecoCivil().catch(() => null),
  ]);
  if (!me) redirect("/login");
  const demo = await demoRole();
  // a agenda do especialista (grade semanal + exceções) edita no perfil
  // (REALIZA-207) — só se busca pra quem tem o papel, híbrido incluso
  const souEspecialista = temPapel(me, "mentor_especialista");
  const [grade, excecoes] = souEspecialista
    ? await Promise.all([getMinhaGrade(), getMinhasExcecoes()])
    : [[], []];
  const perfil = pessoal ? { ...me, ...pessoal } : me;
  const resumoCadastro = calcularResumoCadastroAdulto({
    me: perfil,
    enderecoCivil,
    mentorProfile,
  });
  // o toggle nasce marcado com a preferência do cookie — sem flash de
  // "Sistema" esperando a hidratação
  const tema = temaValido((await cookies()).get(TEMA_COOKIE)?.value);
  return (
    <PerfilForm
      me={perfil}
      tema={tema}
      demo={demo != null}
      mentorProfile={mentorProfile}
      avatarUrl={me.avatar_path ? avatarPublicUrl(me.avatar_path) : null}
      gravatarUrl={demo ? null : await gravatarUrlSeExiste(me.email)}
      assinaturaTermo={assinaturaTermo}
      enderecoCivil={enderecoCivil}
      enderecoSecao={
        <EnderecoCivilSecao
          endereco={enderecoCivil}
          modo="adulto"
          precisaConfirmar={
            resumoCadastro.lacunas.length === 0 && resumoCadastro.precisaConfirmar
          }
        />
      }
      horarios={
        souEspecialista ? (
          <EspecialistaHorarios grade={grade} excecoes={excecoes} />
        ) : undefined
      }
    />
  );
}
