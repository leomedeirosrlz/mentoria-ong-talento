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
import type { CartaoEdicao } from "@/lib/retrospectiva-edicao-cenas";
import type { DestaquesCartaoAgregado } from "@/lib/retrospectiva-agregada-telas";
import { rotuloTemaAvaliacao } from "@/lib/ciclo";
import {
  garantirFonteMarca,
  prismaDoCartaz,
  ORDEM_PALETAS_CARTAZ,
  PALETAS_CARTAZ,
} from "./cartaz-impresso";
import {
  CARTAZ_AGREGADO_INICIAL,
  imprimirCartazAgregado,
  modelosDoCartazAgregado,
  textosDasHoras,
  tintaDoCartazAgregado,
  trocarTintaAgregada,
  type ModeloCartazAgregado,
  type PreferenciasCartazAgregado,
} from "./cartaz-agregado";
import styles from "./cartaz.module.css";
import { BotaoShader } from "./botao-shader";

interface Props {
  parado: boolean;
  payload: CartaoEdicao;
  destaques: DestaquesCartaoAgregado;
  onRipple?: (x: number, y: number, forca?: number) => void;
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
  modelo: ModeloCartazAgregado,
  formato: PreferenciasCartazAgregado["formato"],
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
  modelo: ModeloCartazAgregado;
  formato: PreferenciasCartazAgregado["formato"];
  nome: boolean;
  cor: string | undefined;
  payload: CartaoEdicao;
  destaques: DestaquesCartaoAgregado;
  arquivo: File;
};

function ProvaAgregada({
  payload,
  destaques,
  preferencias,
  modelo,
  nome,
  ativo,
  selecionar,
  mudarCor,
  parado,
}: {
  parado: boolean;
  payload: CartaoEdicao;
  destaques: DestaquesCartaoAgregado;
  preferencias: PreferenciasCartazAgregado;
  modelo: ModeloCartazAgregado;
  nome: string;
  ativo: boolean;
  selecionar: () => void;
  mudarCor: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const anterior = useRef<HTMLCanvasElement>(null);
  const ultimaTinta = useRef<string | null>(null);
  const { formato, nome: comNome } = preferencias;
  const paleta = preferencias.cores?.[modelo];
  const tinta = tintaDoCartazAgregado(modelo, payload.papel, preferencias.cores);

  const descrever = () => {
    switch (modelo) {
      case "combinados":
        return destaques.combinadosFeitos === 1
          ? "Um combinado cumprido"
          : `${destaques.combinadosFeitos} combinados cumpridos`;
      case "metas": {
        const total = destaques.metasTotal;
        const atingidas = Math.max(0, Math.min(total, destaques.metasAtingidas));
        return total === 1
          ? `${atingidas} de 1 meta do plano alcançada`
          : `${atingidas} de ${total} metas do plano alcançadas`;
      }
      case "temas":
        return payload.papel === "jovem"
          ? destaques.temasDestaque
              .slice(0, 3)
              .map(rotuloTemaAvaliacao)
              .join(", ")
          : "";
      case "horas": {
        if (!destaques.horas) return "";
        const t = textosDasHoras(destaques.horas, payload.papel);
        return `${t.numero} ${t.unidade} de conversa ${t.escopo}`;
      }
      case "travessia":
        return `${payload.realizados} ${payload.sessoesEspecialista > 0 && payload.encontrosDpp === 0 ? "sessões" : "conversas"}`;
      case "jornada":
        return payload.encontrosDpp > 0 && payload.sessoesEspecialista > 0
          ? `${payload.encontrosDpp} ${payload.encontrosDpp === 1 ? "encontro" : "encontros"} de mentoria e ${payload.sessoesEspecialista} ${payload.sessoesEspecialista === 1 ? "sessão" : "sessões"} ${payload.papel === "mentor" ? "como" : "com"} especialista`
          : `${payload.realizados} ${payload.sessoesEspecialista > 0 ? "sessões realizadas" : "encontros realizados"}`;
    }
  };

  useLayoutEffect(() => {
    let presente = true;
    let transicao: Animation | undefined;
    const folha = anterior.current;
    const prova = ref.current;
    if (
      ativo &&
      !parado &&
      ultimaTinta.current &&
      ultimaTinta.current !== tinta.nome &&
      folha &&
      prova
    ) {
      folha.width = Math.max(1, Math.round(prova.clientWidth * 1.5));
      folha.height = Math.max(1, Math.round(prova.clientHeight * 1.5));
      folha.getContext("2d")?.drawImage(prova, 0, 0, folha.width, folha.height);
      transicao = folha.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 340,
        easing: "ease-out",
      });
      transicao.onfinish = () => {
        folha.width = folha.height = 1;
      };
    }
    ultimaTinta.current = tinta.nome;
    const desenhar = () => {
      if (!presente || !ref.current) return;
      const ok = imprimirCartazAgregado(
        ref.current,
        payload,
        destaques,
        { formato, modelo, nome: comNome, cores: { [modelo]: paleta } },
        ativo ? 2 : 0.8,
      );
      ref.current.dataset.pronto = String(ok);
    };
    desenhar();
    void garantirFonteMarca().then((recemCarregada) => {
      if (recemCarregada) desenhar();
    });
    const prisma = prismaDoCartaz();
    if (!prisma.complete) prisma.addEventListener("load", desenhar);
    if (document.fonts?.status === "loading") {
      void document.fonts.ready.then(desenhar);
    }
    return () => {
      presente = false;
      prisma.removeEventListener("load", desenhar);
      transicao?.cancel();
      if (folha) folha.width = folha.height = 1;
    };
  }, [payload, destaques, formato, comNome, modelo, ativo, paleta, tinta.nome, parado]);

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
      <canvas
        ref={ref}
        data-arte={modelo}
        data-paleta={tinta.nome}
        aria-hidden="true"
      />
      <span className={styles.semCanvas}>
        {nome}. {descrever()}
      </span>
      <canvas
        ref={anterior}
        className={styles.tintaAnterior}
        width={1}
        height={1}
        aria-hidden="true"
      />
    </Button>
  );
}

