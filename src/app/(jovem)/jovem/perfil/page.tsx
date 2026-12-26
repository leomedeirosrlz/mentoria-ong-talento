import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import {
  getJovemAssinaturas,
  getJovemContatos,
  getJovemDuplas,
  getJovemEncaminhamentos,
  getJovemEncontros,
  getJovemJornada,
  getJovemPerfil,
} from "@/lib/queries-jovem";
import { getJovemAvaliacoes } from "@/lib/queries-avaliacao";
import { getPdmDaDupla } from "@/lib/queries-pdm";
import { conquistasDoJovem } from "@/lib/conquistas";
import {
  SELOS_COOKIE,
  lerEscolha,
  opcaoDoSelo,
  pecasEscolhiveis,
  selosDoPerfil,
} from "@/lib/selos-perfil";
import { papelLabel } from "@/lib/ciclo";
import { getMe } from "@/lib/queries";
import { ConquistasCard } from "./conquistas-card";
import { VitrineSelos } from "./vitrine-selos";
import type { Fonte } from "@/components/conquistas/novas";
import { avatarPublicUrl } from "@/lib/avatar";
import { gravatarUrlSeExiste } from "@/lib/gravatar";
import { ContaJovem } from "@/components/perfil/conta";
import { DadosJovem } from "@/components/perfil/dados-jovem";
import { FotoPerfil } from "@/components/perfil/foto-perfil";
import { Rede } from "@/components/perfil/rede";
import { agrupaContatosPorPessoa } from "@/lib/jovem-contatos";
import { seloDuplaLabel, vinculoDeContato } from "@/lib/jovem-diretorio";
import { demoRole } from "@/lib/demo/mode";
import { TEMA_COOKIE, temaValido } from "@/lib/tema";
import type { DadosCivis, Disponibilidade } from "@/lib/types";
import { calcularResumoCadastroJovem } from "@/lib/cadastro-lacunas";

export const metadata = { title: "Meu perfil" };

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ordem de leitura da rede — o mentor primeiro, depois o especialista da
// trilha; mesma régua dos grupos da página /pessoas que a seção herdou
const ORDEM_VINCULO: Record<string, number> = {
  mentor: 0,
  especialista: 1,
  supervisor: 2,
  coordenacao: 3,
};

