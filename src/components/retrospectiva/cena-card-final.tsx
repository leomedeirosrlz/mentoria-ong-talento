"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowDown,
  Check,
  ShareNetwork,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CarrosselDeSlides } from "@/components/destaques/banner-carousel";
import {
  imprimirCartaz,
  garantirFonteMarca,
  prismaDoCartaz,
  modelosDaEdicao,
  tintaDoCartaz,
  trocarTinta,
  type ModeloCartaz,
  type PreferenciasCartaz,
} from "./cartaz-impresso";
import { medidaDeTempo, type EncontroStory, type DadosStories } from "@/lib/retrospectiva-stories";
import styles from "./cartaz.module.css";
import { BotaoShader } from "./botao-shader";

interface Props {
  parado: boolean;
  dados: DadosStories;
  lembrancaEscolhida: EncontroStory | null;
  onMudarLembranca: (encontro: EncontroStory | null) => void;
  preferencias: PreferenciasCartaz;
  onAjustar: (valores: Partial<PreferenciasCartaz>) => void;
}

function baixar(arquivo: File) {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = arquivo.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function nomeArquivoCartaz(
  modelo: ModeloCartaz,
  formato: PreferenciasCartaz["formato"],
) {
  return `realiza-${modelo}-${formato.replace(":", "x")}.png`;
}

function ehCancelamentoShare(erro: unknown) {
  return (
    (erro instanceof Error ||
      (typeof DOMException !== "undefined" && erro instanceof DOMException)) &&
    erro.name === "AbortError"
  );
}

type CachePng = {
  modelo: ModeloCartaz;
  formato: PreferenciasCartaz["formato"];
  nome: boolean;
  lembranca: boolean;
  cor: string | undefined;
  escolhida: EncontroStory | null;
  dados: DadosStories;
  arquivo: File;
};

function Prova({
  dados,
  lembranca,
  preferencias,
  modelo,
  nome,
  ativo,
  selecionar,
  mudarCor,
  parado,
}: {
  parado: boolean;
  dados: DadosStories;
  lembranca: EncontroStory | null;
  preferencias: PreferenciasCartaz;
  modelo: ModeloCartaz;
  nome: string;
  ativo: boolean;
  selecionar: () => void;
  mudarCor: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const anterior = useRef<HTMLCanvasElement>(null);
  const ultimaTinta = useRef<string | null>(null);
  const { formato, nome: comNome, lembranca: comLembranca } = preferencias;
  const paleta = preferencias.cores?.[modelo];
  const tinta = tintaDoCartaz(modelo, preferencias.cores);
  const tempo = medidaDeTempo(dados.minutosEmDupla);
  const descrever = () => {
    switch (modelo) {
      case "combinados": {
        const n = dados.combinados.filter(c => c.status === "feito").length;
        return n === 1 ? "Um combinado cumprido" : `${n} combinados cumpridos`;
      }
      case "perfil":
        return dados.conversas.persona?.nome;
      case "tempo":
        return tempo ? `${tempo.valor} ${tempo.legenda}` : "";
      case "data":
        return dados.encontros[0]?.dataCurta;
      case "assuntos":
        return dados.conversas.assuntos
          .slice(0, 3)
          .map((a) => a.tema)
          .join(", ");
      case "lembranca":
        return comLembranca
          ? (lembranca ?? dados.encontros[0])?.tema
          : "Data do encontro";
      case "resumo":
        return `${dados.encontrosRealizados} encontros${tempo ? ` e ${tempo.valor} ${tempo.legenda}` : ""}`;
    }
  };
  useLayoutEffect(() => {
    let presente = true;
    let transicao: Animation | undefined;
    const folha = anterior.current;
    const prova = ref.current;
    // A tinta anterior fica só pelo tempo da passagem. O arquivo sempre sai da prova nova.
    if (ativo && !parado && ultimaTinta.current && ultimaTinta.current !== tinta.nome && folha && prova) {
      folha.width = Math.max(1, Math.round(prova.clientWidth * 1.5));
      folha.height = Math.max(1, Math.round(prova.clientHeight * 1.5));
      folha.getContext("2d")?.drawImage(prova, 0, 0, folha.width, folha.height);
      transicao = folha.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: "ease-out" });
      transicao.onfinish = () => { folha.width = folha.height = 1; };
    }
    ultimaTinta.current = tinta.nome;
    const desenhar = () => {
      if (!presente || !ref.current) return;
      const ok = imprimirCartaz(
        ref.current,
        dados,
        lembranca,
        { formato, modelo, nome: comNome, lembranca: comLembranca, cores: { [modelo]: paleta } },
        ativo ? 2 : 0.8,
      );
      ref.current.dataset.pronto = String(ok);
    };
    desenhar();
    void garantirFonteMarca().then((recemCarregada) => {
      if (recemCarregada && presente) desenhar();
    });
    const prisma = prismaDoCartaz();
    if (!prisma.complete) prisma.addEventListener("load", desenhar);
    if (document.fonts?.status === "loading")
      void document.fonts.ready.then(desenhar);
    return () => {
      presente = false;
      prisma.removeEventListener("load", desenhar);
      transicao?.cancel();
      if (folha) folha.width = folha.height = 1;
    };
  }, [dados, lembranca, formato, comNome, comLembranca, modelo, ativo, paleta, tinta.nome, parado]);
  return (
    <Button
      variant={null}
      size={null}
      type="button"
      aria-pressed={ativo}
      tabIndex={ativo ? 0 : -1}
      aria-label={`${nome}. ${descrever() ?? ""}. ${ativo ? `Cor ${tinta.nome}. Trocar cor` : "Selecionar cartaz"}`}
      className={styles.moldura}
      data-selecionado={ativo}
      onClick={ativo ? mudarCor : selecionar}
    >
      <canvas ref={ref} data-arte={modelo} data-paleta={tinta.nome} aria-hidden="true" />
      <span className={styles.semCanvas}>
        {nome}. {descrever()}
      </span>
      <canvas ref={anterior} className={styles.tintaAnterior} width={1} height={1} aria-hidden="true" />
    </Button>
  );
}