const tituloDoModelo = (item: { nome: string }) => item.nome;

export function CenaCardFinalAgregado({
  parado,
  payload,
  destaques,
  onRipple,
}: Props) {
  const [preferencias, setPreferencias] = useState<PreferenciasCartazAgregado>(
    () => ({
      ...CARTAZ_AGREGADO_INICIAL,
      modelo:
        modelosDoCartazAgregado(payload, destaques)[0]?.id ??
        CARTAZ_AGREGADO_INICIAL.modelo,
      nome: payload.papel === "jovem" && Boolean(payload.nome),
    }),
  );
  const [ajustes, setAjustes] = useState(false);
  const [salvo, setSalvo] = useState<ModeloCartazAgregado | null>(null);

  useEffect(() => {
    if (!salvo) return;
    const timer = window.setTimeout(() => setSalvo(null), 1800);
    return () => window.clearTimeout(timer);
  }, [salvo]);

  const raiz = useRef<HTMLElement>(null);
  const abrir = useRef<HTMLButtonElement>(null);
  const cachePng = useRef<CachePng | null>(null);

  const modelos = useMemo(
    () => modelosDoCartazAgregado(payload, destaques),
    [payload, destaques],
  );
  const indice = Math.max(
    0,
    modelos.findIndex((m) => m.id === preferencias.modelo),
  );
  const modelo = modelos[indice];
  const paletaAtiva = preferencias.cores?.[modelo.id];
  const podeMostrarNome = payload.papel === "jovem" && Boolean(payload.nome);

  const ajustar = useCallback((parcial: Partial<PreferenciasCartazAgregado>) => {
    setPreferencias((antes) => ({ ...antes, ...parcial }));
  }, []);

  const selecionar = (i: number) => {
    if (modelos[i] && modelo.id !== modelos[i].id) {
      ajustar({ modelo: modelos[i].id });
    }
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
          cor: paletaAtiva,
          payload,
          destaques,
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
    paletaAtiva,
    payload,
    destaques,
  ]);

  const arquivoEmCache = () => {
    const atual = cachePng.current;
    if (
      atual &&
      atual.modelo === modelo.id &&
      atual.formato === preferencias.formato &&
      atual.nome === preferencias.nome &&
      atual.cor === paletaAtiva &&
      atual.payload === payload &&
      atual.destaques === destaques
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
    return new File(
      [blob],
      nomeArquivoCartaz(modelo.id, preferencias.formato),
      { type: "image/png" },
    );
  };

  const podeCompartilharArquivo = (png: File) =>
    typeof navigator.share === "function" &&
    Boolean(navigator.canShare?.({ files: [png] }));

  const salvar = async (compartilhar: boolean) => {
    try {
      const pngCache = compartilhar ? arquivoEmCache() : null;
      // Mantém navigator.share síncrono no gesto do clique quando o PNG já está em cache.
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
          // O carrossel guarda o slide ativo internamente e só lê `indiceInicial`
          // no mount: a chave remonta quando a lista de modelos muda de tamanho.
          key={modelos.map((m) => m.id).join(",")}
          cartazes
          slides={modelos}
          tituloDoItem={tituloDoModelo}
          indiceInicial={indice}
          onAtivo={selecionar}
          renderSlide={(m, ativo, ir) => (
            <ProvaAgregada
              payload={payload}
              destaques={destaques}
              preferencias={preferencias}
              modelo={m.id}
              nome={m.nome}
              ativo={ativo}
              selecionar={ir}
              parado={parado}
              mudarCor={() => {
                ajustar({
                  cores: trocarTintaAgregada(
                    m.id,
                    payload.papel,
                    preferencias.cores,
                  ),
                });
                setSalvo(null);
              }}
            />
          )}
        />
      </div>
      <div role="group" aria-label="Cor do cartaz" className={styles.amostras} data-no-story-tap="true">
        {ORDEM_PALETAS_CARTAZ.map((cor) => (
          <Button key={cor} variant={null} size={null} type="button"
            aria-label={PALETAS_CARTAZ[cor].nome}
            aria-pressed={tintaDoCartazAgregado(modelo.id, payload.papel, preferencias.cores) === PALETAS_CARTAZ[cor]}
            onClick={() => {
              ajustar({cores: {...preferencias.cores, [modelo.id]: cor}});
              setSalvo(null);
            }}
          >
            <span style={{backgroundColor: PALETAS_CARTAZ[cor].papel}} />
          </Button>
        ))}
      </div>
      <footer className={styles.rodape} data-no-story-tap="true">
        <p className="sr-only" aria-live="polite">
          {modelo.nome} ·{" "}
          {tintaDoCartazAgregado(modelo.id, payload.papel, preferencias.cores).nome}
          <span>
            {indice + 1} / {modelos.length}
          </span>
        </p>
        <AnimatePresence>
          {ajustes && (
            <motion.div
              key="ajustes-cartaz-agregado"
              className={styles.ajustes}
              data-ajuste-aberto="true"
              data-capture-drag="true"
              data-scroll-local=""
              id="ajustes-cartaz-agregado"
              initial={{
                opacity: 0,
                y: parado ? 0 : 10,
                scale: parado ? 1 : 0.97,
              }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: {
                  duration: parado ? 0 : 0.22,
                  ease: [0.16, 1, 0.3, 1],
                },
              }}
              exit={{
                opacity: 0,
                y: parado ? 0 : 8,
                scale: parado ? 1 : 0.98,
                transition: {
                  duration: parado ? 0 : 0.16,
                  ease: [0.4, 0, 1, 1],
                },
              }}
            >
              <div className={styles.grupo}>
                <span
                  className={styles.rotulo}
                  id="rotulo-formato-cartaz-agregado"
                >
                  Formato
                </span>
                <div
                  className={styles.segmentado}
                  role="group"
                  aria-labelledby="rotulo-formato-cartaz-agregado"
                >
                  {(["9:16", "1:1"] as const).map((f) => (
                    <Button
                      key={f}
                      variant={null}
                      size={null}
                      type="button"
                      aria-pressed={f === preferencias.formato}
                      onClick={() => ajustar({ formato: f })}
                    >
                      {f === "1:1" ? "Quadrado 1:1" : "Story 9:16"}
                    </Button>
                  ))}
                </div>
              </div>
              {podeMostrarNome && (
                <div className={styles.grupo}>
                  <span
                    className={styles.rotulo}
                    id="rotulo-mostrar-cartaz-agregado"
                  >
                    Mostrar no cartaz
                  </span>
                  <div
                    className={styles.chips}
                    role="group"
                    aria-labelledby="rotulo-mostrar-cartaz-agregado"
                  >
                    <Button
                      variant={null}
                      size={null}
                      type="button"
                      aria-pressed={preferencias.nome}
                      onClick={() => ajustar({ nome: !preferencias.nome })}
                    >
                      {preferencias.nome && (
                        <Check size={14} weight="bold" aria-hidden="true" />
                      )}
                      Meu nome
                    </Button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <div className={styles.acoes}>
          <BotaoShader
            variante="borda"
            borda="continua"
            estatico={parado}
            onRipple={onRipple}
            ariaLabel={`Salvar PNG ${preferencias.formato}`}
            className={styles.salvar}
            onClick={() => void salvar(false)}
          >
            {salvo === modelo.id ? <Check size={18} /> : <ArrowDown size={18} />}
            <span role="status">
              {salvo === modelo.id ? "PNG salvo" : "Salvar PNG"}
            </span>
          </BotaoShader>
          <Button
            variant={null}
            size={null}
            type="button"
            className={styles.secundario}
            aria-label="Compartilhar cartaz"
            title="Compartilhar"
            onClick={() => void salvar(true)}
          >
            <ShareNetwork size={19} aria-hidden="true" />
          </Button>
          <Button
            variant={null}
            size={null}
            type="button"
            ref={abrir}
            className={styles.secundario}
            aria-label={ajustes ? "Fechar ajustes" : "Ajustar cartaz"}
            title={ajustes ? "Fechar ajustes" : "Ajustar"}
            aria-controls={ajustes ? "ajustes-cartaz-agregado" : undefined}
            aria-expanded={ajustes}
            onClick={() => (ajustes ? fechar() : setAjustes(true))}
          >
            {ajustes ? (
              <X size={18} aria-hidden="true" />
            ) : (
              <SlidersHorizontal size={19} aria-hidden="true" />
            )}
          </Button>
        </div>
      </footer>
    </section>
  );
}
