import {
  ArrowSquareOut,
  BookOpen,
  CalendarBlank,
  CalendarPlus,
  CaretDown,
  DownloadSimple,
  FileText,
  HandHeart,
  LinkSimple,
  PencilSimple,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";
import type {
  AvaliacaoLink,
  Encaminhamento,
  Encontro,
  Material,
  RegistroAnexo,
} from "@/lib/types";
import {
  DIFICULDADE_LABEL,
  formatDate,
  formatDateTime,
  linkSeguro,
  podeEntrarAgora,
  registroTardio,
  semanaBounds,
  type PassoGuia,
} from "@/lib/ciclo";
import { hrefMaterial } from "@/lib/materiais";
import { passoRegularizadoVisual } from "@/lib/estado-encontro";
import type { ProximoRegistro } from "@/lib/registro-contexto";
import type { DestinoWA } from "@/components/whatsapp-rapido";
import { WhatsAppRapido } from "@/components/whatsapp-rapido";
import { AvaliacaoBadge } from "@/components/semaforo";
import { CopiarChamada } from "@/components/copiar-chamada";
import { NotaEncontro } from "@/components/nota-encontro";
import { CombinadosEncontro } from "@/components/combinados-encontro";
import {
  AvaliacaoJovemResumo,
  AvaliacaoJovemDetalhe,
  AvaliacaoPendenteLinha,
  EstrelaEspecialistaChip,
} from "@/components/avaliacao-jovem";
import { AgendarEncontroDialog } from "@/components/agendar-encontro-dialog";
import { EditarLinkDialog } from "@/components/editar-link-dialog";
import { NaoAconteceuButton, DesfazerNaoAconteceuButton } from "@/components/nao-aconteceu-button";
import { RegistroFormLazy } from "@/components/registro-form-lazy";
import {
  EncontroDisclosure,
  EncontroDisclosurePar,
} from "@/components/encontro-disclosure";
import {
  RegistroInline,
  RegistroInlinePanel,
  RegistroInlineTrigger,
} from "@/components/registro-inline";
import { EditarRegistro } from "@/components/editar-registro";
import { RevelarApos } from "@/components/revelar-apos";
import { ResolverApoioButton } from "@/components/resolver-apoio-button";
import { RegistroView } from "@/components/registro-view";
import { AnexosRegistro } from "@/components/anexos-registro";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Linha de um encontro na aba Encontros: disco numerado, datas, ações da
 *  pendência e o registro (resumo + corpo sob disclosure). O id do card é
 *  `registrar-{encontro.id}` — âncora dos deep links e do RegistroInline. */
export function EncontroRow({
  passo,
  encontro,
  tentativasFalhas = 0,
  duplaId,
  souMentor,
  podeEditar,
  podeMarcar,
  ativa,
  souCoord,
  autorId,
  podeAnexar,
  podeRemoverAnexos,
  anexos,
  materiais,
  combinados,
  combinadosPendentes,
  nota,
  combinadosDoNumero,
  combinadosAnteriores,
  apoioDestinos,
  linkAvaliacao,
  estrelaJovem,
  piso,
  ocupadosAgenda,
  ehEsp,
  urlBase,
  jovemNome,
  jovemWhatsapp,
  jornadaViva,
  lacunaAnterior,
  autorNome,
  proximosRegistros,
  cobertura,
  sessaoGrupo,
  ancora,
  regularizado = false,
  agoraMs,
  registroPrimario = true,
}: {
  /** Passo do guia da trilha (data sugerida no DPP; sem data no especialista). */
  passo: PassoGuia;
  encontro: Encontro | null;
  /** Tentativas furadas que miraram este passo antes da exibida — a linha
   *  conta o caminho ("1 tentativa anterior não aconteceu"), trilha esp. */
  tentativasFalhas?: number;
  duplaId: string;
  /** O visitante é o mentor da dupla — o "entrar na chamada" é gesto dele;
   *  coord/sup (e qualquer outro) copiam o link. Distinto de podeEditar:
   *  dupla pausada não edita mas o mentor dela ainda entra na call. */
  souMentor: boolean;
  podeEditar: boolean;
  podeMarcar: boolean;
  /** Dupla ativa — badge "sem registro" só aparece quando alguém ainda pode agir. */
  ativa: boolean;
  souCoord: boolean;
  autorId: string;
  podeAnexar: boolean;
  podeRemoverAnexos: boolean;
  anexos: RegistroAnexo[];
  materiais: Material[];
  /** Todos os combinados da dupla — a linha filtra por registro_id pro
   *  registro exibido e pro form de edição. */
  combinados: Encaminhamento[];
  combinadosPendentes: Encaminhamento[];
  /** Anotação/plano do mentor pra esse nº do ciclo — null = sem nota. */
  nota: string | null;
  /** Combinados deste nº do guia (0157: registro + preparo, os dois
   *  responsáveis). */
  combinadosDoNumero: Encaminhamento[];
  /** Pendentes de nºs anteriores — carry-over taggeado "do Nº encontro". */
  combinadosAnteriores: Encaminhamento[];
  /** Destinos do nudge do pedido de apoio (só o mentor — o pedido é dele).
   *  Vazio pro próprio mentor: WhatsAppRapido some sozinho. */
  apoioDestinos: DestinoWA[];
  /** Link tokenizado deste encontro (0071) — só a coordenação recebe a
   *  lista (policy coord-only); pros demais chega null. */
  linkAvaliacao: AvaliacaoLink | null;
  /** Estrela que o jovem deu nesta sessão de especialista — da view
   *  definer (só o número); null pra qualquer outro papel. */
  estrelaJovem: number | null;
  /** YYYY-MM-DD do início da dupla — piso de data do dialog de remarcar. */
  piso?: string;
  ocupadosAgenda?: import("@/lib/sugestoes-encontro").OcupadoRotulado[];
  /** Trilha especialista — o remarcar da linha se lê "sessão de especialista". */
  ehEsp: boolean;
  /** Origem pública (NEXT_PUBLIC_SITE_URL) — monta o /avaliar/<token>. */
  urlBase: string;
  jovemNome: string;
  jovemWhatsapp: string | null;
  /** Dupla viva (ativa|pausada) — destrava as ações de link da pendência
   *  de avaliação; fechada deixa só o aviso como fato. */
  jornadaViva: boolean;
  /** Nº do primeiro passo ainda pendente, quando anterior a este — gera a
   *  explicação da lacuna no "Agendar" de um passo fora de ordem (o híbrido:
   *  não restringe, mas sempre diz o que está aberto antes). */
  lacunaAnterior?: number | null;
  /** Nome de quem vê — assina o convite de avaliação pro jovem. */
  autorNome?: string;
  /** Fila de encontros devendo registro, em ordem de nº (sessão dupla,
   *  REALIZA-397) — o pós-save oferece "Registrar o Nº também?" pro
   *  primeiro que a sessão não cobriu. */
  proximosRegistros?: ProximoRegistro[] | null;
  /** Passos do guia que a sessão pode cobrir junto do registro (007 US11)
   *  — a mesma régua que o salvarRegistro revalida no servidor. */
  cobertura?: { numero: number; titulo: string }[] | null;
  /** Demais membros do grupo sessao_id deste encontro (sessão planejada,
   *  018): o form os mostra travados na cobertura. */
  sessaoGrupo?: { numero: number; titulo: string }[] | null;
  /** Âncora da sessão combinada que cobre ESTE encontro (018): o registro
   *  e a avaliação do jovem moram nela — a linha mostra os da sessão, não
   *  "pendente" fantasma. Só chega quando o próprio não tem registro. */
  ancora?: Encontro | null;
  /** Passo coberto por regularização ativa da dupla (031) — mesmo quando não
   *  há row criada, não deve cobrar agendamento/registro nem parecer realizado. */
  regularizado?: boolean;
  /** Referência de instante para separar agendado futuro de limbo vencido. */
  agoraMs?: number;
  /** Só o registro em aberto mais antigo vem preenchido. */
  registroPrimario?: boolean;
}) {
  const feito = encontro?.status === "realizado";
  const naoAconteceu = encontro?.status === "nao_aconteceu";
  // agendado/remarcado com horário marcado = compromisso firmado — o disco
  // ganha o tom da trilha; "a combinar" segue neutro (é só o passo do guia)
  const marcado =
    (encontro?.status === "agendado" || encontro?.status === "remarcado") &&
    !!encontro.data_hora;
  // sessão combinada (018): coberto = a âncora carrega o registro da sessão
  // e ele vale por este nº — mesma régua do cobertosDaDupla, já resolvida
  // na página
  const ancoraDaSessao = encontro?.registro == null ? (ancora ?? null) : null;
  const coberto = ancoraDaSessao?.registro != null;
  const reg = encontro?.registro ?? ancoraDaSessao?.registro ?? null;
  // Precedência factual: realizado + registro/cobertura e agendado futuro
  // vencem a regularização. Nos demais casos (sem row, limbo, realizado sem
  // registro, não aconteceu/cancelado), a regularização coloca em estado neutro.
  const cobertosLinha =
    coberto && encontro ? new Map([[encontro.numero, ancoraDaSessao!.numero]]) : undefined;
  const ehRegularizado = passoRegularizadoVisual(
    encontro,
    regularizado,
    cobertosLinha,
    agoraMs
  );
  // avaliação do jovem: uma por sessão, na âncora (0228) — o coberto lê a
  // da sessão
  const avaliacaoJovem =
    encontro?.avaliacao_jovem ?? ancoraDaSessao?.avaliacao_jovem ?? null;
  // combinados gravados por ESTE registro — alimentam a view do card e o
  // form de edição (que devolve os ids de banco pro salvarRegistro casar)
  const combinadosDoRegistro = reg
    ? combinados.filter((c) => c.registro_id === reg.id)
    : [];
  // realizado sem registro — a dupla deve o follow-up; marca a linha em warn
  // suave. Em dupla pausada/encerrada ninguém pode registrar: a badge e a
  // lavagem viram ruído de algo sem saída e são suprimidas
  const registroPendente = feito && !reg && ativa && !ehRegularizado;
  // realizado_em ≠ data_hora: aconteceu em data diferente da agendada/registrada
  const diverge =
    feito && encontro?.realizado_em != null && encontro.realizado_em !== encontro.data_hora;
  // material do encontro: com destino (arquivo oficial ou url) vira chip; sem, só o título muted
  const material = materiais.find((m) => m.path || m.url) ?? materiais[0] ?? null;
  const materiaisComDestino = materiais.filter((m) => m.path || linkSeguro(m.url));
  // doc nativo navega na mesma aba e carrega a ficha no ?dupla= — o
  // "Abrir instrumento" do documento volta pra esta dupla (REALIZA-386);
  // arquivo/storage e url externa seguem em aba nova
  const ehDoc = (m: Material) => m.path?.startsWith("doc:") ?? false;
  const hrefDoMaterial = (m: Material) => {
    const h = hrefMaterial(m);
    // &encontro= deixa o "Voltar" do documento cair neste ponto da lista
    return h && ehDoc(m)
      ? `${h}?dupla=${duplaId}${encontro ? `&encontro=${encontro.id}` : ""}`
      : h;
  };
  const materialHref = material ? hrefDoMaterial(material) : null;
  // a chamada é a ação nº1 na janela do encontro (QW5: 30 min antes a 2h
  // depois — mesma régua da home/agenda do jovem) — vira CTA primário;
  // fora da janela fica link de apoio comum
  const chamadaAgora =
    (encontro?.status === "agendado" || encontro?.status === "remarcado") &&
    podeEntrarAgora(encontro.data_hora);
  // registro feito mais de 3 dias depois do encontro → "registro tardio"
  const tardio = reg != null && registroTardio(reg, encontro);
  // CTA e form de registro: realizado libera na hora; pros demais status
  // (agendado vencido, não-aconteceu) só depois do horário — RevelarApos cobre
  // a aba que ficou aberta atravessando o encontro, sem depender de re-render.
  // O wrapper é o MESMO em todo status com data: se o save vira "realizado" e
  // o refresh troca RevelarApos por nó cru, o subtree remonta e o posSave
  // morre na mesma corrida do gate !reg — no realizado o from é realizado_em
  // (sempre passado: revela na hora mesmo com data_hora futura divergente)
  const liberadoNoHorario = (node: React.ReactNode) => {
    const desde =
      encontro?.status === "realizado"
        ? (encontro.realizado_em ?? encontro.data_hora)
        : encontro?.data_hora;
    return desde ? (
      <RevelarApos from={desde}>{node}</RevelarApos>
    ) : encontro?.status === "realizado" ? (
      node
    ) : null;
  };
  const podeRegistrar = !!(encontro && !reg && podeEditar && !ehRegularizado);
  // remarcar e trocar o link são gestos do encontro em aberto — o servidor
  // aceita reagendar remarcado/nao_aconteceu/cancelado via `atual` (só
  // realizado é barrado), então a linha oferece o mesmo caminho da agenda;
  // a coord (e o sup) copia o link, nunca edita
  const emAberto =
    encontro?.status === "agendado" ||
    encontro?.status === "remarcado" ||
    encontro?.status === "nao_aconteceu" ||
    encontro?.status === "cancelado";
  const podeRemarcar = emAberto && podeEditar && !ehRegularizado;
  // passo ainda sem row: a linha também oferece o agendamento (o dialog
  // cobre os dois sentidos — data futura agenda, passada vira retroativo)
  // e avisa quando um passo anterior segue pendente. Antes a linha ficava
  // muda e o único caminho era o cabeçalho, que só opera o alvo
  const podeAgendarPasso = encontro == null && souMentor && ativa && !ehRegularizado;
  const podeMarcarNao =
    (encontro?.status === "agendado" || encontro?.status === "remarcado") &&
    podeMarcar &&
    !ehRegularizado &&
    !!encontro.data_hora;
  // chamada de encontro vencido não leva a lugar nenhum: some o link e o
  // editar. A janela do podeEntrarAgora (até 2h depois) ainda conta
  const vencido =
    !chamadaAgora &&
    (feito ||
      (encontro?.data_hora != null &&
        agoraMs != null &&
        new Date(encontro.data_hora).getTime() < agoraMs &&
        !podeEntrarAgora(encontro.data_hora, new Date(agoraMs))));
  const link = vencido ? null : linkSeguro(encontro?.link);
  const podeTrocarLink = podeRemarcar && !vencido;
  const temStatus = ehRegularizado || registroPendente || !!reg?.precisa_apoio;
  const temAcoes =
    podeRegistrar ||
    (!!link && souMentor && chamadaAgora) ||
    podeRemarcar ||
    podeAgendarPasso ||
    podeMarcarNao ||
    (naoAconteceu && podeMarcar && !ehRegularizado) ||
    (!!reg?.precisa_apoio && (souCoord || apoioDestinos.length > 0));
  // linha 1 (data + situação): a 1ª cláusula é a semana que o guia sugere,
  // rotulada — sem o rótulo a data solta não dizia de onde vinha, e a
  // sugestão é de semana, não de terça (REALIZA-343). Depois de realizado
  // sem divergência ela é ruído e a linha abre direto no "realizado {data}"
  // (§4). Join com " · " evita separador órfão
  // "02/11": o ano já é o do ciclo e alongava a linha (formatDiaMes traz ano)
  const diaMesCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const semanaSugerida = passo.data
    ? semanaBounds(new Date(`${passo.data}T12:00:00`))
    : null;
  const linha1 = encontro?.data_hora
    ? `${
        feito && !diverge
          ? "Realizado em"
          : encontro.status === "cancelado"
            ? "Cancelado, era em"
            : vencido
              ? "Estava marcado para"
              : "Agendado para"
      } ${formatDateTime(encontro.data_hora)}${naoAconteceu ? ". Não aconteceu" : ""}`
    : [
        !feito &&
          semanaSugerida &&
          `Sugestão do guia: semana de ${diaMesCurto(semanaSugerida.seg)} a ${diaMesCurto(semanaSugerida.dom)}`,
        naoAconteceu && "Não aconteceu",
      ]
        .filter(Boolean)
        .join(". ");
  // linha 2 (secundários — só quando existe): contexto que não é o estado do
  // encontro — divergência de data, origem externa, motivo da remarcação,
  // material sem destino e o foco do passo (trilha especialista)
  const linha2 = [
    diverge && `aconteceu em ${formatDate(encontro?.realizado_em)}`,
    encontro?.origem === "externo" && "marcado por fora do painel",
    encontro?.motivo_reagendamento && `remarcado: ${encontro.motivo_reagendamento}`,
    coberto &&
      `registrado junto com o ${ancoraDaSessao!.numero}º encontro`,
    tentativasFalhas > 0 &&
      `${tentativasFalhas === 1 ? "1 tentativa anterior não aconteceu" : `${tentativasFalhas} tentativas anteriores não aconteceram`}`,
    !materialHref &&
      material &&
      `${material.titulo}${materiais.length > 1 ? ` +${materiais.length - 1}` : ""}`,
    passo.foco,
  ]
    .filter(Boolean)
    .join(" · ");
  // resumo do registro na linha colapsada: tema (com ferramenta) é a leitura
  // mais rápida; atividades ou reflexões cobrem registro sem tema
  const regPreview = reg
    ? (reg.tema
        ? `${reg.tema}${reg.ferramenta ? ` · ${reg.ferramenta}` : ""}`
        : null) ??
      (reg.atividades.length > 0 ? reg.atividades.join(", ") : null) ??
      reg.reflexoes
    : null;

  // segunda linha do resumo do registro: sinais que antes só apareciam no
  // corpo expandido
  const resumoRegistro = reg
    ? [
        reg.dificuldade &&
          reg.dificuldade !== "nenhuma" &&
          `dificuldade: ${DIFICULDADE_LABEL[reg.dificuldade].toLowerCase()}`,
        tardio && "registrado depois",
        combinadosDoRegistro.length > 0 &&
          `${combinadosDoRegistro.length} ${combinadosDoRegistro.length === 1 ? "combinado" : "combinados"}`,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

  const card = (
    <div
      id={encontro ? `registrar-${encontro.id}` : undefined}
      className={cn(
        // border-transparent: a borda fica reservada pro estado; quem desenha
        // a aresta no estado normal é o anel do shadow-border
        "scroll-mt-20 overflow-clip rounded-xl border border-transparent bg-card shadow-[var(--shadow-border)]",
        reg?.precisa_apoio
          ? "border-[var(--danger)]/50"
          : registroPendente && "border-[var(--warn)]/50"
      )}
    >
      <div
        // #encontro-<id>: âncora de leitura (só rola — usada pelos CTAs
        // "Remarcar na ficha"); #registrar-<id> no card abre o form além
        // de rolar, por isso são dois ids em elementos distintos
        id={encontro ? `encontro-${encontro.id}` : undefined}
        className={cn(
          "flex scroll-mt-20 items-start gap-3 px-4 py-3.5",
          registroPendente && "bg-[var(--warn)]/5"
        )}
      >
        <span
          className={cn(
            // disco do nº do encontro — regularizado por resumo = neutro tracejado
            // (nunca lime/ok); lime cheio = aconteceu factualmente; lime de contorno =
            // compromisso firmado (agendado/remarcado); muted = passo sem data; riscado = não aconteceu
            "-mt-1 grid size-8 shrink-0 place-items-center rounded-full font-mono text-xs font-semibold tabular-nums",
            ehRegularizado
              ? "border border-dashed border-muted-foreground/50 bg-muted text-muted-foreground"
              : feito
                ? "bg-[var(--brand-lime)] text-[var(--brand-ink)]"
                : naoAconteceu
                  ? "bg-muted text-muted-foreground line-through"
                  : marcado
                    ? "bg-[var(--brand-lime)]/20 text-foreground ring-1 ring-[var(--brand-lime)]/60"
                    : "bg-muted text-muted-foreground"
          )}
        >
          {passo.numero}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium line-clamp-2">{passo.titulo}</p>
          <p className="text-xs text-muted-foreground">
            {linha1 || "Data a combinar"}
          </p>
          {linha2 && (
            <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2 first-letter:uppercase">
              {linha2}
            </p>
          )}
          {temStatus && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {ehRegularizado && (
                <Badge
                  variant="outline"
                  className="gap-1 border-border bg-muted text-muted-foreground"
                >
                  <FileText aria-hidden size={12} />
                  Regularizado por resumo
                </Badge>
              )}
              {registroPendente && (
                <Badge variant="outline" className="border-[var(--warn)] text-[var(--warn-text)]">
                  registro pendente
                </Badge>
              )}
              {reg?.precisa_apoio && !souCoord && (
                <Badge variant="outline" className="border-[var(--danger)] text-[var(--danger-text)]">
                  <HandHeart size={13} /> apoio solicitado
                </Badge>
              )}
            </div>
          )}

          {/* a decisão do encontro: a primária, depois remarcar e o "não
              aconteceu" */}
          {temAcoes && (
            <div className="mt-2.5 flex flex-wrap items-center gap-2 max-sm:[&>*]:grow">
              {encontro && !reg && podeEditar && !ehRegularizado &&
                liberadoNoHorario(
                  <RegistroInlineTrigger
                    encontroId={encontro.id}
                    primario={registroPrimario && !naoAconteceu}
                    rotulo={ehEsp ? "Registrar sessão" : undefined}
                  />
                )}
              {/* entrar é da dupla; quem monitora copia (linha de baixo) */}
              {link && souMentor && chamadaAgora && (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={buttonVariants({ size: "sm" })}
                >
                  <VideoCamera />
                  Entrar na chamada
                </a>
              )}
              {/* remarcar mora na linha do próprio encontro — vale pro agendado
                  futuro E pro já passado (limbo): a action move a fonte passada
                  pra um alvo futuro; nº = a tentativa na trilha esp */}
              {podeRemarcar && encontro && (
                <AgendarEncontroDialog
                  duplaId={duplaId}
                  numero={encontro.numero}
                  atual={encontro}
                  piso={piso}
                  jovemNome={jovemNome}
                  ocupados={ocupadosAgenda}
                  rotulo={ehEsp ? "sessão de especialista" : undefined}
                  trigger={
                    <Button
                      variant="outline"
                      size="sm"
                      data-telemetry-alvo="agendar-encontro"
                    >
                      <CalendarBlank size={16} />
                      {ehEsp ? "Remarcar sessão" : "Remarcar encontro"}
                    </Button>
                  }
                />
              )}
              {/* o botão só vale depois do horário — RevelarApos faz ele aparecer
                  pra quem ficou com a aba aberta atravessando o encontro */}
              {podeMarcarNao && encontro && (
                <RevelarApos from={encontro.data_hora!}>
                  <NaoAconteceuButton encontroId={encontro.id} duplaId={duplaId} />
                </RevelarApos>
              )}
              {encontro && naoAconteceu && podeMarcar && !ehRegularizado && (
                <DesfazerNaoAconteceuButton encontroId={encontro.id} duplaId={duplaId} />
              )}
              {podeAgendarPasso && (
                <AgendarEncontroDialog
                  duplaId={duplaId}
                  numero={passo.numero}
                  atual={null}
                  // a defasado step (official date < dupla start) gets
                  // no suggestion: clamping to the piso lands in the
                  // past and the dialog would open "Registrar" on a
                  // "Agendar" gesture
                  sugerido={
                    passo.data && (!piso || passo.data >= piso)
                      ? passo.data
                      : undefined
                  }
                  piso={piso}
                  jovemNome={jovemNome}
                  ocupados={ocupadosAgenda}
                  rotulo={ehEsp ? "sessão de especialista" : undefined}
                  trigger={
                    <Button
                      variant="outline"
                      size="sm"
                      data-telemetry-alvo="agendar-encontro"
                    >
                      <CalendarPlus size={16} />
                      {ehEsp ? "Agendar sessão" : "Agendar encontro"}
                    </Button>
                  }
                />
              )}
              {reg?.precisa_apoio && souCoord && (
                <ResolverApoioButton registroId={reg.id} duplaId={duplaId} />
              )}
              {/* o pedido partiu do mentor — a resposta de coord/sup é chamar
                  ele direto, junto do resolver/badge */}
              {reg?.precisa_apoio && (
                <WhatsAppRapido duplaId={duplaId} destinos={apoioDestinos} />
              )}
            </div>
          )}
          {podeAgendarPasso && lacunaAnterior != null && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              O {lacunaAnterior}º ainda está pendente, mas você pode agendar este
              mesmo assim.
            </p>
          )}

          {/* apoio do encontro: material, chamada e link */}
          {(link || materialHref || podeTrocarLink) && (
            <div className="-ml-2.5 mt-1 flex flex-wrap items-center gap-x-1 gap-y-1">
              {link &&
                (souMentor ? (
                  !chamadaAgora && (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "sm" }),
                        "text-muted-foreground"
                      )}
                    >
                      <VideoCamera />
                      Link da chamada
                    </a>
                  )
                ) : (
                  <CopiarChamada url={link} />
                ))}
              {podeTrocarLink && encontro && (
                <EditarLinkDialog
                  encontroId={encontro.id}
                  linkAtual={encontro.link}
                  trigger={
                    <Button variant="ghost" size="sm" className="text-muted-foreground">
                      {linkSeguro(encontro.link) ? <PencilSimple /> : <LinkSimple />}
                      {linkSeguro(encontro.link)
                        ? "Editar link da chamada"
                        : "Adicionar link da chamada"}
                    </Button>
                  }
                />
              )}
              {/* um material abre direto; mais de um vira lista — o "+N"
                  antes prometia vários e abria só o primeiro */}
              {materialHref && materiaisComDestino.length <= 1 && (
                <a
                  href={materialHref}
                  {...(ehDoc(material!)
                    ? {}
                    : { target: "_blank", rel: "noopener noreferrer" })}
                  className={cn(
                    buttonVariants({ variant: "ghost", size: "sm" }),
                    "text-muted-foreground"
                  )}
                >
                  <BookOpen />
                  Material de apoio
                </a>
              )}
                {materiaisComDestino.length > 1 && (
                  <Popover>
                    <PopoverTrigger
                      className={cn(
                        buttonVariants({ variant: "ghost", size: "sm" }),
                        "text-muted-foreground"
                      )}
                    >
                      <BookOpen />
                      Material de apoio ({materiaisComDestino.length})
                    </PopoverTrigger>
                    <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] p-2">
                      <PopoverTitle className="px-2 pb-1 pt-1 text-sm font-semibold">
                        Material de apoio
                      </PopoverTitle>
                      <ul className="max-h-80 divide-y divide-border/60 overflow-y-auto">
                        {materiaisComDestino.map((m) => {
                          // o ícone diz o que abre: documento daqui, arquivo
                          // pra baixar ou página de fora
                          const Icone = ehDoc(m)
                            ? FileText
                            : m.path
                              ? DownloadSimple
                              : ArrowSquareOut;
                          return (
                            <li key={m.id}>
                              <a
                                href={hrefDoMaterial(m)!}
                                {...(ehDoc(m)
                                  ? {}
                                  : { target: "_blank", rel: "noopener noreferrer" })}
                                className="flex min-h-12 items-center gap-2.5 px-2 py-1.5 text-sm leading-snug transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                              >
                                <Icone aria-hidden size={16} className="shrink-0 text-muted-foreground" />
                                <span className="min-w-0 line-clamp-2">{m.titulo}</span>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </PopoverContent>
                  </Popover>
                )}
            </div>
          )}
        </div>
      </div>

      {/* registro salvo = histórico: linha-resumo (apoio, avaliação, tema) +
          disclosure pro corpo completo. Os dois blocos nascem FECHADOS: a
          ficha é índice, o caminho de escrita é a rota dedicada. O par
          segura UM estado pros dois lados — um clique abre registro e
          avaliação juntos (FR-007), e o deep link #registrar-{id} segue
          abrindo os dois */}
      {encontro &&
      (reg != null ||
        (feito &&
          (avaliacaoJovem != null ||
            (!ehRegularizado && !souMentor && estrelaJovem == null)))) ? (
        <EncontroDisclosurePar encontroId={encontro.id}>
        <div className="grid lg:grid-cols-2 lg:[&>:only-child]:col-span-2">
          {reg && encontro && (
            <div className="space-y-2">
              <EncontroDisclosure
                encontroId={encontro.id}
                className="border-t border-border/60 bg-muted/50 shadow-[var(--shadow-inset)]"
                summary={
                  <>
                    <span className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-foreground">
                      Registro
                    </span>
                    {reg.precisa_apoio && (
                      <HandHeart
                        size={13}
                        aria-label="Apoio solicitado"
                        className="shrink-0 text-[var(--danger-text)]"
                      />
                    )}
                    {reg.avaliacao && <AvaliacaoBadge avaliacao={reg.avaliacao} />}
                    {/* o resumo fechado carrega o que chama atenção sem
                        expandir: o texto em até 2 linhas + dificuldade,
                        tardio e combinados (REALIZA-343) */}
                    <span className="min-w-0 flex-1 text-xs text-muted-foreground">
                      {regPreview && (
                        <span className="line-clamp-2 text-foreground">{regPreview}</span>
                      )}
                      {resumoRegistro && (
                        <span className="mt-0.5 block truncate">{resumoRegistro}</span>
                      )}
                    </span>
                    <CaretDown
                      size={13}
                      aria-hidden
                      className="ml-auto shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
                    />
                  </>
                }
              >
                <div className="space-y-2 px-4 pb-3.5 pt-1 text-sm">
                  <RegistroView
                    reg={reg}
                    tardio={tardio}
                    anexos={
                      <AnexosRegistro
                        registroId={reg.id}
                        duplaId={duplaId}
                        autorId={autorId}
                        podeAnexar={podeAnexar}
                        podeRemover={podeRemoverAnexos}
                        anexos={anexos}
                      />
                    }
                  />
                  {/* a edição mora na linha da âncora — o registro é dela;
                      duplicar o gesto aqui abriria o form com o encontro
                      errado como contexto */}
                  {podeEditar && !coberto && (
                    <div className="pt-1">
                      <EditarRegistro
                        encontroId={encontro.id}
                        duplaId={duplaId}
                        evento={passo}
                        trilha={ehEsp ? "especialista" : "dpp"}
                        registro={reg}
                        combinados={combinadosDoRegistro}
                      />
                    </div>
                  )}
                </div>
              </EncontroDisclosure>
            </div>
          )}
          {/* pro mentor, ausência não diz nada: a resposta pode existir e não
              ter sido liberada. Só o especialista, que vê a nota de cada
              sessão, sabe quando não há */}
          {feito && (avaliacaoJovem != null || !souMentor || (ehEsp && estrelaJovem == null)) && (
            <div className="space-y-2">
              {avaliacaoJovem ? (
                <EncontroDisclosure
                  encontroId={encontro.id}
                  className={cn(
                    "border-t border-border/60",
                    avaliacaoJovem.pedir_apoio
                      ? "bg-[var(--danger)]/5"
                      : "bg-muted/50"
                  )}
                  summary={
                    <>
                      <AvaliacaoJovemResumo avaliacao={avaliacaoJovem} />
                      <CaretDown
                        size={13}
                        aria-hidden
                        className="shrink-0 text-muted-foreground transition-transform group-data-[panel-open]:rotate-180"
                      />
                    </>
                  }
                >
                  <div className="px-4 pb-3.5 pt-1 text-sm">
                    <AvaliacaoJovemDetalhe
                      avaliacao={avaliacaoJovem}
                      duplaId={duplaId}
                      souCoord={souCoord}
                      liberadaProMentor={souMentor}
                    />
                  </div>
                </EncontroDisclosure>
              ) : !souMentor && estrelaJovem == null ? (
                <AvaliacaoPendenteLinha
                  link={linkAvaliacao}
                  urlBase={urlBase}
                  jovemNome={jovemNome}
                  jovemWhatsapp={jovemWhatsapp}
                  numero={passo.numero}
                  sessao={ehEsp}
                  souCoord={souCoord}
                  duplaId={duplaId}
                  jornadaViva={jornadaViva}
                  autorNome={autorNome}
                />
              ) : (
                <p className="flex h-full items-center border-t border-border/60 px-4 py-2.5 text-xs text-muted-foreground">
                  {ehEsp
                    ? "Sem avaliação do jovem para esta sessão."
                    : "Sem avaliação do jovem para este encontro."}
                </p>
              )}
            </div>
          )}
        </div>
        </EncontroDisclosurePar>
      ) : null}
      {/* combinados logo abaixo do registro (0157): uma lista só, a do
          registro e a do preparo, marcável aqui mesmo — quem acabou de ler
          o registro não precisa ir à aba Combinados pra dar baixa */}
      <div className="border-t border-border/60 px-4 py-0.5 empty:hidden">
        <CombinadosEncontro
          duplaId={duplaId}
          numero={passo.numero}
          sessao={ehEsp}
          itens={combinadosDoNumero}
          pendentesAnteriores={combinadosAnteriores}
          jovemNome={jovemNome.split(" ")[0] || "Mentorado"}
          podeEditar={podeEditar}
          podeMarcar={podeMarcar}
        />
      </div>
      {/* anotação do mentor — DEPOIS do registro e dos combinados: quem
          volta a um encontro procura primeiro o que foi registrado
          (REALIZA-343). Pra quem não edita (coord/sup, dupla inativa) a
          nota existente vira leitura */}
      {(podeEditar || nota) && (
        <div
          className={cn(
            "border-t border-border/60 px-4",
            podeEditar ? "py-0.5" : "py-3"
          )}
        >
          <NotaEncontro
            duplaId={duplaId}
            numero={passo.numero}
            sessao={ehEsp}
            nota={nota}
            somenteLeitura={!podeEditar}
          />
        </div>
      )}

      {/* especialista: só a estrela — a view definer é o recorte inteiro */}
      {feito && estrelaJovem != null && (
        <div className="border-t border-border/60 px-4 py-2.5">
          <EstrelaEspecialistaChip estrelas={estrelaJovem} />
        </div>
      )}

      {/* o painel NÃO desmonta quando o registro chega — o refresh pós-save
          o entrega com o posSave ainda na tela e derrubar o subtree matava
          a oferta "registrar o próximo também". Com reg o form se recusa a
          renderizar (o salvo é do RegistroDetails) e o empty:hidden do
          painel colapsa a faixa */}
      {/* coberto já tem o registro da sessão — o form dele não existe;
          quem registra é a linha da âncora */}
      {encontro && podeEditar && !coberto && !ehRegularizado &&
        liberadoNoHorario(
          <RegistroInlinePanel
            encontroId={encontro.id}
            className={cn(
              // região inset do card — poço afundado na superfície, mesma
              // gramática do bloco de reg acima; em registro pendente, a
              // lavagem warn da linha continua aqui
              "border-t border-border/60 px-4 py-4 shadow-[var(--shadow-inset)]",
              registroPendente ? "bg-[var(--warn)]/5" : "bg-muted/50"
            )}
          >
            <RegistroFormLazy
              encontroId={encontro.id}
              duplaId={duplaId}
              evento={passo}
              trilha={ehEsp ? "especialista" : "dpp"}
              registro={reg ?? null}
              encontroDataHora={encontro.data_hora}
              combinadosPendentes={combinadosPendentes}
              // telemetria (REALIZA-217): o encontro "externo" nasceu no
              // fluxo retroativo — a sessão do form é catch-up, não novo
              origem={encontro.origem === "externo" ? "retroativo" : "novo"}
              proximosRegistros={proximosRegistros}
              cobertura={cobertura}
              sessaoGrupo={sessaoGrupo}
            />
          </RegistroInlinePanel>
        )}
    </div>
  );

  // um form de registro aberto por vez: o provider lê o hash #registrar-{id}
  // (mesma âncora do CTA da linha e dos deep-links) e fecha os irmãos.
  // Desmontar quando o registro chega no refresh pós-action derrubava o
  // card inteiro — posSave, rascunho e foco — no meio da corrida do save
  return encontro && podeEditar ? (
    <RegistroInline encontroId={encontro.id}>{card}</RegistroInline>
  ) : (
    card
  );
}
