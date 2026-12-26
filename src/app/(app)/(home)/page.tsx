import { cookies } from "next/headers";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCicloEventos,
  getComunicados,
  getContagemPessoas,
  getCronogramas,
  getDuplas,
  getEspecialistaEventos,
  getMateriais,
  getMe,
  getMeuMentorProfile,
  getMeusDadosPessoais,
  getMinhasDuplas,
} from "@/lib/queries";
import { getMeuEnderecoCivil } from "@/lib/queries-cadastro";
import { lerPublicadaDoLeitor } from "@/lib/retrospectiva-geracoes";
import { calcularResumoCadastroAdulto } from "@/lib/cadastro-lacunas";
import { avatarPublicUrl } from "@/lib/avatar";
import { getChamadosDeApoio, getInteracoesDaFila } from "@/lib/interacoes";
import {
  getMinhaGrade,
  getPropostasMap,
  getSlotsLivres,
  getSolicitacoesVisiveis,
} from "@/lib/queries-especialista";
import { getMinhaAssinaturaTermo } from "@/lib/queries-assinaturas";
import { getEncerramentosPendentes } from "@/lib/queries-encerramento";
import { getChamados } from "@/lib/queries-chamados";
import { disponibilidadeVazia, duplasOpcoesChamado } from "@/lib/ciclo";
import { temPapel } from "@/lib/types";
import {
  resolveTurmaFoco,
  TURMA_FOCO_COOKIE,
  turmasDisponiveis,
} from "@/lib/turma-contexto";
import { turmaDaDupla } from "@/lib/turma";
import { DashboardCoordenacao } from "@/components/dashboard-coordenacao";
import {
  TurmaContextoSelect,
  TurmaFocoSync,
} from "@/components/turma-contexto-select";
import {
  FaixaTurmaEscopo,
  FaixaTurmaFoco,
  TurmaHub,
} from "@/components/turma-hub";
import { DemandasEspecialista } from "@/components/demandas-especialista";
import { MeusChamadosCard } from "@/components/meus-chamados-card";
import { MentorHome } from "@/components/mentor-home";
import { HomeDestaques } from "@/components/destaques";
import { CardCampanhaAdulto } from "@/components/campanha";
import { EXEMPLO_ADULTO_PADRAO_GARANTIDO } from "@/components/campanha/shared/fixtures";
import { demoRole } from "@/lib/demo/mode";
import { getDadosPaginaCampanhaAdulto } from "@/lib/dados-campanha";
import { metaDestaquesCampanhaAdulto } from "@/lib/campanha/destaques";
import type { DadosIniciaisModalCadastro } from "@/components/cadastro-dinamico-modal";
import { AvisosSection } from "@/components/avisos-section";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ turma?: string | string[] }>;
}) {
  const mePromise = getMe();
  const [
    me,
    eventos,
    cronogramas,
    avisos,
    assinatura,
    enderecoCivil,
    dadosPessoais,
    mentorProfile,
    sp,
    cookieStore,
  ] = await Promise.all([
    mePromise,
    getCicloEventos(),
    getCronogramas(),
    getComunicados(),
    // termo de voluntariado vale pra equipe inteira (coord/sup/mentores) —
    // busca uma vez no topo; o branch de mentor reusa via React.cache
    getMinhaAssinaturaTermo(),
    getMeuEnderecoCivil().catch(() => null),
    getMeusDadosPessoais(),
    mePromise.then((m) =>
      m && (temPapel(m, "mentor_dpp") || temPapel(m, "mentor_especialista"))
        ? getMeuMentorProfile()
        : null
    ),
    searchParams,
    cookies(),
  ]);
  const cookieTurma = cookieStore.get(TURMA_FOCO_COOKIE)?.value;
  // um único instante pra página inteira — semáforo e "semana do encontro" consistentes
  const agora = new Date().toISOString();
  // o banner do termo só existe pra quem é voluntário — o flag do cadastro
  // decide; não-voluntário nunca vê a cobrança
  const termoPendente =
    assinatura?.status !== "assinado" && me?.voluntario !== false;

  const ehMentorCadastro =
    me != null &&
    (temPapel(me, "mentor_dpp") || temPapel(me, "mentor_especialista"));
  // getMe() não traz os 4 campos sensíveis de meus_dados_pessoais — mescla só
  // no servidor para calcular lacunas sem nunca enviar rg/cpf ao client.
  const meCompleto = me ? { ...me, ...(dadosPessoais ?? {}) } : null;
  const resumoCadastro = meCompleto
    ? calcularResumoCadastroAdulto({
        me: meCompleto,
        enderecoCivil,
        mentorProfile,
      })
    : null;
  const precisaModalCadastro = Boolean(
    resumoCadastro &&
      (resumoCadastro.lacunas.length > 0 || resumoCadastro.precisaConfirmar)
  );
  const dadosCadastroDinamico: DadosIniciaisModalCadastro | null =
    meCompleto && precisaModalCadastro
      ? {
          profileId: meCompleto.id,
          nomeExibicao: meCompleto.nome_social?.trim() || meCompleto.nome,
          papel: meCompleto.role,
          ehMentor: ehMentorCadastro,
          endereco: enderecoCivil,
          whatsapp: meCompleto.whatsapp,
          disponibilidade: mentorProfile?.disponibilidade ?? null,
          avatarPath: meCompleto.avatar_path ?? null,
          avatarUrl: meCompleto.avatar_path
            ? avatarPublicUrl(meCompleto.avatar_path)
            : null,
          bio: meCompleto.bio,
          dataNascimento: meCompleto.data_nascimento ?? null,
          genero: meCompleto.genero ?? null,
          origem: meCompleto.origem ?? null,
          motivacao: meCompleto.motivacao ?? null,
          prefGeneroPar: ehMentorCadastro
            ? (meCompleto.pref_genero_par ?? null)
            : null,
          consentLgpdEm: meCompleto.consent_lgpd_em ?? null,
          mentorExperienciaPrevia: mentorProfile?.experiencia_previa ?? null,
          mentorFormacaoExterna: mentorProfile?.formacao_externa ?? null,
        }
      : null;
  const disponibilidadePendente =
    mentorProfile != null && disponibilidadeVazia(mentorProfile.disponibilidade);

  if (me?.role === "coordenacao") {
    const [duplas, pessoas, solicitacoes, encerramentos, interacoes, chamadosApoio] =
      await Promise.all([
        getDuplas(),
        getContagemPessoas(),
        getSolicitacoesVisiveis(),
        getEncerramentosPendentes(),
        getDuplas().then((d) => getInteracoesDaFila(d.map((x) => x.id))),
        getDuplas().then((d) => getChamadosDeApoio(d.map((x) => x.id))),
      ]);
    // contexto de turma (REALIZA-73): ?turma= vence o cookie, que vence o
    // "todas". O painel recebe já recortado — SaudePrograma, "Precisa de
    // você hoje" e os resumos da semana falam só da turma em foco.
    const foco = resolveTurmaFoco(sp.turma, cookieTurma, cronogramas, {
      papel: me.role,
    });
    const navegaveis = turmasDisponiveis(cronogramas, { papel: me.role });
    const duplasFoco = foco.turma
      ? duplas.filter((d) => turmaDaDupla(d, cronogramas) === foco.turma)
      : duplas;
    // o hub cobre as navegáveis + a turma em foco quando ela não é
    // navegável (encerrada com contexto ativo segue visível — aceitação 16)
    const hubTurmas =
      foco.turma && !navegaveis.includes(foco.turma)
        ? [...navegaveis, foco.turma].sort((a, b) => a.localeCompare(b, "pt-BR"))
        : navegaveis;
    // staff+especialista (papel secundário): o sino já notifica os pedidos —
    // a home tem que dar a superfície de agir, senão o ping morre aqui
    const ehEsp = temPapel(me, "mentor_especialista");
    const emNegociacao = solicitacoes.filter((s) =>
      ["aberta", "contra_proposta"].includes(s.status_efetivo ?? s.status)
    );
    const [propostas, meusSlots] = await Promise.all([
      ehEsp && emNegociacao.length
        ? getPropostasMap(emNegociacao.map((s) => s.id))
        : Promise.resolve({}),
      ehEsp ? getSlotsLivres(me.id) : Promise.resolve([]),
    ]);
    return (
      <div className="space-y-8">
        <DashboardCoordenacao
          duplas={duplasFoco}
          eventos={eventos}
          cronogramas={foco.cronogramas}
          agora={agora}
          interacoes={interacoes.nudges}
          contatos={interacoes.ultimas}
          chamados={chamadosApoio}
          pessoas={pessoas}
          avisos={avisos}
          solicitacoes={solicitacoes}
          encerramentos={new Set(encerramentos)}
          meuNome={(me?.nome_social ?? me?.nome)?.split(" ")[0]}
          termo={
            <HomeDestaques
              superficie="coordenacao"
              termoPendente={termoPendente}
              disponibilidadePendente={disponibilidadePendente}
              cadastroDinamico={resumoCadastro}
              dadosCadastroDinamico={dadosCadastroDinamico}
              avisos={avisos}
            />
          }
          turmaFoco={foco.turma}
          seletorContexto={
            // REALIZA-365: sem seletor no topo — o hub de turmas logo
            // abaixo já é o controle de contexto (card ativo re-clicado
            // limpa, "ver todas" idem). O sync headless segue gravando a
            // ?turma= aterrissada no cookie
            <TurmaFocoSync
              foco={{ turma: foco.turma, origem: foco.origem }}
            />
          }
          contextoTurma={<FaixaTurmaFoco foco={foco.turma} />}
          turmas={
            foco.turma || hubTurmas.length > 1 ? (
              <TurmaHub
                turmas={hubTurmas}
                foco={foco.turma}
                cronogramas={cronogramas}
                duplas={duplas}
                eventos={eventos}
                agora={agora}
              />
            ) : undefined
          }
        />
        {ehEsp && (
          <Suspense fallback={<Skeleton className="h-24 w-full" />}>
            <DemandasEspecialista
              solicitacoes={solicitacoes}
              propostas={propostas}
              slots={meusSlots}
              meuId={me.id}
              minhasAreas={me.areas ?? undefined}
              mentoradosProprios={duplas
                .filter(
                  (d) =>
                    d.trilha !== "especialista" &&
                    d.mentor?.id === me.id &&
                    (d.status === "ativa" || d.status === "pausada")
                )
                .map((d) => d.mentorado?.id)
                .filter((id): id is string => id != null)}
              inicialAberto
            />
          </Suspense>
        )}
      </div>
    );
  }

  if (me?.role === "supervisor") {
    // idem coord: sup+esp também recebe o ping do mural — a home dele tem
    // que deixar agir. Os fetches sobem no mesmo batch: só dependem de `me`
    const ehEspSup = temPapel(me, "mentor_especialista");
    const solicitacoesEspPromise = ehEspSup
      ? getSolicitacoesVisiveis()
      : Promise.resolve([]);
    const [duplas, solicitacoesEsp, slotsSup, interacoes, propostasSup, chamadosApoio] =
      await Promise.all([
        getMinhasDuplas(),
        solicitacoesEspPromise,
        ehEspSup ? getSlotsLivres(me.id) : Promise.resolve([]),
        getMinhasDuplas().then((d) =>
          getInteracoesDaFila(d.map((x) => x.id))
        ),
        solicitacoesEspPromise.then((sols) => {
          const emNeg = sols.filter((s) =>
            ["aberta", "contra_proposta"].includes(s.status_efetivo ?? s.status)
          );
          return emNeg.length
            ? getPropostasMap(emNeg.map((s) => s.id))
            : {};
        }),
        getMinhasDuplas().then((d) => getChamadosDeApoio(d.map((x) => x.id))),
      ]);
    // contexto de turma do auxiliar: o seletor lista só as turmas que o
    // escopo dele já enxerga (as turmas das duplas que a RLS entregou) —
    // o seletor nunca nomeia turma alheia (sdr.md). Mono-turma → nada
    // renderiza, como sempre.
    const escopoTurmas = [
      ...new Set(
        duplas
          .map((d) => turmaDaDupla(d, cronogramas))
          .filter((t): t is string => !!t)
      ),
    ];
    const focoSup = resolveTurmaFoco(sp.turma, cookieTurma, cronogramas, {
      papel: me.role,
      escopoTurmas,
    });
    const navegaveisSup = turmasDisponiveis(cronogramas, {
      papel: me.role,
      escopoTurmas,
    });
    const duplasSup = focoSup.turma
      ? duplas.filter((d) => turmaDaDupla(d, cronogramas) === focoSup.turma)
      : duplas;
    return (
      <div className="space-y-8">
        <DashboardCoordenacao
          duplas={duplasSup}
          eventos={eventos}
          cronogramas={focoSup.cronogramas}
          agora={agora}
          interacoes={interacoes.nudges}
          contatos={interacoes.ultimas}
          chamados={chamadosApoio}
          supervisor
          avisos={avisos}
          meuNome={(me?.nome_social ?? me?.nome)?.split(" ")[0]}
          termo={
            <HomeDestaques
              superficie="coordenacao"
              termoPendente={termoPendente}
              disponibilidadePendente={disponibilidadePendente}
              cadastroDinamico={resumoCadastro}
              dadosCadastroDinamico={dadosCadastroDinamico}
              avisos={avisos}
            />
          }
          turmaFoco={focoSup.turma}
          seletorContexto={
            <TurmaContextoSelect
              turmas={navegaveisSup}
              foco={{ turma: focoSup.turma, origem: focoSup.origem }}
            />
          }
          contextoTurma={
            // pro auxiliar o bloco é só a faixa — o hub-mapa é leitura da
            // coordenação. Mono-turma: faixa informativa nomeando a turma
            // dele (design.md §permissão), sem seletor nem saída.
            focoSup.turma ? (
              <FaixaTurmaFoco foco={focoSup.turma} />
            ) : escopoTurmas.length === 1 ? (
              <FaixaTurmaEscopo turma={escopoTurmas[0]} />
            ) : undefined
          }
        />
        {ehEspSup && (
          <Suspense fallback={<Skeleton className="h-24 w-full" />}>
            <DemandasEspecialista
              solicitacoes={solicitacoesEsp}
              propostas={propostasSup}
              slots={slotsSup}
              meuId={me.id}
              minhasAreas={me.areas ?? undefined}
              mentoradosProprios={duplas
                .filter(
                  (d) =>
                    d.trilha !== "especialista" &&
                    d.mentor?.id === me.id &&
                    (d.status === "ativa" || d.status === "pausada")
                )
                .map((d) => d.mentorado?.id)
                .filter((id): id is string => id != null)}
              inicialAberto
            />
          </Suspense>
        )}
      </div>
    );
  }

  // tudo que não depende de outra leitura sobe numa leva só — os chamados
  // do mentor (0084) e o mural não esperam as duplas; os passos da trilha
  // especialista encadeiam na promise das duplas (React.cache deduplica) e
  // só disparam quando há dupla dela — mentor DPP puro não paga o RTT
  const duplasPromise = getMinhasDuplas();
  const [duplas, espEventos, solicitacoes, meusChamados, materiais] = await Promise.all([
    duplasPromise,
    duplasPromise.then((ds) =>
      ds.some((d) => d.trilha === "especialista")
        ? getEspecialistaEventos()
        : []
    ),
    // o mural de demandas é a home do especialista — pros demais não existe.
    // temPapel: o híbrido DPP-primário também atende demandas (WP6b)
    temPapel(me, "mentor_especialista")
      ? getSolicitacoesVisiveis()
      : Promise.resolve([]),
    getChamados(),
    // roteiro/materiais do próximo passo no card "Sua semana" (520) — uma
    // query só, a derivação por número acontece dentro do card
    getMateriais(),
  ]);
  // a negociação precisa da thread de propostas e da agenda do especialista
  // (o slot sempre sai da grade dele — os picks de aceite/contra vêm daqui)
  const emNegociacao = solicitacoes.filter(
    (s) =>
      (s.status_efetivo ?? s.status) === "aberta" ||
      (s.status_efetivo ?? s.status) === "contra_proposta"
  );
  const [propostas, meusSlots, minhaGrade] = await Promise.all([
    emNegociacao.length
      ? getPropostasMap(emNegociacao.map((s) => s.id))
      : Promise.resolve({}),
    temPapel(me, "mentor_especialista")
      ? getSlotsLivres(me!.id)
      : Promise.resolve([]),
    temPapel(me, "mentor_especialista")
      ? getMinhaGrade()
      : Promise.resolve([]),
  ]);
  const duplasOpcoes = duplasOpcoesChamado(duplas, me!.id);
  // Demo preserva os fixtures locais. Sem cookie de demo, a home usa o VM
  // real da campanha; as leituras de domínio compartilhadas com a home são
  // deduplicadas por React.cache e as regras de kit/pontos ficam no adaptador
  // único de dados-campanha.
  const papelDemo = await demoRole();
  // Banner real do mentor só com edição publicada (mesma fonte do gate de
  // /minha-retrospectiva); na demo quem liga o banner é a fixture.
  const retrospectivaPublicada = papelDemo
    ? false
    : (await lerPublicadaDoLeitor("mentor").catch(() => null)) != null;
  const dadosCampanhaReal = papelDemo
    ? null
    : await getDadosPaginaCampanhaAdulto();
  const resumoCampanhaReal = dadosCampanhaReal?.vm.resumo ?? null;
  const campanhaMeta =
    papelDemo === "mentor_dpp"
      ? { ativa: true }
      : metaDestaquesCampanhaAdulto(resumoCampanhaReal);
  const campanhaHome =
    papelDemo === "mentor_dpp" ? (
      <CardCampanhaAdulto resumo={EXEMPLO_ADULTO_PADRAO_GARANTIDO} />
    ) : campanhaMeta && resumoCampanhaReal ? (
      <CardCampanhaAdulto resumo={resumoCampanhaReal} />
    ) : undefined;
  return (
    <div className="space-y-8">
      {/* contexto próprio → fila de pedidos → avisos: a saudação abre a
          página; o mural do especialista vem antes dos comunicados */}
      {/* termo em faixa de largura total logo abaixo da saudação, antes das
          duplas. null = nunca assinou — qualquer estado ≠ assinado pede a
          assinatura */}
      <MentorHome
        duplas={duplas}
        eventos={eventos}
        espEventos={espEventos}
        cronogramas={cronogramas}
        materiais={materiais}
        me={me!}
        termo={
          <HomeDestaques
            superficie="equipe"
            retrospectivaDemo={papelDemo === "mentor_dpp" || papelDemo === "mentor_especialista"}
            retrospectivaPublicada={retrospectivaPublicada}
            termoPendente={termoPendente}
            disponibilidadePendente={disponibilidadePendente}
            cadastroDinamico={resumoCadastro}
            dadosCadastroDinamico={dadosCadastroDinamico}
            avisos={avisos}
            campanha={campanhaHome}
            campanhaMeta={campanhaMeta}
          />
        }
        gradeEspecialista={minhaGrade}
        pedidos={meusChamados.itens.length}
      />
      {temPapel(me, "mentor_especialista") && (
        <Suspense fallback={<Skeleton className="h-24 w-full" />}>
          <DemandasEspecialista
            solicitacoes={solicitacoes}
            propostas={propostas}
            slots={meusSlots}
            meuId={me!.id}
            minhasAreas={me?.areas ?? undefined}
            mentoradosProprios={duplas
              .filter(
                (d) =>
                  d.trilha !== "especialista" &&
                  (d.status === "ativa" || d.status === "pausada")
              )
              .map((d) => d.mentorado?.id)
              .filter((id): id is string => id != null)}
            inicialAberto
          />
        </Suspense>
      )}
      <MeusChamadosCard
        chamados={meusChamados.itens}
        duplas={duplasOpcoes}
        papel={me?.role ?? ""}
      />
      <AvisosSection avisos={avisos} souCoord={false} />
    </div>
  );
}