const tituloDoModelo = (item: { nome: string }) => item.nome;

export function CenaCardFinal({
  parado,
  dados,
  lembrancaEscolhida,
  onMudarLembranca,
  preferencias,
  onAjustar,
}: Props) {
  const [ajustes, setAjustes] = useState(false);
  const [salvo, setSalvo] = useState<ModeloCartaz | null>(null);
  useEffect(() => {
    if (!salvo) return;
    const timer = window.setTimeout(() => setSalvo(null), 1800);
    return () => window.clearTimeout(timer);
  }, [salvo]);
  const raiz = useRef<HTMLElement>(null);
  const abrir = useRef<HTMLButtonElement>(null);
  const cachePng = useRef<CachePng | null>(null);
  const modelos = useMemo(() => modelosDaEdicao(dados), [dados]);
  const indice = Math.max(
    0,
    modelos.findIndex((m) => m.id === preferencias.modelo),
  );
  const modelo = modelos[indice];
  const paletaAtiva = preferencias.cores?.[modelo.id];
  const selecionar = (i: number) => {
    if (modelos[i] && preferencias.modelo !== modelos[i].id)
      onAjustar({ modelo: modelos[i].id });
  };
  const fechar = useCallback(() => {
    setAjustes(false);
    abrir.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (!ajustes) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        fechar();
      }
    };
    document.addEventListener("keydown", tecla, true);
    return () => document.removeEventListener("keydown", tecla, true);
  }, [ajustes, fechar]);

  useEffect(() => {
    let cancelado = false;
    cachePng.current = null;

    const preparar = () => {
      if (cancelado) return;
      const canvas = raiz.current?.querySelector<HTMLCanvasElement>(
        `canvas[data-arte="${modelo.id}"][data-pronto="true"]`,
      );
      if (!canvas) return;
      canvas.toBlob((blob) => {
        if (cancelado || !blob) return;
        cachePng.current = {
          modelo: modelo.id,
          formato: preferencias.formato,
          nome: preferencias.nome,
          lembranca: preferencias.lembranca,
          cor: paletaAtiva,
          escolhida: lembrancaEscolhida,
          dados,
          arquivo: new File(
            [blob],
            nomeArquivoCartaz(modelo.id, preferencias.formato),
            { type: "image/png" },
          ),
        };
      }, "image/png");
    };

    preparar();
    void garantirFonteMarca().then((recemCarregada) => {
      if (recemCarregada && !cancelado) preparar();
    });
    const moldura = prismaDoCartaz();
    if (!moldura.complete) moldura.addEventListener("load", preparar);
    if (document.fonts?.status === "loading") {
      void document.fonts.ready.then(preparar);
    }
    return () => {
      cancelado = true;
      moldura.removeEventListener("load", preparar);
    };
  }, [
    modelo.id,
    preferencias.formato,
    preferencias.nome,
    preferencias.lembranca,
    paletaAtiva,
    lembrancaEscolhida,
    dados,
  ]);

  const arquivoEmCache = () => {
    const atual = cachePng.current;
    if (
      atual &&
      atual.modelo === modelo.id &&
      atual.formato === preferencias.formato &&
      atual.nome === preferencias.nome &&
      atual.lembranca === preferencias.lembranca &&
      atual.cor === paletaAtiva &&
      atual.escolhida === lembrancaEscolhida &&
      atual.dados === dados
    ) {
      return atual.arquivo;
    }
    return null;
  };

  const gerarPng = async () => {
    const moldura = prismaDoCartaz();
    if (!moldura.complete) await moldura.decode();
    const canvas = raiz.current?.querySelector<HTMLCanvasElement>(
      `canvas[data-arte="${modelo.id}"][data-pronto="true"]`,
    );
    if (!canvas) throw new Error("arte");
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob) throw new Error("png");
    return new File([blob], nomeArquivoCartaz(modelo.id, preferencias.formato), {
      type: "image/png",
    });
  };

  const podeCompartilharArquivo = (png: File) =>
    typeof navigator.share === "function" &&
    Boolean(navigator.canShare?.({ files: [png] }));

  const salvar = async (compartilhar: boolean) => {
    try {
      const pngCache = compartilhar ? arquivoEmCache() : null;
      // Mantém navigator.share no mesmo gesto do clique quando o PNG já está em cache.
      const png = pngCache ?? (await gerarPng());
      if (compartilhar) {
        if (podeCompartilharArquivo(png)) {
          await navigator.share({ title: modelo.nome, files: [png] });
        } else {
          baixar(png);
          setSalvo(modelo.id);
          toast.info("Compartilhamento não disponível aqui — imagem baixada.");
        }
      } else {
        baixar(png);
        setSalvo(modelo.id);
      }
    } catch (erro) {
      if (ehCancelamentoShare(erro)) return;
      toast.error("Não foi possível salvar o cartaz. Tente de novo.");
    }
  };
  const item = lembrancaEscolhida ?? dados.encontros[0];
  const encontroAtual =
    dados.encontros.findIndex((e) => e.numero === item?.numero) + 1;
  return (
    <section
      ref={raiz}
      aria-label="Seus cartazes compartilháveis"
      className={styles.palco}
      data-ajustes={ajustes}
      data-parado={parado || undefined}
      style={
        {
          "--formato": preferencias.formato === "1:1" ? 1 : 0.5625,
        } as CSSProperties
      }
    >
      <h2 className={styles.titulo}>Escolha seu cartaz</h2>
      <div className={styles.galeria} data-no-story-tap="true">
        <CarrosselDeSlides
          cartazes
          slides={modelos}
          tituloDoItem={tituloDoModelo}
          indiceInicial={indice}
          onAtivo={selecionar}
          renderSlide={(m, ativo, ir) => (
            <Prova
              dados={dados}
              lembranca={lembrancaEscolhida}
              preferencias={preferencias}
              modelo={m.id}
              nome={m.nome}
              ativo={ativo}
              selecionar={ir}
              parado={parado}
              mudarCor={() => {
                onAjustar({ cores: trocarTinta(m.id, preferencias.cores) });
                setSalvo(null);
              }}
            />
          )}
        />
      </div>
      <p className={styles.dica}>Toque no cartaz para mudar a cor.</p>
      <footer className={styles.rodape} data-no-story-tap="true">
        <p className={styles.legenda} aria-live="polite">
          {modelo.nome} · {tintaDoCartaz(modelo.id, preferencias.cores).nome}
          <span>
            {indice + 1} / {modelos.length}
          </span>
        </p>
        <AnimatePresence>
          {ajustes && (
            <motion.div
              key="ajustes-cartaz"
              className={styles.ajustes}
              data-ajuste-aberto="true"
              data-capture-drag="true"
              data-scroll-local=""
              id="ajustes-cartaz"
              initial={{ opacity: 0, y: parado ? 0 : 10, scale: parado ? 1 : 0.97 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { duration: parado ? 0 : 0.22, ease: [0.16, 1, 0.3, 1] },
              }}
              exit={{
                opacity: 0,
                y: parado ? 0 : 8,
                scale: parado ? 1 : 0.98,
                transition: { duration: parado ? 0 : 0.16, ease: [0.4, 0, 1, 1] },
              }}
            >
              <div className={styles.grupo}>
                <span className={styles.rotulo} id="rotulo-formato-cartaz">
                  Formato
                </span>
                <div
                  className={styles.segmentado}
                  role="group"
                  aria-labelledby="rotulo-formato-cartaz"
                >
                  {(["9:16", "1:1"] as const).map((f) => (
                    <Button
                      key={f}
                      variant={null}
                      size={null}
                      type="button"
                      aria-pressed={f === preferencias.formato}
                      onClick={() => onAjustar({ formato: f })}
                    >
                      {f === "1:1" ? "Quadrado 1:1" : "Story 9:16"}
                    </Button>
                  ))}
                </div>
              </div>
              <div className={styles.grupo}>
                <span className={styles.rotulo} id="rotulo-mostrar-cartaz">
                  Mostrar no cartaz
                </span>
                <div
                  className={styles.chips}
                  role="group"
                  aria-labelledby="rotulo-mostrar-cartaz"
                >
                  <Button
                    variant={null}
                    size={null}
                    type="button"
                    aria-pressed={preferencias.nome}
                    onClick={() => onAjustar({ nome: !preferencias.nome })}
                  >
                    {preferencias.nome && (
                      <Check size={14} weight="bold" aria-hidden="true" />
                    )}
                    Meu nome
                  </Button>
                  {["resumo", "lembranca"].includes(modelo.id) && item && (
                    <Button
                      variant={null}
                      size={null}
                      type="button"
                      aria-pressed={preferencias.lembranca}
                      onClick={() =>
                        onAjustar({ lembranca: !preferencias.lembranca })
                      }
                    >
                      {preferencias.lembranca && (
                        <Check size={14} weight="bold" aria-hidden="true" />
                      )}
                      Tema do encontro
                    </Button>
                  )}
                </div>
              </div>
              {modelo.id === "lembranca" && dados.encontros.length > 1 && (
                <label className={styles.escolha}>
                  <span className={styles.rotulo}>Encontro no cartaz</span>
                  <span className={styles.escolhaTexto}>
                    Encontro {item?.numero} · {item?.tema}
                  </span>
                  <input
                    type="range"
                    aria-label="Encontro no cartaz"
                    min="1"
                    max={dados.encontros.length}
                    value={encontroAtual}
                    onChange={(e) =>
                      onMudarLembranca(
                        dados.encontros[Number(e.currentTarget.value) - 1],
                      )
                    }
                  />
                </label>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <div className={styles.acoes}>
          {/* compartilhar é a ação principal; baixar o PNG vira o ícone
              secundário (o fallback do share já baixa quando não há suporte) */}
          <BotaoShader
            variante="borda" borda="continua" estatico={parado} semHover
            ariaLabel="Compartilhar cartaz" className={styles.salvar}
            onClick={() => void salvar(true)}
          >
            <ShareNetwork size={18} aria-hidden="true" />
            <span>Compartilhar</span>
          </BotaoShader>
          <Button
            variant={null}
            size={null}
            type="button"
            className={styles.secundario}
            aria-label={`${salvo === modelo.id ? "PNG salvo" : "Salvar PNG"} ${preferencias.formato}`}
            title={salvo === modelo.id ? "PNG salvo" : "Salvar PNG"}
            onClick={() => void salvar(false)}
          >
            {salvo === modelo.id ? (
              <Check size={19} aria-hidden="true" />
            ) : (
              <ArrowDown size={19} aria-hidden="true" />
            )}
          </Button>
          {/* o "PNG salvo" saía no texto do botão; sem texto visível, o
              anúncio continua numa região de status só pro leitor de tela */}
          <span role="status" className="sr-only">
            {salvo === modelo.id ? "PNG salvo" : ""}
          </span>
          <Button
            variant={null}
            size={null}
            type="button"
            ref={abrir}
            className={styles.secundario}
            aria-label={ajustes ? "Fechar ajustes" : "Ajustar cartaz"}
            title={ajustes ? "Fechar ajustes" : "Ajustar"}
            aria-controls={ajustes ? "ajustes-cartaz" : undefined}
            aria-expanded={ajustes}
            onClick={() => (ajustes ? fechar() : setAjustes(true))}
          >
            {ajustes ? <X size={18} aria-hidden="true" /> : <SlidersHorizontal size={19} aria-hidden="true" />}
          </Button>
        </div>
      </footer>
    </section>
  );
}
