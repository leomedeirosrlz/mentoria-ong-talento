import Link from "next/link";
import type { CSSProperties } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cn } from "@/lib/utils";
import { filterChipCls, FilterChipRow } from "@/components/ui/filter-chip";
import { formatDate } from "@/lib/ciclo";
import {
  JANELA_DEFAULT,
  JANELAS,
  PAPEIS_ADOCAO,
  ROTULO_PAPEL,
  ROTULO_SUPERFICIE,
  SUPERFICIES,
  MINIMO_PESSOAS,
  SEM_ANTERIOR,
  periodoCoberto,
  projetaResumo,
  coorteParaGrade,
  deltaPct,
  heatmapCliques,
  matrizParaGrade,
  pessoasAtivas,
  profundidadeRolagem,
  tempoPorTela,
  trilhaPessoa,
  type Caminho,
  type CelulaMatriz,
  type DiaSerie,
  type EventoRecente,
  type GestoTrilha,
  type Janela,
  type LinhaCoorte,
  type LinhaSuperficie,
  type MedidaAdocao,
  type ResumoAdocao,
} from "@/lib/adocao";
import {
  FUNIL_JANELA_DIAS,
  dadosAdocaoCaminhos,
  dadosAdocaoCaminhosDemo,
  dadosAdocaoCoorte,
  dadosAdocaoCoorteDemo,
  dadosEventosGuia,
  dadosEventosGuiaDemo,
  dadosAdocaoMatriz,
  dadosAdocaoMatrizDemo,
  dadosAdocaoRecentes,
  dadosAdocaoRecentesDemo,
  dadosAdocaoResumo,
  dadosAdocaoResumoDemo,
  dadosAdocaoSerieDia,
  dadosAdocaoSerieDiaDemo,
  dadosAdocaoSuperficies,
  dadosAdocaoSuperficiesDemo,
  dadosEventosRicos,
  dadosEventosRicosDemo,
  dadosFunilInstrumentos,
  dadosFunilInstrumentosDemo,
  dadosNomesPerfis,
  dadosTarefas,
  dadosTarefasDemo,
  dadosVerTocar,
  taxaResposta,
  type TarefasConcluidas,
  type VerTocar,
  type CruAdocao,
  type FunilInstrumento,
} from "@/lib/relatorios/adocao";
import type { DemoData } from "@/lib/demo/data";
import {
  CaminhosFluxo,
  CoorteGrade,
  FunilEtapas,
  GraficoTempo,
  MetricTile,
  type PontoGrafico,
} from "@/components/viz";
import { GestosVivos } from "./gestos-vivos";
import { AdocaoExplorador } from "./adocao-explorador";
import { MapaCalorDrill } from "./adocao-interativo";
import { PaineisRicos } from "./adocao-ricos";
import { TabelaSuperficies } from "./tabela-superficies";
import { SecaoGuia } from "./secao-guia";

// Aba Adoção (REALIZA-417 fase 2): a 8ª do workbench, na anatomia do
// design.md — régua própria (janela × papel × medida, chips-link como o
// RecorteTurma), L1 = os 4 KPIs (hero = Pessoas ativas), L2 = mapa de
// calor e as formas (série diária, funil de instrumentos, coorte,
// caminhos), L3 = a tabela de superfícies e o feed vivo. Evento não tem
// turma: a régua de turma do workbench não aparece aqui — os params
// legados só atravessam os chips como passageiros (extraParams).

const FMT_INT = new Intl.NumberFormat("pt-BR");
const FMT_COMPACTO = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const FMT_MES_ANO = new Intl.DateTimeFormat("pt-BR", {
  month: "long",
  year: "numeric",
});

const SEMANAS_COORTE = 10;
const TOP_CAMINHOS = 8;
const MAX_RECENTES = 12;
// painéis ricos (453/454): denominadores e seletores têm teto pra
// superfície/pessoa — os demais ficam legíveis no explorador ad-hoc
const TOP_HEATMAPS = 8;
const TOP_TEMPOS = 10;
const TOP_PROFS = 10;
const TOP_PESSOAS = 10;
const TRILHA_MAX = 150;