export default async function JovemPerfil({
  searchParams,
}: {
  searchParams: Promise<{ c?: string }>;
}) {
  const { c } = await searchParams;
  // compat 0084: o detalhe do pedido morava aqui e migrou pra home — links
  // antigos (/jovem/perfil?c=<id>, e-mails e notificações do banco) pousam
  // na âncora #apoio sem quebrar
  if (c && UUID_RE.test(c)) redirect(`/jovem?c=${c}#apoio`);
  const [
    me,
    perfil,
    duplas,
    contatosRede,
    encontros,
    avaliacoes,
    encaminhamentos,
    jornada,
    assinaturas,
  ] = await Promise.all([
    getMe(),
    getJovemPerfil(),
    // jornada/conquistas: mesmas leituras cacheadas da home
    getJovemDuplas(),
    // "Sua rede" (023): os adultos das duplas — REALIZA-525 tirou os
    // colegas daqui (a turma toda virava lista gigante); eles seguem na
    // faceta "Colegas" do diretório /pessoas
    getJovemContatos(),
    getJovemEncontros(),
    getJovemAvaliacoes(),
    getJovemEncaminhamentos(),
    // a RPC fora do ar devolve a estante sem os instrumentos — nunca quebra
    getJovemJornada().catch(() => null),
    // a família "termo" das conquistas (024) lê o slug termo-mentorando
    getJovemAssinaturas(),
  ]);
  if (!me) redirect("/login"); // o layout já barra — convenção das páginas
  const tema = temaValido((await cookies()).get(TEMA_COOKIE)?.value);
  const demo = await demoRole();
  // ao client desce só o endereço: RG, CPF e responsável ficam fora da
  // serialização RSC
  const enderecoCivil =
    (perfil?.dados_civis as DadosCivis | null)?.endereco ?? null;
  const resumoCadastro = calcularResumoCadastroJovem({
    me,
    perfil: perfil
      ? {
          avatar_path: perfil.avatar_path,
          disponibilidade: perfil.disponibilidade as Disponibilidade | null,
          objetivos: perfil.objetivos,
          motivacao: perfil.motivacao,
          escolaridade: perfil.escolaridade,
        }
      : null,
    enderecoCivil,
  });
  // itens do PDM das duplas DPP (024) — um getPdmDaDupla por dupla da
  // régua (React.cache reaproveita a leitura de quem já abriu o PDM);
  // RPC fora do ar devolve null e a família metas/submetas só não nasce
  const pdmDocs = await Promise.all(
    duplas
      .filter((d) => d.id != null && (d.trilha ?? "dpp") !== "especialista")
      .map((d) => getPdmDaDupla(d.id!))
  );
  const pdmItens = pdmDocs.flatMap((doc) =>
    (doc?.itens ?? []).map((i) => ({
      parentId: i.parentId,
      status: i.status,
      atingidaEm: i.atingidaEm,
    }))
  );

  // o que veio de fato: fonte que falhou não entra na memória do aparelho,
  // senão a volta dela viraria uma chuva de "conquista nova"
  const fontes: Fonte[] = ["encontros", "avaliacoes", "combinados", "assinaturas"];
  if (jornada) fontes.push("jornada");
  if (pdmDocs.every((d) => d != null)) fontes.push("pdm");
  if (perfil) fontes.push("perfil");

  const nomeTela = me.nome_social || me.nome;
  // a foto do jovem mora em mentorados.avatar_path (é o que jovem_perfil
  // projeta); profiles.avatar_path é a dos adultos
  const avatarUrl = perfil?.avatar_path
    ? avatarPublicUrl(perfil.avatar_path)
    : null;
  // conquistas v4 (024): toda a derivação mora na lib — estante (marcos
  // datados + instrumentos entregues + famílias com tiers), futuras e
  // nível; as peças gerais (perfil, termo) chegam sem jornada
  const conq = conquistasDoJovem({
    encontros,
    duplas,
    jornada,
    avaliacoes,
    encaminhamentos,
    assinaturas,
    pdmItens,
    perfil: perfil
      ? {
          whatsapp: perfil.whatsapp,
          disponibilidade: perfil.disponibilidade,
          bioOuInteresses:
            !!me.bio?.trim() || (me.interesses?.length ?? 0) > 0,
        }
      : null,
  });

  // os selos do perfil (529): até 3, os que o jovem escolheu — sem escolha,
  // a faixa atual e as duas conquistas mais recentes. O cookie é dele
  // (dono = id da ficha), então outra pessoa no mesmo navegador não herda
  const pecasSelo = pecasEscolhiveis(conq.nivel, conq.conquistas);
  const escolha = lerEscolha(
    (await cookies()).get(SELOS_COOKIE)?.value,
    perfil?.id ?? me.id
  );
  const selosPerfil = selosDoPerfil(pecasSelo, escolha);
  const opcoesSelo = pecasSelo.map(opcaoDoSelo);
  const chavesNoPerfil = selosPerfil.map((p) => p.chave);

  // "Sua rede" (023): os adultos das duplas dedup por pessoa (mesma régua
  // do merge do diretório) — REALIZA-525 tirou os colegas: a turma cheia
  // afogava as 3-5 pessoas que o jovem de fato chama, e elas seguem a um
  // clique na faceta "Colegas" do /pessoas
  const porDupla = new Map(
    duplas.map((d) => [d.id, { status: d.status, trilha: d.trilha }])
  );
  const rede = agrupaContatosPorPessoa(contatosRede, porDupla).sort(
    (a, b) =>
      (ORDEM_VINCULO[a.papel ?? ""] ?? 9) - (ORDEM_VINCULO[b.papel ?? ""] ?? 9)
  );

  const ficha = perfil
    ? {
        disponibilidade: perfil.disponibilidade as Disponibilidade | null,
        objetivos: perfil.objetivos ?? "",
        motivacao: perfil.motivacao ?? "",
        escolaridade: perfil.escolaridade ?? "",
        endereco: enderecoCivil,
      }
    : null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 lg:space-y-4">
      <header className="flex items-center gap-4">
        <FotoPerfil
          nome={nomeTela}
          pasta={me.id}
          src={avatarUrl}
          fallbackSrc={demo ? null : await gravatarUrlSeExiste(me.email)}
        />
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">{nomeTela}</h1>
          <p className="text-sm text-muted-foreground">{papelLabel("mentorado")}</p>
          {/* os selos do perfil (529): só as peças, sem caixa; o lápis abre a
              escolha de até 3 */}
          {conq.temJornada || opcoesSelo.length > 0 ? (
            <VitrineSelos
              pecas={selosPerfil}
              opcoes={opcoesSelo}
              escolhidas={chavesNoPerfil}
              nivel={conq.nivel}
            />
          ) : null}
        </div>
      </header>

      <div className="grid items-start gap-3 lg:gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3 lg:space-y-4">
          {(conq.temJornada ||
            conq.conquistas.length > 0 ||
            conq.futuras.length > 0) && (
            <ConquistasCard
              dono={me.id}
              conquistas={conq.conquistas}
              futuras={conq.futuras}
              nivel={conq.nivel}
              fontes={fontes}
              opcoes={opcoesSelo}
              escolhidas={chavesNoPerfil}
            />
          )}

          <DadosJovem
            inicial={{
              nome: me.nome,
              nomeSocial: me.nome_social?.trim() ?? "",
              whatsapp: me.whatsapp ?? "",
              cidade: me.cidade?.trim() ?? "",
              uf: me.uf?.trim() ?? "",
              interesses: me.interesses ?? [],
              bio: me.bio?.trim() ?? "",
              ficha,
            }}
            origem={perfil?.origem?.trim() || null}
            ongOrigem={perfil?.ong_origem?.trim() || null}
            precisaConfirmar={
              !!perfil &&
              resumoCadastro.lacunas.length === 0 &&
              resumoCadastro.precisaConfirmar
            }
          />
        </div>

        <div className="min-w-0 space-y-3 lg:space-y-4">
          <Rede
            nomeJovem={nomeTela}
            pessoas={rede.map((c) => ({
              contato: c,
              selo: seloDuplaLabel(
                c.dupla_id ? porDupla.get(c.dupla_id)?.status : null,
                c.dupla_id ? porDupla.get(c.dupla_id)?.trilha : null
              ),
              vinculo: vinculoDeContato(c),
            }))}
          />
          <ContaJovem
            email={me.email}
            tema={tema}
            compartilhado={perfil?.contato_compartilhado ?? false}
            temWhatsapp={perfil?.whatsapp != null}
          />
        </div>
      </div>
    </div>
  );
}
