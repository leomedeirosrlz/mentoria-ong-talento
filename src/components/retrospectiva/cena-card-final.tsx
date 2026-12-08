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
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CarrosselDeSlides } from "@/components/destaques/banner-carousel";
import {
  imprimirCartaz,
  modelosDaEdicao,
  tintaDoCartaz,
  trocarTinta,
  type ModeloCartaz,
  type PreferenciasCartaz,
} from "./cartaz-impresso";
import type { EncontroRetroDemo, RetroDemoDados } from "./fixtures-demo";
import styles from "./cartaz.module.css";

interface Props {
  dados: RetroDemoDados;
  lembrancaEscolhida: EncontroRetroDemo | null;
  onMudarLembranca: (encontro: EncontroRetroDemo | null) => void;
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

function Prova({
  dados,
  lembranca,
  preferencias,
  modelo,
  nome,
  ativo,
  selecionar,
  mudarCor,
}: {
  dados: RetroDemoDados;
  lembranca: EncontroRetroDemo | null;
  preferencias: PreferenciasCartaz;
  modelo: ModeloCartaz;
  nome: string;
  ativo: boolean;
  selecionar: () => void;
  mudarCor: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { formato, nome: comNome, lembranca: comLembranca } = preferencias;
  const paleta = preferencias.cores?.[modelo];
  const tinta = tintaDoCartaz(modelo, preferencias.cores);
  const descrever = () => {
    switch (modelo) {
      case "perfil":
        return dados.conversas.persona?.nome;
      case "tempo":
        return `${dados.horasEmDupla} horas em dupla`;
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
        return `${dados.encontrosRealizados} encontros e ${dados.horasEmDupla} horas`;
    }
  };
  useLayoutEffect(() => {
    let presente = true;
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
    if (document.fonts?.status === "loading")
      void document.fonts.ready.then(desenhar);
    return () => {
      presente = false;
    };
  }, [dados, lembranca, formato, comNome, comLembranca, modelo, ativo, paleta]);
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
    </Button>
  );
}

const tituloDoModelo = (item: { nome: string }) => item.nome;

export function CenaCardFinal({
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
  const modelos = useMemo(() => modelosDaEdicao(dados), [dados]);
  const indice = Math.max(
    0,
    modelos.findIndex((m) => m.id === preferencias.modelo),
  );
  const modelo = modelos[indice];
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

  const salvar = async (compartilhar: boolean) => {
    try {
      const canvas = raiz.current?.querySelector<HTMLCanvasElement>(
        `canvas[data-arte="${modelo.id}"][data-pronto="true"]`,
      );
      if (!canvas) throw new Error("arte");
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png"),
      );
      if (!blob) throw new Error("png");
      const png = new File(
        [blob],
        `realiza-${modelo.id}-${preferencias.formato.replace(":", "x")}.png`,
        { type: "image/png" },
      );
      if (compartilhar && navigator.canShare?.({ files: [png] })) {
        await navigator.share({ title: modelo.nome, files: [png] });
      } else {
        baixar(png);
        setSalvo(modelo.id);
      }
    } catch (erro) {
      if (erro instanceof Error && erro.name === "AbortError") return;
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
        {ajustes && (
          <div
            className={styles.ajustes}
            data-ajuste-aberto="true"
            data-capture-drag="true"
            data-scroll-local=""
            id="ajustes-cartaz"
          >
            <div
              className={styles.opcoes}
              role="group"
              aria-label="Formato da imagem"
            >
              {(["9:16", "1:1"] as const).map((f) => (
                <Button
                  key={f}
                  variant={null}
                  size={null}
                  aria-pressed={f === preferencias.formato}
                  onClick={() => onAjustar({ formato: f })}
                >
                  {f === "1:1" ? "Quadrado 1:1" : "Story 9:16"}
                </Button>
              ))}
            </div>
            <div
              className={styles.opcoes}
              role="group"
              aria-label="O que incluir no cartaz"
            >
              <Button
                variant={null}
                size={null}
                aria-pressed={preferencias.nome}
                onClick={() => onAjustar({ nome: !preferencias.nome })}
              >
                {preferencias.nome && <Check size={13} />} Meu nome
              </Button>
              {["resumo", "lembranca"].includes(modelo.id) && item && (
                <Button
                  variant={null}
                  size={null}
                  aria-pressed={preferencias.lembranca}
                  onClick={() =>
                    onAjustar({ lembranca: !preferencias.lembranca })
                  }
                >
                  {preferencias.lembranca && <Check size={13} />} Tema do
                  encontro
                </Button>
              )}
            </div>
            {modelo.id === "lembranca" && dados.encontros.length > 1 && (
              <label className={styles.escolha}>
                <span>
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
          </div>
        )}
        <div className={styles.acoes}>
          <Button
            variant={null}
            size={null}
            aria-label={`Salvar PNG ${preferencias.formato}`}
            onClick={() => void salvar(false)}
          >
            {salvo === modelo.id ? <Check size={18} /> : <ArrowDown size={18} />}
            <span role="status">{salvo === modelo.id ? "PNG salvo" : "Salvar PNG"}</span>
          </Button>
          <Button
            variant={null}
            size={null}
            aria-label="Compartilhar cartaz"
            title="Compartilhar"
            onClick={() => void salvar(true)}
          >
            <ShareNetwork size={19} />
          </Button>
          <Button
            variant={null}
            size={null}
            ref={abrir}
            aria-label={ajustes ? "Fechar ajustes" : "Ajustar cartaz"}
            title="Ajustar"
            aria-controls={ajustes ? "ajustes-cartaz" : undefined}
            aria-expanded={ajustes}
            onClick={() => (ajustes ? fechar() : setAjustes(true))}
          >
            {ajustes ? <X size={18} /> : <SlidersHorizontal size={19} />}
          </Button>
        </div>
      </footer>
    </section>
  );
}