const CARD = "rounded-xl bg-card p-4 shadow-[var(--shadow-border)] sm:p-5";

type Supa = SupabaseClient;

export async function SecaoAdocao({
  d,
  supabase,
  janela,
  papel,
  medida,
  extraParams,
}: {
  /** dataset demo — truthy = modo demo (os gêmeos não tocam supabase) */
  d: DemoData | null;
  supabase: Supa | null;
  janela: Janela;
  papel: string | null;
  medida: MedidaAdocao;
  /** turma/cronograma legados — inertes pra adoção, preservados nos chips */
  extraParams?: string;
}) {
  // relógio único do painel: o `desde` das queries e os "há N min" da
  // tabela nascem do mesmo agora — sem drift entre blocos
  const agora = new Date().getTime();
  const desde = new Date(agora - janela * 86400000);

  let resumo: ResumoAdocao;
  // a matriz desce SEMPRE sem o papel: a régua precisa ver quais papéis
  // têm evento (senão a seleção ativa ficaria cega) e o recorte do mapa
  // é o mesmo filtro que a RPC faria, feito em memória — uma ida a menos.
  // Série e superfícies têm agregação por papel no SQL (dedupe, último),
  // então essas vão filtradas de fábrica.
  let celulas: CelulaMatriz[];
  let serie: DiaSerie[];
  let linhasSup: LinhaSuperficie[];
  let linhasCoorte: LinhaCoorte[];
  let caminhos: Caminho[];
  let funil: FunilInstrumento[];
  let recentes: EventoRecente[];
  // cru paginado dos gestos ricos (453/454) — a fonte dos painéis fixos
  // é a mesma produto_eventos; a agregação fica em TS, sem RPC nova
  let cru: CruAdocao;
  let cruGuia: CruAdocao;
  let nomes = new Map<string, string>();
  let tarefas: TarefasConcluidas;
  let verTocar: VerTocar;

  if (d) {
    resumo = dadosAdocaoResumoDemo(d, janela, papel);
    celulas = dadosAdocaoMatrizDemo(d, janela);
    const serieDemo = dadosAdocaoSerieDiaDemo(d, janela);
    serie = papel ? serieDemo.filter((s) => s.papel === papel) : serieDemo;
    linhasSup = linhasSuperficieDemo(d, papel, janela, agora);
    linhasCoorte = dadosAdocaoCoorteDemo(SEMANAS_COORTE);
    caminhos = dadosAdocaoCaminhosDemo(papel, janela);
    funil = dadosFunilInstrumentosDemo();
    recentes = dadosAdocaoRecentesDemo(janela);
    cru = dadosEventosRicosDemo(d, janela, papel);
    cruGuia = dadosEventosGuiaDemo(d, janela, papel);
    nomes = cru.nomes ?? nomes;
    tarefas = dadosTarefasDemo(d, janela);
    const soma = (acoes: string[]) =>
      cru.eventos.filter((e) => acoes.includes(e.acao)).length;
    verTocar = {
      telas_abertas: soma(["pageview"]),
      toques: soma(["clique", "busca", "sort", "dialog"]),
    };
  } else {
    const guia = dadosEventosGuia(supabase!, desde, papel);
    [resumo, celulas, serie, linhasSup, linhasCoorte, caminhos, funil, recentes, cru, cruGuia, tarefas, verTocar] =
      await Promise.all([
        dadosAdocaoResumo(supabase!, desde, papel),
        dadosAdocaoMatriz(supabase!, desde, null),
        dadosAdocaoSerieDia(supabase!, desde, papel, guia),
        dadosAdocaoSuperficies(supabase!, desde, papel),
        dadosAdocaoCoorte(supabase!, SEMANAS_COORTE),
        dadosAdocaoCaminhos(supabase!, desde, TOP_CAMINHOS, papel),
        dadosFunilInstrumentos(supabase!, desde),
        dadosAdocaoRecentes(supabase!, MAX_RECENTES),
        dadosEventosRicos(supabase!, desde, papel),
        guia,
        dadosTarefas(supabase!, desde),
        dadosVerTocar(supabase!, desde, papel),
      ]);
    // nomes do drill: uma ida a mais, só pros ids que de fato aparecem
    const ids = pessoasAtivas(cru.eventos, undefined, TOP_PESSOAS).map(
      (p) => p.profile_id
    );
    if (ids.length > 0) nomes = await dadosNomesPerfis(supabase!, ids);
  }

  const celulasRecorte = papel
    ? celulas.filter((c) => c.papel === papel)
    : celulas;
  const grade = matrizParaGrade(celulasRecorte, medida);

  // papéis do chip: os presentes nos dados + o ativo — papel válido sem
  // evento na janela some da matriz mas não pode sumir da régua (senão a
  // seleção ficaria invisível e sem saída)
  const papeisChips = PAPEIS_ADOCAO.filter(
    (p) => p.id === papel || celulas.some((c) => c.papel === p.id)
  );

  // "vivas" deriva da MESMA matriz que o mapa exibe: com recorte de papel
  // conta as superfícies daquele papel — resumo.sups_vivas é programa
  // inteiro e brigaría com o mapa filtrado logo abaixo
  const usadas = new Set(
    celulasRecorte
      .filter((c) => c.pessoas > 0 || c.gestos > 0)
      .map((c) => c.superficie)
  );
  const vivas = SUPERFICIES.filter((s) => usadas.has(s.id)).length;
  const paradas = SUPERFICIES.filter((s) => !usadas.has(s.id)).map(
    (s) => s.rotulo
  );

  // taxa só sobre links que já tiveram o prazo inteiro; campanha não tem
  // denominador e fica fora
  const resposta = taxaResposta(funil);
  const temLinks = funil.some((f) => !f.campanha && f.emitidos > 0);

  const itensTarefa = [
    ["Encontros realizados", tarefas.encontros_realizados],
    ["Registros entregues", tarefas.registros_entregues],
    ["Avaliações respondidas", tarefas.avaliacoes_respondidas],
    ["Combinados concluídos", tarefas.combinados_concluidos],
  ] as const;
  const seguro = projetaResumo(resumo);
  const secaoTarefas = (
    <section className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">O que foi feito</h2>
        <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
          Tarefas concluídas nos últimos {janela} dias, no programa inteiro.
        </p>
      </div>
      <div className={CARD}>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {itensTarefa.map(([rotulo, n]) => (
            <div key={rotulo} className="flex flex-col-reverse justify-end">
              <dt className="text-xs text-muted-foreground">{rotulo}</dt>
              <dd className="text-2xl font-semibold tabular-nums">
                {FMT_INT.format(n)}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-muted-foreground">
          Abrir e tocar não é concluir. No mesmo período
          {papel ? `, só ${ROTULO_PAPEL.get(papel) ?? papel},` : ""} foram{" "}
          {FMT_INT.format(verTocar.telas_abertas)} telas abertas e{" "}
          {FMT_INT.format(verTocar.toques)} toques.
        </p>
      </div>
    </section>
  );

  const secaoInstrumentos = (
    <section className="min-w-0 space-y-3">
      <div>
        <h2 className="text-base font-semibold">Instrumentos</h2>
        <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
          Links criados no período, por quem deve responder. Criado não quer
          dizer enviado. O prazo da taxa é de {FUNIL_JANELA_DIAS} dias.
        </p>
      </div>
      <div className={CARD}>
        <FunilEtapas
          instrumentos={funil}
          janelaDias={FUNIL_JANELA_DIAS}
          animate
          i={6}
        />
      </div>
    </section>
  );

  const secaoRecentes = (
    <section className="min-w-0 space-y-3">
      <div>
        <h2 className="text-base font-semibold">O que acabou de acontecer</h2>
        <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
          As últimas ações no app, sem nome de pessoa. As novas aparecem
          na hora{papel ? " · todos os papéis" : ""}.
        </p>
      </div>
      {/* GestosVivos não tem animate próprio — a entrada mora no card */}
      <div
        className={cn(CARD, "animate-enter")}
        style={{ "--i": 10 } as CSSProperties}
      >
        <GestosVivos inicial={recentes} />
      </div>
    </section>
  );

  const secaoGuia = (
    <SecaoGuia
      cru={cruGuia}
      contexto={`nos últimos ${janela} dias${papel ? ` · só ${ROTULO_PAPEL.get(papel) ?? papel}` : ""}`}
    />
  );

  // janela sem nenhum evento (matriz cheia vazia): estado "acumulando"
  // da AbaSaude — o card explica e a régua segue disponível. O que não
  // depende de produto_eventos (funil sai das tabelas de instrumento)
  // continua aparecendo quando tem dado.
  if (resumo.ativas === 0 && celulas.length === 0) {
    return (
      <div className="space-y-5">
        <RecorteAdocao
          janela={janela}
          papel={papel}
          medida={medida}
          papeis={papeisChips}
          extraParams={extraParams}
        />
        {/* re-key do recorte: remontar os blocos re-roda o animate-enter
            de cada card — a convenção pede animação em toda troca de
            filtro, nunca repaint seco */}
        <div key={`${janela}-${papel}-${medida}`} className="space-y-5">
          <section className="space-y-3">
            <div>
              <h2 className="text-base font-semibold">Quem usa o quê</h2>
              <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                Quais telas cada papel usa e quem volta.
              </p>
            </div>
            <div className="rounded-xl bg-card px-4 py-6 shadow-[var(--shadow-border)]">
              <p className="text-sm font-medium">Acumulando histórico</p>
              <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                {resumo.coletando_desde
                  ? `O registro de uso começou em ${FMT_MES_ANO.format(new Date(resumo.coletando_desde))} e esta aba enche conforme o uso.`
                  : "O registro de uso começou agora e esta aba enche conforme o uso."}{" "}
                Ainda não há uso neste período. Tente um período maior.
              </p>
            </div>
          </section>
          {secaoTarefas}
          {secaoGuia}
          {temLinks && secaoInstrumentos}
          {recentes.length > 0 && secaoRecentes}
        </div>
      </div>
    );
  }

  // um slot por dia da janela — dia sem evento é zero (existe e ninguém
  // usou), não buraco: a barra simplesmente não sobe
  const gestosDia = new Map<string, number>();
  const ativasDia = new Map<string, number>();
  for (const s of serie) {
    gestosDia.set(s.dia, (gestosDia.get(s.dia) ?? 0) + s.gestos);
    ativasDia.set(s.dia, (ativasDia.get(s.dia) ?? 0) + s.pessoas);
  }
  const hoje = new Date(agora);
  const pontos: PontoGrafico[] = Array.from({ length: janela }, (_, i) => {
    const dt = new Date(hoje.getTime() - (janela - 1 - i) * 86400000);
    const chave = dt.toISOString().slice(0, 10);
    const v = gestosDia.get(chave) ?? 0;
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    return {
      chave,
      rotuloEixo: `${dd}/${mm}`,
      rotulo: formatDate(chave),
      valor: v,
      valorFmt: v === 1 ? "1 ação" : `${FMT_INT.format(v)} ações`,
    };
  });
  // spark do herói: ativas por dia nos mesmos slots do gráfico. A soma
  // por papel pode inflar um dia (uma pessoa em dois papéis conta 2×) —
  // pro formato da janela, que é o que o spark mostra, serve; o número
  // oficial é o resumo.ativas ao lado
  const sparkAtivas = pontos.map((p) => ativasDia.get(p.chave) ?? 0);
  // a média vem dos slots (mesma agregação da série) — resumo.gestos
  // respeita o mesmo recorte de papel desde a 0198, mas o slot diário
  // é a conta que o gráfico mostra
  const media = pontos.reduce((s, p) => s + (p.valor ?? 0), 0) / janela;
  const maxDia = Math.max(0, ...pontos.map((p) => p.valor ?? 0));
  const pico = maxDia > 0 ? pontos.findIndex((p) => p.valor === maxDia) : null;

  const rotuloPapel = papel ? (ROTULO_PAPEL.get(papel) ?? papel) : null;
  const ariaSerie =
    `Ações por dia nos últimos ${janela} dias` +
    (rotuloPapel ? `, só ${rotuloPapel}` : "") +
    `. Média de ${FMT_INT.format(Math.round(media))} ações por dia` +
    (pico != null
      ? `; pico de ${FMT_INT.format(maxDia)} em ${formatDate(pontos[pico]!.chave)}.`
      : ".");

  const gradeCoorte = coorteParaGrade(linhasCoorte, SEMANAS_COORTE);

  // 453/454 — os painéis ricos derivam do cru paginado (mesma conta dos
  // presets do explorador, só que fixa). Rótulo declarado na linha;
  // superfície desconhecida (área aposentada com evento) segue com o id.
  const rotuloSup = (id: string) => ROTULO_SUPERFICIE.get(id) ?? id;
  const heatmaps = [...heatmapCliques(cru.eventos).entries()]
    .map(([superficie, h]) => ({
      superficie,
      rotulo: rotuloSup(superficie),
      ...h,
    }))
    .sort((a, b) => b.toques - a.toques)
    .slice(0, TOP_HEATMAPS);
  const tempos = tempoPorTela(cru.eventos)
    .slice(0, TOP_TEMPOS)
    .map((t) => ({ ...t, rotulo: rotuloSup(t.superficie) }));
  const profundidades = profundidadeRolagem(cru.eventos)
    .slice(0, TOP_PROFS)
    .map((p) => ({ ...p, rotulo: rotuloSup(p.superficie) }));
  const pessoas = pessoasAtivas(cru.eventos, nomes, TOP_PESSOAS);
  // trilha pré-derivada só das pessoas do seletor — o cru inteiro não
  // atravessa o boundary client (pode chegar a dezenas de milhares)
  const trilhas: Record<string, GestoTrilha[]> = Object.fromEntries(
    pessoas.map((p) => [
      p.profile_id,
      trilhaPessoa(cru.eventos, p.profile_id)
        .slice(-TRILHA_MAX)
        .map((g) => ({ ...g, superficie: rotuloSup(g.superficie) })),
    ])
  );

  const notaVivas =
    paradas.length === 0
      ? "todas as telas foram usadas"
      : `Sem uso: ${paradas.slice(0, 4).join(", ")}` +
        (paradas.length > 4 ? ` e mais ${paradas.length - 4}` : "");

  return (
    <div className="space-y-5">
      <RecorteAdocao
        janela={janela}
        papel={papel}
        medida={medida}
        papeis={papeisChips}
        extraParams={extraParams}
      />

      {/* re-key do recorte: remontar os blocos re-roda o animate-enter
          + --i de cada card — a convenção pede animação em toda troca de
          filtro, nunca repaint seco de página inteira */}
      <div key={`${janela}-${papel}-${medida}`} className="space-y-5">
        {/* L1 — os quatro números de relance; o hero é quem usa */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Panorama</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
              Os últimos {janela} dias em quatro números. Se caírem, pergunte
              à equipe o que mudou.
            </p>
          </div>
          {/* 2 colunas já na base: uma coluna só empilhava 4 tiles de
              ~155px antes do mapa no celular; o herói fica full-width */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <MetricTile
              rotulo="Pessoas ativas"
              valor={
                seguro.ativas == null ? "poucas" : FMT_INT.format(seguro.ativas)
              }
              delta={
                seguro.ativas == null
                  ? null
                  : deltaPct(seguro.ativas, seguro.ativas_prev)
              }
              deltaRotulo={`vs. os ${janela} dias anteriores`}
              deltaBom="sobe"
              deltaVazio={
                seguro.poucas_pessoas
                  ? "menos de 3 pessoas neste recorte"
                  : resumo.ativas_prev == null
                    ? SEM_ANTERIOR
                    : undefined
              }
              destaque
              spark={seguro.poucas_pessoas ? undefined : sparkAtivas}
              animate
              i={0}
              className={cn(CARD, "col-span-2 lg:col-span-1")}
            />
            <MetricTile
              rotulo="Ações por dia"
              valor={FMT_COMPACTO.format(
                Math.round(resumo.gestos / janela)
              )}
              // média por dia nos dois lados — janelas do mesmo tamanho,
              // a fração sai igual direto do total
              delta={deltaPct(resumo.gestos, resumo.gestos_prev)}
              deltaRotulo={`vs. os ${janela} dias anteriores`}
              deltaBom="neutro"
              deltaVazio={
                resumo.gestos_prev == null ? SEM_ANTERIOR : undefined
              }
              nota={`${FMT_INT.format(resumo.gestos)} ações no período`}
              animate
              i={1}
              className={CARD}
            />
            <MetricTile
              rotulo="Telas com uso"
              valor={`${vivas} de ${SUPERFICIES.length}`}
              delta={null}
              deltaRotulo=""
              deltaVazio={`nos últimos ${janela} dias`}
              nota={notaVivas}
              animate
              i={2}
              className={CARD}
            />
            <MetricTile
              rotulo="Taxa de resposta"
              valor={resposta.pct != null ? `${resposta.pct}%` : "—"}
              delta={null}
              deltaRotulo=""
              deltaVazio={
                resposta.base > 0
                  ? `no prazo de ${FUNIL_JANELA_DIAS} dias`
                  : "ainda sem prazo encerrado"
              }
              nota={
                resposta.base > 0
                  ? `${FMT_INT.format(resposta.no_prazo)} de ${FMT_INT.format(resposta.base)} com prazo encerrado${papel ? " · todos os papéis" : ""}`
                  : temLinks
                    ? "links criados ainda dentro do prazo"
                    : "nenhum link criado no período"
              }
              animate
              i={3}
              className={cn(CARD, "col-span-2 lg:col-span-1")}
            />
          </div>
        </section>

        {secaoTarefas}

        {secaoGuia}

        {/* L2 — o herói: superfície × papel */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Quem usa o quê</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
              {medida === "pessoas" ? "Quantas pessoas usaram" : "Quantas ações houve em"}{" "}
              cada tela, por papel, nos últimos {janela} dias
              {rotuloPapel ? ` · só ${rotuloPapel}` : ""}. Se um papel não usa
              uma tela que deveria, mostre onde ela fica.
            </p>
          </div>
          <div className={CARD}>
            <MapaCalorDrill
              grade={grade}
              medida={medida}
              medidaRotulo={
                medida === "pessoas" ? "pessoas" : "ações"
              }
              contexto={`nos últimos ${janela} dias`}
              papelAtivo={papel}
              minimo={MINIMO_PESSOAS}
              animate
              i={4}
            />
          </div>
        </section>

        {/* L2 — formas: ritmo diário e destino dos instrumentos.
            grid-cols-1 explícito + min-w-0 nos filhos: sem eles o
            min-width de conteúdo (tabela, mapa) empurrava a página pra
            fora da viewport no mobile — medido: 586px num viewport de
            390 */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="min-w-0 space-y-3">
            <div>
              <h2 className="text-base font-semibold">Ações por dia</h2>
              <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                Telas abertas, toques e tempo na tela, dia a dia
                {rotuloPapel ? ` · só ${rotuloPapel}` : ""}.
              </p>
            </div>
            {/* GraficoTempo não aceita animate — a entrada mora no card */}
            <div
              className={cn(CARD, "animate-enter")}
              style={{ "--i": 5 } as CSSProperties}
            >
              <GraficoTempo
                pontos={pontos}
                tipo="barras"
                formato="inteiro"
                media={media}
                pico={pico}
                ariaLabel={ariaSerie}
                rotuloTempo="Dia"
                rotuloValor="Ações"
              />
            </div>
          </section>
          {secaoInstrumentos}
        </div>

        {/* L2 — os gestos ricos (453/454): onde tocam, quanto tempo
            fica, até onde lê e a jornada de uma pessoa — o que antes
            só saía por SQL no explorador */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Como usam</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
              Onde as pessoas tocam, quanto ficam e até onde leem, nos últimos{" "}
              {janela} dias{rotuloPapel ? ` · só ${rotuloPapel}` : ""}.
            </p>
          </div>
          <div
            className={cn(CARD, "animate-enter")}
            style={{ "--i": 6 } as CSSProperties}
          >
            <PaineisRicos
              heatmaps={heatmaps}
              tempos={tempos}
              profundidades={profundidades}
              pessoas={pessoas}
              trilhas={trilhas}
              contexto={`nos últimos ${janela} dias`}
              truncado={cru.truncado}
            />
          </div>
        </section>

        {/* L2 — o uso fica? coorte de retorno e jornada */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className="min-w-0 space-y-3">
            <div>
              <h2 className="text-base font-semibold">
                Quem volta a usar
              </h2>
              <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                Cada linha é quem começou na mesma semana. Os números mostram
                quantos voltaram nas semanas seguintes (todos os papéis). Se
                caem logo na segunda semana, acompanhe de perto quem está
                chegando.
              </p>
            </div>
            <div className={CARD}>
              <CoorteGrade grade={gradeCoorte} animate i={7} />
            </div>
          </section>
          <section className="min-w-0 space-y-3">
            <div>
              <h2 className="text-base font-semibold">
                Por onde as pessoas passam
              </h2>
              <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
                As três telas que mais vêm em sequência no período
                {rotuloPapel ? ` · só ${rotuloPapel}` : ""}.
              </p>
            </div>
            <div className={CARD}>
              <CaminhosFluxo caminhos={caminhos} animate i={8} />
            </div>
          </section>
        </div>

        {/* L3 — a lista de trabalho: melhorar, matar ou ensinar */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Telas</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
              Quanto cada tela foi usada, por quem e quando pela última vez.
              Liza soma abrir a conversa, o painel de uso e o que ela faz.
              Vale para os últimos {janela} dias
              {rotuloPapel ? ` · só ${rotuloPapel}` : ""}.
            </p>
          </div>
          {/* ordenação/links são interativos — a tabela mora no boundary
              client próprio; a entrada fica aqui no card */}
          <div
            className={cn(CARD, "animate-enter")}
            style={{ "--i": 9 } as CSSProperties}
          >
            <TabelaSuperficies
              linhas={linhasSup}
              janela={janela}
              agora={agora}
              comparavel={periodoCoberto(
                resumo.coletando_desde,
                desde,
                new Date(agora)
              )}
            />
          </div>
        </section>

        {secaoRecentes}

        {/* fase B — explorador ad-hoc: o fechado é só um convite; abrir
            baixa o motor DuckDB-WASM no navegador e registra o parquet
            do /api/adocao/export na mesma janela da régua */}
        <section className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">Explorar os dados</h2>
            <p className="mt-0.5 max-w-2xl text-sm text-muted-foreground">
              Perguntas fora do script: para quem sabe SQL, consulta
              livre no uso dos últimos {janela} dias, no navegador.
            </p>
          </div>
          <div
            className={cn(CARD, "animate-enter")}
            style={{ "--i": 11 } as CSSProperties}
          >
            <AdocaoExplorador desde={desde.toISOString().slice(0, 10)} />
          </div>
        </section>
      </div>
    </div>
  );
}

/** Régua da aba — janela × papel × medida em chips-link (deep-linkável,
 *  página segue server; mesmo padrão do RecorteTurma). Cada chip troca um
 *  grupo e preserva os outros dois + os params legados de turma; default
 *  não vai pra URL ("30 dias" ≡ sem ?janela=). */
function RecorteAdocao({
  janela,
  papel,
  medida,
  papeis,
  extraParams,
}: {
  janela: Janela;
  papel: string | null;
  medida: MedidaAdocao;
  /** papéis com evento na janela + o ativo — na ordem PAPEIS_ADOCAO */
  papeis: { id: string; rotulo: string }[];
  extraParams?: string;
}) {
  const href = (mudanca: {
    janela?: Janela;
    papel?: string | null;
    medida?: MedidaAdocao;
  }) => {
    const j = mudanca.janela !== undefined ? mudanca.janela : janela;
    const p = mudanca.papel !== undefined ? mudanca.papel : papel;
    const m = mudanca.medida !== undefined ? mudanca.medida : medida;
    const q = new URLSearchParams({ aba: "adocao" });
    if (j !== JANELA_DEFAULT) q.set("janela", String(j));
    if (p) q.set("papel", p);
    if (m !== "pessoas") q.set("medida", m);
    return `/relatorios/operacionais?${q}${extraParams ? `&${extraParams}` : ""}`;
  };
  const chip = (rotulo: string, destino: string, on: boolean) => (
    <Link
      key={rotulo}
      href={destino}
      scroll={false}
      aria-current={on ? "true" : undefined}
      className={filterChipCls(on)}
    >
      {rotulo}
    </Link>
  );
  const eyebrow = "text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground";
  return (
    <div className="flex flex-wrap gap-x-6 gap-y-3">
      <div className="min-w-0 space-y-1.5">
        <p className={eyebrow}>período</p>
        <FilterChipRow role="group" aria-label="Período" className="gap-1.5">
          {JANELAS.map((j) =>
            chip(`${j} dias`, href({ janela: j }), j === janela)
          )}
        </FilterChipRow>
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className={eyebrow}>papel</p>
        <FilterChipRow role="group" aria-label="Papel" className="gap-1.5">
          {chip("Todos os papéis", href({ papel: null }), !papel)}
          {papeis.map((p) =>
            chip(p.rotulo, href({ papel: p.id }), papel === p.id)
          )}
        </FilterChipRow>
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className={eyebrow}>contar</p>
        <FilterChipRow
          role="group"
          aria-label="O que contar no quadro"
          className="gap-1.5"
        >
          {chip(
            "Pessoas",
            href({ medida: "pessoas" }),
            medida === "pessoas"
          )}
          {chip("Ações", href({ medida: "gestos" }), medida === "gestos")}
        </FilterChipRow>
      </div>
    </div>
  );
}

/** Gêmeo demo de adocao_superficies com papel: o fetcher demo agrega
 *  todos os papéis de uma vez — refiltrar e reagrupar a partir da matriz
 *  (célula = superfície × papel) é a mesma conta que a RPC faria. O
 *  `ultimo` e a `tendencia` vêm da lista cheia (escalada pelo peso do
 *  recorte); ordena por pessoas como o original. */
function linhasSuperficieDemo(
  d: DemoData,
  papel: string | null,
  janela: number,
  agora: number
): LinhaSuperficie[] {
  const completas = dadosAdocaoSuperficiesDemo(d, janela);
  if (!papel) return completas;
  const completa = new Map(completas.map((l) => [l.superficie, l]));
  const porSup = new Map<string, LinhaSuperficie>();
  for (const c of dadosAdocaoMatrizDemo(d, janela)) {
    if (c.papel !== papel) continue;
    const cheia = completa.get(c.superficie);
    const l = porSup.get(c.superficie) ?? {
      superficie: c.superficie,
      gestos: 0,
      pessoas: 0,
      papeis: [] as string[],
      ultimo: cheia?.ultimo ?? new Date(agora).toISOString(),
      tendencia: cheia?.tendencia ?? null,
    };
    l.gestos += c.gestos;
    l.pessoas += c.pessoas;
    if (!l.papeis.includes(c.papel)) l.papeis.push(c.papel);
    porSup.set(c.superficie, l);
  }
  // a tendência cheia soma todos os papéis — escala pela fatia do
  // recorte pra spark não mentir a magnitude sob filtro
  for (const l of porSup.values()) {
    const cheia = completa.get(l.superficie);
    if (!l.tendencia || !cheia || cheia.gestos <= 0) continue;
    const fator = l.gestos / cheia.gestos;
    l.tendencia = l.tendencia.map((t) => ({
      d: t.d,
      g: Math.round(t.g * fator),
    }));
  }
  return [...porSup.values()].sort((a, b) => b.pessoas - a.pessoas);
}
