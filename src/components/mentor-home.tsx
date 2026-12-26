import { Fragment, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { CalendarPlus, CaretRight, ClipboardText, HandHeart, VideoCamera } from "@phosphor-icons/react/dist/ssr";
import {
  alvoAgendamento,
  cronogramaVigente,
  eventoDaSemana,
  cobertosDaDupla,
  encontroTemConteudo,
  encontrosComRegularizacao,
  eventosDoCronograma,
  formatDate,
  formatDiaSemanaHora,
  jornadaDaDupla,
  linkSeguro,
  numerosRegularizadosDaDupla,
  passoEsp,
  passosDaTrilha,
  rotuloEncontro,
  saudadeDaDupla,
  toDateStr,
  totalDaTrilha,
} from "@/lib/ciclo";
import { limboFechado } from "@/lib/agenda-minha";
import {
  combinadoDaDupla,
  quemCombinou,
  suaSemana,
} from "@/lib/sua-semana";
import { propostoEmDoPlano } from "@/lib/plano-combinado";
import { hrefMaterial, materiaisDoNumero } from "@/lib/materiais";
import { getRoteirosPlanos } from "@/lib/queries";
import { materiaisComRoteiroPlano } from "@/lib/plano-roteiros";
import { momentoDoMentor } from "@/lib/mentor-proximo";
import { MateriaisDoEncontro } from "@/components/materiais-do-encontro";
import { PlanoContestarButton } from "@/components/plano-contestar";
import { SuaSemanaPlano } from "@/components/sua-semana-plano";
import {
  situacaoDaDupla,
  SITUACAO_DUPLA_LABEL,
} from "@/lib/dupla-desfecho";
import { temPapel } from "@/lib/types";
import type {
  CicloEvento,
  Cronograma,
  Dupla,
  DuplaPlanoRoteiro,
  Encontro,
  EspecialistaEvento,
  GradeJanela,
  Material,
  Profile,
} from "@/lib/types";
import { Card, CardContent, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { capitalizar, cn } from "@/lib/utils";
import { AgendarEncontroDialog } from "@/components/agendar-encontro-dialog";
import { ocupadosAgendados } from "@/lib/sugestoes-encontro";
import { CombinadoCheck } from "@/components/combinado-check";
import { Avatar } from "@/components/avatar";
import { Mais } from "@/components/ui/mais";
import { avatarPublicUrl } from "@/lib/avatar";
import { fraseDoCombinado } from "@/components/plano-em-dia-pecas";
import { GuiaAoChegar } from "@/components/guia-liza";
import { RegistrarRetroativoDialog } from "@/components/registrar-retroativo-dialog";
import { TrilhaJornada } from "@/components/trilha-jornada";
import { TrilhaPrazoBadge } from "@/components/trilha-prazo-badge";
import { MarcoNotifier } from "@/components/marco-notifier";

/** Ciclo que já não pede ação: sai da lista de ativas e vai pro bloco final. */
const finalizada = (d: Dupla) => d.status === "concluida" || d.status === "encerrada";

export async function MentorHome({
  duplas,
  eventos,
  espEventos = [],
  cronogramas = [],
  materiais = [],
  me,
  termo,
  gradeEspecialista = [],
  pedidos,
}: {
  duplas: Dupla[];
  /** Calendário oficial DPP — a trilha especialista não o usa. */
  eventos: CicloEvento[];
  /** Passos da trilha especialista — alimenta a jornada das duplas dela. */
  espEventos?: EspecialistaEvento[];
  /** Cronogramas ativos/encerrados — resolve o vigente quando o mentor ainda
   *  não tem dupla DPP (o banner da semana continua fazendo sentido pra ele). */
  cronogramas?: Cronograma[];
  /** Catálogo do papel (RLS) — o disclosure do próximo passo lista roteiro
   *  e materiais do encontro sem nova query por dupla. */
  materiais?: Material[];
  me: Profile;
  /** Faixa de pendência (ex.: termo de adesão) em largura total — entra logo
   *  abaixo do cabeçalho, antes dos cards de dupla, nunca dentro da grade. */
  termo?: ReactNode;
  /** Grade real da especialista — define o empty state e a pendência de ativação. */
  gradeEspecialista?: GradeJanela[];
  /** Pedidos de apoio já abertos: a Liza só explica pra quem nunca pediu. */
  pedidos?: number;
}) {
  const hoje = new Date();
  // "Semana do Nº" é do cronograma da dupla DPP do mentor (0061) — mentor com
  // duplas em duas turmas vê a da primeira ativa; sem dupla DPP, o vigente
  // global segue valendo como contexto
  const cronDaHome =
    duplas.find((d) => d.trilha !== "especialista" && d.status === "ativa")
      ?.cronograma_id ??
    duplas.find((d) => d.trilha !== "especialista")?.cronograma_id ??
    cronogramaVigente(cronogramas, hoje)?.id ??
    null;
  const eventoSemana = eventoDaSemana(
    eventosDoCronograma(eventos, cronDaHome),
    hoje
  );
  // "Semana do Nº encontro" é o calendário DPP — pra especialista a faixa é
  // um dado alheio, tenha ele dupla ou não (every em [] = true cobre o caso
  // de ainda não pareado; um DPP sem dupla segue vendo a semana do ciclo)
  const ehEspecialista = temPapel(me, "mentor_especialista");
  const gradeEspecialistaPendente =
    ehEspecialista && gradeEspecialista.length === 0;
  const soEspecialista =
    ehEspecialista &&
    !temPapel(me, "mentor_dpp") &&
    duplas.every((d) => d.trilha === "especialista");

  // com N duplas (mentor_especialista pode carregar várias trilhas) a mais
  // acionável vem primeiro — o semáforo da saúde já destila registro
  // pendente e atraso (pedido de apoio é eixo separado: o mentor sabe do
  // próprio chamado, não ordena por ele); a ordenação é estável, então
  // duplas no mesmo estado mantêm a ordem em que vieram
  const saudes = new Map(
    duplas.map((d) => [d.id, saudadeDaDupla(d, eventos, hoje)])
  );
  const rankSemaforo = { risco: 0, atencao: 1, ok: 2 } as const;
  const duplasOrdenadas = [...duplas].sort(
    (a, b) =>
      rankSemaforo[saudes.get(a.id)!.semaforo] -
      rankSemaforo[saudes.get(b.id)!.semaforo]
  );
  const ativas = duplasOrdenadas.filter((d) => !finalizada(d));
  const concluidas = duplasOrdenadas.filter(finalizada);
  const encontros = duplas.flatMap((d) => d.encontros);

  // roteiros do plano (020): um batch por plano troca o link do corpus
  // pelo vigente da dupla na disclosure da SuaSemana — só leitura
  const planoIds = duplas
    .map(
      (d) =>
        (d.planos ?? []).find(
          (p) => p.status === "aceito" || p.status === "ativo"
        )?.id
    )
    .filter((x): x is string => x != null);
  const roteirosPorPlano = new Map<string, DuplaPlanoRoteiro[]>();
  for (const r of await getRoteirosPlanos(planoIds)) {
    const l = roteirosPorPlano.get(r.plano_id) ?? [];
    l.push(r);
    roteirosPorPlano.set(r.plano_id, l);
  }

  return (
    // >1 dupla: em xl os cards abrem 2 colunas — a 1280px o card cheio deixa
    // os sub-painéis internos (sm:grid-cols-2) largos demais pra leitura.
    // gap-8 no lugar de space-y-8 mantém o ritmo vertical idêntico; o grupo
    // do cabeçalho e o empty state cravam col-span-2 pra continuar full-width
    <div className={cn("grid gap-8", duplas.length > 1 && "xl:grid-cols-2 xl:items-start")}>
      <GuiaAoChegar
        guia="inicio"
        fatos={{
          // o guia aponta o primeiro card da tela
          jovem: (
            ativas[0]?.mentorado.nome_social ?? ativas[0]?.mentorado.nome
          )?.split(" ")[0],
          trilha: soEspecialista ? "especialista" : "dpp",
          encontrosRealizados: encontros.filter((e) => e.status === "realizado").length,
          encontrosMarcados: encontros.length,
          pedidos,
        }}
      />
      <div className={cn("min-w-0 space-y-4", duplas.length > 1 && "xl:col-span-2")}>
        {termo}
        <header className="flex flex-wrap items-baseline gap-x-2 text-sm text-muted-foreground">
          <h1>Olá, {(me.nome_social ?? me.nome).split(" ")[0]}</h1>
          {eventoSemana && !soEspecialista && <p>· Semana do {eventoSemana.numero}º encontro na turma</p>}
        </header>
      </div>

      {/* especialista legado já pode ter trilha: a pendência da grade não
          depende do empty state. Com zero duplas o empty state logo abaixo
          carrega a mesma copy/CTA, sem duplicar a cobrança */}
      {gradeEspecialistaPendente && duplas.length > 0 && (
        <div className={cn("flex items-center gap-3", duplas.length > 1 && "xl:col-span-2")}>
          <CalendarPlus size={18} aria-hidden className="shrink-0 text-[var(--warn-text)]" />
          <p className="min-w-0 flex-1 text-sm sm:flex-none">Os jovens ainda não podem marcar.</p>
          {/* com dupla ativa, a decisiva é a do card dela */}
          <Link
            href="/perfil#horarios"
            className={cn(
              buttonVariants({ variant: ativas.length > 0 ? "outline" : "default", size: "sm" }),
              "max-sm:h-auto max-sm:min-h-11 max-sm:whitespace-normal max-sm:text-center"
            )}
          >
            Configurar horários
          </Link>
        </div>
      )}

      {duplas.length === 0 && (
        <Card mobileFlat="section" data-guia="inicio-vazio">
          <CardContent className="py-10 text-center">
            {/* glifo da marca no lugar do ícone genérico: os dois discos
                sobrepostos da dupla (precedente DuplaAvatares) */}
            <span aria-hidden className="mx-auto inline-flex">
              <span className="size-8 rounded-full bg-[var(--brand-lime)] ring-2 ring-card" />
              <span className="-ml-2.5 size-8 rounded-full bg-[var(--role-mentorado)] ring-2 ring-card" />
            </span>
            {soEspecialista ? (
              <>
                <p className="mt-3 font-medium text-foreground">
                  Você ainda não tem trilhas de mentoria especializada.
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {gradeEspecialista.length === 0
                    ? "Os jovens só conseguem marcar sessões depois que você abrir seus horários de atendimento."
                    : "Seus horários estão abertos. Quando chegar um pedido de mentoria especializada, ele aparece no mural desta página."}
                </p>
                <Link
                  href={gradeEspecialista.length === 0 ? "/perfil#horarios" : "/#mural-especialista"}
                  className={cn(buttonVariants({ size: "sm" }), "mt-4")}
                >
                  {gradeEspecialista.length === 0 ? "Configurar horários" : "Ver pedidos"}
                </Link>
              </>
            ) : (
              <>
                <p className="mt-3 font-medium text-foreground">
                  Você ainda não está em nenhuma dupla.
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  A coordenação forma as duplas. Assim que a sua estiver pronta, ela aparece aqui.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {ativas.map((dupla, i) => {
        const ativa = dupla.status === "ativa";
        const ehEsp = dupla.trilha === "especialista";
        // saude.proximo já vem ordenado por data_hora — o find sem sort podia
        // pegar um encontro agendado mais distante que outro agendado antes
        const saude = saudes.get(dupla.id)!;
        const feitos = saude.feitos;
        // calendário da dupla (0061) — teto, trilha e sugestões saem do
        // cronograma dela, nunca da união das turmas
        const eventosDaDupla = eventosDoCronograma(
          eventos,
          dupla.cronograma_id
        );
        const totalDupla = totalDaTrilha(dupla.trilha, eventosDaDupla);
        const {
          proximoNumero,
          encontroAlvo,
          sugeridoProximo,
          faltantes,
          cicloCompleto,
          suprimirCtaOperacional,
          operacaoRegularizadaSemCta,
        } = alvoAgendamento(dupla, eventos, hoje);
        const jornada = jornadaDaDupla(
          dupla,
          passosDaTrilha(dupla.trilha, eventosDaDupla, espEventos),
          hoje
        );
        // sessão combinada (018): o coberto já tem conteúdo via âncora —
        // sem o mapa o card cobraria registro de um passo entregue
        // rows enriquecidas só para a régua operacional: limbo regularizado
        // não vira cobrança, mas nenhum fato real é reescrito
        const encontrosOperacionais = encontrosComRegularizacao(dupla);
        const cobertos = cobertosDaDupla(encontrosOperacionais);
        // pendência de registro mais antiga — realizado sem registro ou
        // limbo fechado: agendado/remarcado cujo horário previsto (início
        // + duração) já passou. Enquanto a chamada rola o encontro ainda
        // não é cobrança — a régua é a mesma `limboFechado` da agenda
        const semRegistro = [...encontrosOperacionais]
          .sort((a, b) => a.numero - b.numero)
          .find(
            (e) =>
              !encontroTemConteudo(e, cobertos) &&
              (e.status === "realizado" ||
                limboFechado(e, hoje.getTime(), cobertos))
          );
        const pendentes = dupla.encaminhamentos
          .filter((t) => t.status === "pendente")
          // vencido primeiro, depois o prazo mais próximo — a mesma ordem
          // da lista na ficha, pra home não esconder urgente no "+N mais"
          .sort((a, b) =>
            (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999")
          );
        const hojeStr = toDateStr(hoje);
        const jovemNome = dupla.mentorado.nome_social ?? dupla.mentorado.nome;
        // "Sua semana" (520): o plano vivo entra na seção da semana do
        // card junto com o que fazer agora — mesma derivação do hero do
        // jovem e da fila do staff (plano-combinado nunca mais é um
        // banner separado)
        const planoVivo = !ehEsp
          ? ((dupla.planos ?? []).find((p) =>
              ["proposto", "aceito", "ativo"].includes(p.status)
            ) ?? null)
          : null;
        // "Sessão 3 com Bia" / "5º encontro com Bia" — o rótulo canônico
        // (na trilha esp o nº é o passo do guia, nunca a tentativa da row)
        const rotuloDe = (e: Encontro) =>
          rotuloEncontro(e, dupla.encontros, {
            esp: ehEsp,
            com: jovemNome?.split(" ")[0] ?? null,
          });
        // "A sessão 3 com Bia…" / "O 5º encontro com Bia…" — sujeito com
        // artigo: a flexão do participio (`agendada`/`atrasada`) decide
        // em cada frase, o substantivo sai do helper
        const comArtigo = (e: Encontro) =>
          `${ehEsp ? "A" : "O"} ${rotuloDe(e).charAt(0).toLowerCase()}${rotuloDe(e).slice(1)}`;
        const ocupadosDupla = ocupadosAgendados(dupla.encontros, (e) => ({
          rotulo: rotuloDe(e),
          rotuloArtigo: comArtigo(e),
        }));

        // máquina de estados do painel "O que fazer agora" — um primário por
        // dupla: a chamada que está na hora, senão o registro pendente,
        // senão o futuro. A pendência nunca esconde o próximo encontro
        const {
          proximo: agendado,
          chamada,
          comecou,
          registroAntigo,
        } = momentoDoMentor(encontrosOperacionais, semRegistro, hoje);
        const numeroProximo = (e: Encontro) =>
          ehEsp ? passoEsp(e, dupla.encontros) : e.numero;
        const hrefRegistrar = (e: Encontro) => `/duplas/${dupla.id}/registrar/${e.id}`;
        // "Agendar próximo encontro" no estado quieto: primeiro número
        // PENDENTE do ciclo — livre = sem row realizada/agendada/remarcada
        // (nao_aconteceu e cancelado voltam a ser agendáveis; o dialog
        // recebe a row em `atual` e edita em vez de criar duplicata).
        // Antes era o primeiro livre DEPOIS do agendado: com um buraco
        // atrás (9º marcado, 8º pulado) a home sugeria pular adiante pro
        // 10º — divergia do "resolve na ordem" das outras superfícies
        const numerosCalendario = new Set(
          eventosDaDupla
            .filter((e) => e.tipo === "encontro" && e.numero != null)
            .map((e) => e.numero!)
        );
        const regularizadosOperacionais = numerosRegularizadosDaDupla(
          dupla,
          ehEsp ? [] : numerosCalendario
        );
        const numerosOcupados = new Set([
          ...dupla.encontros
            .filter(
              (e) =>
                e.status === "realizado" ||
                e.status === "agendado" ||
                e.status === "remarcado"
            )
            .map((e) => e.numero),
          ...regularizadosOperacionais,
        ]);
        let seguinteNumero: number | null = null;
        if (agendado && !suprimirCtaOperacional) {
          // same queue as alvoAgendamento (ciclo.ts): restarts at the 1st
          // official step — pre-entry defasados lead the retro catch-up,
          // they are not a forbidden gap
          const pisoSeguinte =
            eventosDaDupla
              .filter((e) => e.tipo === "encontro" && e.numero != null && e.data != null)
              .sort((a, b) => a.data!.localeCompare(b.data!))[0]?.numero ?? 1;
          for (let n = pisoSeguinte; n <= totalDupla; n++) {
            if (!numerosOcupados.has(n)) {
              seguinteNumero = n;
              break;
            }
          }
        }
        const encontroSeguinte =
          seguinteNumero != null
            ? (dupla.encontros.find((e) => e.numero === seguinteNumero) ?? null)
            : null;
        // same guard as sugeridoProximo: a defasado's official date is
        // before the dupla joined — suggesting it would prefill the past
        const sugeridoSeguinte = (() => {
          if (seguinteNumero == null || ehEsp) return undefined;
          const ev = eventosDaDupla.find(
            (e) => e.tipo === "encontro" && e.numero === seguinteNumero
          );
          return ev?.data != null &&
            (!dupla.iniciada_em || ev.data >= dupla.iniciada_em)
            ? ev.data
            : undefined;
        })();

        // "Sua semana" (520): o combinado e a agenda na mesma seção — a
        // derivação é a mesma do hero do jovem e da fila do staff
        const realizadosNums = dupla.encontros
          .filter((e) => e.status === "realizado")
          .map((e) => e.numero);
        const propostoEmPlano = planoVivo
          ? propostoEmDoPlano(planoVivo)
          : null;
        const semanaPlano = planoVivo
          ? suaSemana({
              plano: combinadoDaDupla(planoVivo),
              meuLado: "mentor",
              realizados: realizadosNums,
              realizadosAposProposta: propostoEmPlano
                ? dupla.encontros
                    .filter(
                      (e) =>
                        e.status === "realizado" &&
                        e.realizado_em != null &&
                        e.realizado_em > propostoEmPlano
                    )
                    .map((e) => e.numero)
                : realizadosNums,
              proximoNumero: agendado?.numero ?? null,
            })
          : null;
        // "que Fulano combinou": mentor é "você"; supervisor e o próprio
        // jovem resolvem por id; o resto é "a equipe"
        const quemPlano = planoVivo
          ? quemCombinou({
              propostoPor: planoVivo.proposto_por,
              propostoVia: planoVivo.proposto_via,
              euId: me.id,
              nomesPorId: new Map(
                dupla.supervisor
                  ? [
                      [
                        dupla.supervisor.id,
                        (dupla.supervisor.nome_social ??
                          dupla.supervisor.nome).split(" ")[0],
                      ],
                    ]
                  : []
              ),
              nomesPorOutroId: new Map([
                [dupla.mentorado.id, jovemNome.split(" ")[0]],
              ]),
            })
          : "a equipe";
        // disclosure do próximo passo: roteiro do encontro + materiais do
        // número — o roteiro oficial do corpus vem dos docs que o encontro
        // herda; com guia de ajustes vigente a ficha já avisa
        const numeroSemPlano = agendado
          ? numeroProximo(agendado)
          : ehEsp || cicloCompleto || operacaoRegularizadaSemCta
            ? null
            : proximoNumero;
        const numeroDisclosure = semanaPlano
          ? (semanaPlano.vinculo ?? semanaPlano.resumo.proximo?.numero ?? null)
          : numeroSemPlano;
        const roteiroVigente =
          planoVivo && numeroDisclosure != null
            ? ((roteirosPorPlano.get(planoVivo.id) ?? []).find(
                (r) =>
                  r.numero === numeroDisclosure &&
                  r.status === "publicado" &&
                  r.plano_versao === planoVivo.versao
              ) ?? null)
            : null;
        const materiaisDoPasso = materiaisComRoteiroPlano(
          numeroDisclosure != null
            ? materiaisDoNumero({
                materiais,
                eventosDaDupla,
                trilha: dupla.trilha,
                numero: numeroDisclosure,
              })
                .map((m) => {
                  const href = hrefMaterial(m, "/materiais/documento");
                  return {
                    // o documento usa o ?dupla= pra voltar pra esta ficha
                    href:
                      href && m.path?.startsWith("doc:")
                        ? `${href}?dupla=${dupla.id}`
                        : href,
                    titulo: m.titulo,
                  };
                })
                .filter(
                  (m): m is { href: string; titulo: string } => m.href != null
                )
            : [],
          roteiroVigente
            ? {
                numero: roteiroVigente.numero,
                href: `/duplas/${dupla.id}/roteiro/${roteiroVigente.numero}`,
              }
            : null
        );

        // no mobile (<640px) o card abre sem casca redundante (Proposta A):
        // o banner ink sangra full-bleed e o corpo ganha +32px úteis (328px),
        // preservando o card elevado em grade no sm+ / xl:grid-cols-2.
        // um botão lima por tela: o do primeiro cartão, o mais urgente
        const principal = i === 0 ? "default" : "outline";
        const frase = cn(
          "font-semibold tracking-tight text-balance",
          i === 0 ? "text-[1.75rem] leading-tight sm:text-[2rem]" : "text-lg"
        );
        const apoio = "mt-1 text-sm text-muted-foreground";
        const acoes = "mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap";
        const vencidos = pendentes.filter((t) => t.prazo != null && t.prazo < hojeStr).length;
        const planoPedeResposta =
          !!semanaPlano &&
          (fraseDoCombinado(semanaPlano.resumo, "mentor", jovemNome.split(" ")[0]).cta === "Ver e responder" ||
            (semanaPlano.estado === "ativo_sem_minha_ciencia" && semanaPlano.contestavel));
        const blocoPlano = semanaPlano && planoVivo && (
          <SuaSemanaPlano
            semana={semanaPlano}
            perspectiva="mentor"
            outro={jovemNome.split(" ")[0] ?? "seu jovem"}
            quem={quemPlano}
            combinadoHref={`/duplas/${dupla.id}/combinado`}
            confirmarHref={
              semanaPlano.resumo.proximo
                ? `/duplas/${dupla.id}#acordos`
                : null
            }
            // só onde a frase promete "avisar por aqui"; nos demais
            // estados o gesto mora no ⋯ do plano, na ficha
            contestar={
              semanaPlano.estado === "ativo_sem_minha_ciencia" &&
              semanaPlano.contestavel ? (
                <PlanoContestarButton
                  planoId={planoVivo.id}
                  duplaId={dupla.id}
                />
              ) : null
            }
            materiais={materiaisDoPasso}
            acaoSecundaria
            superficie="faixa"
          />
        );
        const card = (
          <Card
            mobileFlat
            style={{ "--i": Math.min(i, 10) } as CSSProperties}
            className={cn("animate-enter", i > 0 && "max-sm:border-t max-sm:border-border max-sm:pt-5")}
          >
            <CardContent className="space-y-4">
              {/* rosto e nome são o que distingue um cartão do outro */}
              <div className="relative flex items-center gap-3">
                <Link
                  href={`/duplas/${dupla.id}`}
                  prefetch={false}
                  aria-label={`Abrir dupla de ${jovemNome.split(" ")[0]}`}
                  className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Avatar
                  papel="mentorado"
                  nome={jovemNome}
                  src={dupla.mentorado.avatar_path ? avatarPublicUrl(dupla.mentorado.avatar_path) : null}
                  size={40}
                />
                <div className="min-w-0 flex-1">
                  <CardTitle className="text-lg font-semibold tracking-tight">{jovemNome}</CardTitle>
                  {(ehEsp || !ativa || jornada.nos.length < 2) && (
                    <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                      {[
                        ehEsp && "Mentoria especializada",
                        !ativa && "Pausada",
                        jornada.nos.length < 2 && `${feitos}/${totalDupla} ${ehEsp ? "sessões" : "encontros"}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  {/* o prazo é o que diferencia duas trilhas especialistas */}
                  {ehEsp && (
                    <div className="mt-1">
                      <TrilhaPrazoBadge dupla={dupla} />
                    </div>
                  )}
                </div>
                <Link
                  data-guia="inicio-abrir-dupla"
                  href={`/duplas/${dupla.id}`}
                  className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "group relative text-muted-foreground")}
                >
                  Abrir dupla
                  <CaretRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>

              <section aria-labelledby={`semana-${dupla.id}`} className="space-y-4">
                <h2 id={`semana-${dupla.id}`} className="sr-only">
                  Sua semana
                </h2>
                <div data-guia="inicio-semana">
                  {!ativa ? (
                    <>
                      <p className={frase}>{dupla.status === "pausada" ? "Dupla pausada." : "Dupla encerrada."}</p>
                      <p className={apoio}>
                        {dupla.status === "pausada"
                          ? "A coordenação retoma quando for a hora."
                          : "Os registros continuam aqui."}
                      </p>
                    </>
                  ) : chamada && agendado ? (
                    <>
                      <p className={frase}>{capitalizar(formatDiaSemanaHora(agendado.data_hora))}</p>
                      <p className={apoio}>
                        {rotuloDe(agendado)} agendad{ehEsp ? "a" : "o"}
                      </p>
                      <div className={acoes}>
                        <a
                          href={chamada}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={buttonVariants({ variant: principal, size: "lg" })}
                        >
                          <VideoCamera aria-hidden />
                          Entrar na chamada
                          <span className="sr-only"> (abre em nova aba)</span>
                        </a>
                        {comecou && (
                          <Link
                            data-guia="registrar"
                            href={hrefRegistrar(agendado)}
                            className={buttonVariants({ variant: "outline", size: "lg" })}
                          >
                            <ClipboardText size={16} />
                            Já terminou? Registrar
                          </Link>
                        )}
                      </div>
                      {registroAntigo && (
                        <p className="mt-3 text-sm text-muted-foreground">
                          {ehEsp
                            ? "Também falta o registro de uma sessão anterior. "
                            : `Também falta o registro do ${registroAntigo.numero}º encontro. `}
                          <Link
                            data-guia={comecou ? undefined : "registrar"}
                            href={hrefRegistrar(registroAntigo)}
                            className="inline-flex min-h-11 items-center rounded-sm font-medium text-foreground underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-0"
                          >
                            {ehEsp ? "Registrar sessão" : `Registrar ${registroAntigo.numero}º encontro`}
                          </Link>
                        </p>
                      )}
                    </>
                  ) : semRegistro ? (
                    <>
                      <p className={frase}>
                        {ehEsp ? "Falta registrar a sessão" : `Falta registrar o ${semRegistro.numero}º encontro`}
                      </p>
                      {semRegistro.status !== "realizado" && (
                        <p className={apoio}>A data já passou. Se rolou, conte como foi.</p>
                      )}
                      {/* no limbo a pergunta "rolou?" tem duas saídas —
                          registrar (se sim) ou remarcar (se não) */}
                      <div className={acoes}>
                        <Link
                          data-guia="registrar"
                          href={`/duplas/${dupla.id}/registrar/${semRegistro.id}`}
                          className={buttonVariants({ variant: principal, size: "lg" })}
                        >
                          <ClipboardText size={16} />
                          {ehEsp ? "Registrar sessão" : `Registrar ${semRegistro.numero}º encontro`}
                        </Link>
                        {semRegistro.status !== "realizado" && (
                          <AgendarEncontroDialog
                            ocupados={ocupadosDupla}
                            duplaId={dupla.id}
                            numero={semRegistro.numero}
                            atual={semRegistro}
                            piso={dupla.iniciada_em ?? undefined}
                            jovemNome={jovemNome.split(" ")[0]}
                            rotulo={ehEsp ? "sessão de especialista" : undefined}
                            trigger={
                              <Button variant="outline" size="lg">
                                <CalendarPlus size={16} />
                                {ehEsp ? "Remarcar sessão" : "Remarcar encontro"}
                              </Button>
                            }
                          />
                        )}
                      </div>
                      {agendado && agendado.id !== semRegistro.id && (
                        <p className="mt-3 text-sm text-muted-foreground">
                          Próximo marcado:{" "}
                          {rotuloDe(agendado)}, {formatDiaSemanaHora(agendado.data_hora)}.
                          {comecou && (
                            <>
                              {" "}
                              <Link
                                href={hrefRegistrar(agendado)}
                                className="inline-flex min-h-11 items-center rounded-sm font-medium underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-0"
                              >
                                Já terminou? Registrar
                              </Link>
                            </>
                          )}
                        </p>
                      )}
                    </>
                  ) : cicloCompleto ? (
                    <p className={frase}>
                      {ehEsp
                        ? `${totalDupla} sessões concluídas.`
                        : `${totalDupla} encontros concluídos.`}
                    </p>
                  ) : agendado ? (
                    <>
                      <p className={frase}>{capitalizar(formatDiaSemanaHora(agendado.data_hora))}</p>
                      <p className={apoio}>
                        {rotuloDe(agendado)} agendad{ehEsp ? "a" : "o"}
                      </p>
                      <div className={acoes}>
                        {/* na hora do encontro o link da chamada é a ação nº1 —
                            chip próprio, não texto corrido (mesmo fix do CC-1) */}
                        {comecou && (
                          <Link
                            data-guia="registrar"
                            href={hrefRegistrar(agendado)}
                            className={buttonVariants({ variant: "outline", size: "lg" })}
                          >
                            <ClipboardText size={16} />
                            Já terminou? Registrar
                          </Link>
                        )}
                        {linkSeguro(agendado.link) && (
                          <a
                            href={linkSeguro(agendado.link)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={buttonVariants({ variant: "outline", size: "lg" })}
                          >
                            <VideoCamera aria-hidden />
                            Link da chamada
                            <span className="sr-only"> (abre em nova aba)</span>
                          </a>
                        )}
                        {/* sessão de especialista nunca nasce por aqui — só
                            de um pedido aceito (a action recusa a criação);
                            mostrar o dialog era um CTA com erro garantido */}
                        {seguinteNumero != null && !ehEsp && (
                          <AgendarEncontroDialog
                            ocupados={ocupadosDupla}
                            duplaId={dupla.id}
                            numero={seguinteNumero}
                            atual={encontroSeguinte}
                            sugerido={sugeridoSeguinte}
                            piso={dupla.iniciada_em ?? undefined}
                            jovemNome={
                              (dupla.mentorado.nome_social ?? dupla.mentorado.nome).split(" ")[0]
                            }
                            trigger={
                              <Button
                                variant="outline"
                                size="lg"
                                data-guia={encontroSeguinte ? undefined : "agendar"}
                              >
                                <CalendarPlus size={16} />
                                Agendar {seguinteNumero}º encontro
                              </Button>
                            }
                          />
                        )}
                      </div>
                    </>
                  ) : operacaoRegularizadaSemCta ? (
                    <>
                      <p className={frase}>Sem encontros a agendar agora.</p>
                      <p className={apoio}>
                        O restante do período foi fechado por resumo com a coordenação (sem contar como encontro realizado).
                      </p>
                    </>
                  ) : encontroAlvo ? (
                    // a row existe mas o horário já passou ou não aconteceu —
                    // nunca "ainda não agendado". "não aconteceu" é marcação
                    // de alguém (até do jovem) — o texto aponta o desfazer
                    <>
                      <p className={frase}>
                        {rotuloDe(encontroAlvo)}{" "}
                        {encontroAlvo.status === "nao_aconteceu" ||
                        encontroAlvo.status === "cancelado"
                          ? "não aconteceu."
                          : "já passou."}
                      </p>
                      <p className={apoio}>
                        {encontroAlvo.status === "nao_aconteceu"
                          ? "Remarque quando puder. Se rolou, desfaça a marcação em Abrir dupla."
                          : encontroAlvo.status === "cancelado"
                            ? "Remarque quando puder. Se rolou, registre."
                            : "Se rolou, registre. Se não, remarque."}
                      </p>
                      <div className={acoes}>
                        {/* nao_aconteceu tem o Desfazer na ficha (undo da
                            marcação); pro cancelado e pro passado o caminho
                            é o registro — o salvarRegistro corrige o status */}
                        {encontroAlvo.status !== "nao_aconteceu" && (
                            <Link
                              data-guia="registrar"
                              href={`/duplas/${dupla.id}/registrar/${encontroAlvo.id}`}
                              className={buttonVariants({ variant: "outline", size: "lg" })}
                            >
                              <ClipboardText size={16} />
                              {ehEsp ? "Registrar sessão" : `Registrar ${encontroAlvo.numero}º encontro`}
                            </Link>
                          )}
                        <AgendarEncontroDialog
                            ocupados={ocupadosDupla}
                          duplaId={dupla.id}
                          numero={proximoNumero}
                          atual={encontroAlvo}
                          sugerido={sugeridoProximo}
                          piso={dupla.iniciada_em ?? undefined}
                          jovemNome={
                            (dupla.mentorado.nome_social ?? dupla.mentorado.nome).split(" ")[0]
                          }
                          trigger={
                            <Button variant={principal} size="lg">
                              <CalendarPlus size={16} />
                              {ehEsp ? "Remarcar sessão" : `Remarcar ${proximoNumero}º encontro`}
                            </Button>
                          }
                        />
                      </div>
                    </>
                  ) : ehEsp ? (
                    // na trilha especialista não existe "agendar o próximo":
                    // toda sessão nasce de um pedido aceito (jovem ou staff)
                    // — o dialog daqui criaria a row que a action recusa
                    <>
                      <p className={frase}>Sem sessão marcada.</p>
                      <p className={apoio}>
                        Quando você aceitar um pedido do jovem ou da coordenação,
                        a sessão aparece aqui.
                      </p>
                    </>
                  ) : (
                    <>
                      <p className={frase}>Marque o {proximoNumero}º encontro</p>
                      <p className={apoio}>
                        {sugeridoProximo
                          ? `Sugerido: ${formatDate(sugeridoProximo)}`
                          : "Data a combinar"}
                      </p>
                      <div className={acoes}>
                        <AgendarEncontroDialog
                            ocupados={ocupadosDupla}
                          duplaId={dupla.id}
                          numero={proximoNumero}
                          atual={encontroAlvo}
                          sugerido={sugeridoProximo}
                          piso={dupla.iniciada_em ?? undefined}
                          jovemNome={
                            (dupla.mentorado.nome_social ?? dupla.mentorado.nome).split(" ")[0]
                          }
                          trigger={
                            <Button variant={principal} size="lg" data-guia="agendar">
                              <CalendarPlus size={16} />
                              Agendar {proximoNumero}º encontro
                            </Button>
                          }
                        />
                      </div>
                    </>
                  )}
                </div>
                {planoPedeResposta && blocoPlano}
              </section>

              {/* pedido de apoio feito pelo próprio mentor: confirma recebimento
                  em tom de acolhida — não o semáforo de risco da coordenação */}
              {saude.pediuApoio && dupla.status !== "encerrada" && dupla.status !== "concluida" && (
                <p className="flex items-start gap-2 text-sm">
                  <HandHeart size={18} aria-hidden className="mt-0.5 shrink-0 text-[var(--warn-text)]" />
                  <span>Apoio solicitado. A coordenação vai entrar em contato com você.</span>
                </p>
              )}

              <div className="divide-y divide-border/60 border-y border-border/60 empty:hidden">
                {blocoPlano && !planoPedeResposta && (
                  <Mais
                    rotulo="Plano pra ficar em dia"
                    resumo={`${semanaPlano!.resumo.feitos} de ${semanaPlano!.resumo.total}`}
                  >
                    {blocoPlano}
                  </Mais>
                )}
                {!semanaPlano && ativa && materiaisDoPasso.length > 0 && (
                  <MateriaisDoEncontro
                    rotulo={
                      ehEsp
                        ? `da sessão ${numeroDisclosure}`
                        : `do ${numeroDisclosure}º encontro`
                    }
                    materiais={materiaisDoPasso}
                  />
                )}
                {pendentes.length > 0 && (
                  <Mais
                    rotulo={pendentes.length === 1 ? "1 combinado aberto" : `${pendentes.length} combinados abertos`}
                    resumo={
                      vencidos > 0 ? (
                        <span className="text-[var(--warn-text)]">
                          {vencidos} {vencidos === 1 ? "vencido" : "vencidos"}
                        </span>
                      ) : undefined
                    }
                  >
                    <ul className="space-y-1">
                      {pendentes.slice(0, 4).map((t) => (
                        // o item marca feito aqui mesmo — a ficha fica a um
                        // toque pelo link
                        <CombinadoCheck
                          key={t.id}
                          id={t.id}
                          duplaId={dupla.id}
                          descricao={t.descricao}
                          prazoLabel={t.prazo ? `até ${formatDate(t.prazo)}` : null}
                          vencido={t.prazo != null && t.prazo < hojeStr}
                        />
                      ))}
                      {pendentes.length > 4 && (
                        <li>
                          <Link
                            href={`/duplas/${dupla.id}#combinados`}
                            className="flex min-h-11 items-center rounded-md text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:pointer-fine:min-h-8"
                          >
                            +{pendentes.length - 4} mais · ver todos
                          </Link>
                        </li>
                      )}
                    </ul>
                  </Mais>
                )}
                {ativa && !suprimirCtaOperacional && faltantes.length > 0 && (
                  <RegistrarRetroativoDialog
                    duplaId={dupla.id}
                    faltantes={faltantes}
                    trigger={
                      <Button variant="ghost" className="h-11 w-full justify-start px-0">
                        {ehEsp ? "Registrar sessão já realizada" : "Registrar encontro já realizado"}
                      </Button>
                    }
                  />
                )}
              </div>
              {/* o mapa vem depois do que fazer: quem abre o app uma vez por
                  semana precisa da ação antes das 16 bolinhas */}
              <div>
              <TrilhaJornada
                quieta
                jornada={jornada}
                statusDupla={dupla.status}
                duplaId={dupla.id}
                sessao={ehEsp}
              />
              </div>
              <MarcoNotifier duplaId={dupla.id} feitos={jornada.feitos} total={jornada.total} sessao={ehEsp} />
            </CardContent>
          </Card>
        );
        return <Fragment key={dupla.id}>{card}</Fragment>;
      })}

      {concluidas.length > 0 && (
        <section aria-labelledby="ciclos-concluidos" className="xl:col-span-2 space-y-3">
          <h2 id="ciclos-concluidos" className="text-lg font-semibold tracking-tight">
            Ciclos concluídos
          </h2>
          {concluidas.map((dupla) => {
            const saude = saudes.get(dupla.id)!;
            const totalDupla = totalDaTrilha(
              dupla.trilha,
              eventosDoCronograma(eventos, dupla.cronograma_id)
            );
            return (
              <div
                key={dupla.id}
                className="relative max-sm:border-t max-sm:border-border/60 max-sm:pt-4 sm:rounded-xl sm:bg-card sm:p-4 sm:shadow-[var(--shadow-border)]"
              >
                {/* mesmo gesto do banner das duplas ativas: o card inteiro
                    navega, o "Abrir dupla" sobe como affordance redundante */}
                <Link
                  href={`/duplas/${dupla.id}`}
                  prefetch={false}
                  aria-label={`Abrir dupla de ${(dupla.mentorado.nome_social ?? dupla.mentorado.nome).split(" ")[0]}`}
                  className="absolute inset-0 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">
                      {dupla.mentorado.nome_social ?? dupla.mentorado.nome}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {SITUACAO_DUPLA_LABEL[situacaoDaDupla(dupla)]} ·{" "}
                      <span className="tabular-nums">
                        {saude.feitos}/{totalDupla}
                      </span>{" "}
                      {dupla.trilha === "especialista" ? "sessões" : "encontros"}
                    </p>
                  </div>
                  <Link
                    href={`/duplas/${dupla.id}`}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "sm" }),
                      "group relative text-muted-foreground"
                    )}
                  >
                    Abrir dupla
                    <CaretRight
                      aria-hidden
                      className="transition-transform group-hover:translate-x-0.5"
                    />
                  </Link>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
