"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, type Icon } from "@phosphor-icons/react";
import { cn } from "@/lib/utils";
import {
  celulasDe,
  COR_RACA_LABELS,
  DIAS_SEMANA,
  DIAS_SEMANA_CURTOS,
  DIAS_SEMANA_LABELS,
  ESCOLARIDADE_LABELS,
  GENERO_LABELS,
  INTERESSES_SUGESTOES,
  PERIODOS,
  PERIODOS_LABELS,
  PREF_GENERO_LABELS,
  SENTINEL_VAZIO,
  UFS,
} from "@/lib/ciclo";
import type { DiaSemana, Disponibilidade, Periodo } from "@/lib/types";
import { TagInput } from "@/components/tag-input";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// a sentinela dos Selects opcionais mora no domínio (ciclo.ts) — server
// actions também a leem; o reexport mantém os imports dos forms de client
export { SENTINEL_VAZIO };

/** Título de bloco dentro de dialog/form: ficha longa vira seções em vez de
 *  parede de campos. */
export function SecaoFicha({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="border-t border-border pt-4 text-sm font-semibold first:border-t-0 first:pt-0">
      {children}
    </h3>
  );
}

/** Select de enum opcional — emite `name` com o valor cru ou a sentinela;
 *  controlado quando `value`/`onChange` vêm do caller (wizard remonta o
 *  passo, então lá o estado mora fora do input). */
export function SelectOpcional({
  id,
  name,
  label,
  opcoes,
  value,
  onChange,
  defaultValue,
  vazioLabel = "Não informado",
  icon: Icone,
}: {
  id?: string;
  name: string;
  label: string;
  opcoes: Record<string, string>;
  value?: string | null;
  onChange?: (v: string) => void;
  defaultValue?: string | null;
  vazioLabel?: string;
  /** micro-ícone junto do label — o onboarding usa pra sinalizar o assunto
   *  do campo; os forms densos (perfil, cadastro) seguem sem */
  icon?: Icon;
}) {
  const autoId = useId();
  const labelId = `${autoId}-label`;
  const triggerId = id ?? `${autoId}-select`;
  const items = { [SENTINEL_VAZIO]: vazioLabel, ...opcoes };
  return (
    <div className="space-y-2">
      <Label id={labelId} className={cn(Icone && "inline-flex items-center gap-1.5")}>
        {Icone && <Icone size={15} className="text-muted-foreground" aria-hidden />}
        {label}
      </Label>
      <Select
        name={name}
        items={items}
        {...(value !== undefined
          ? {
              value: value || SENTINEL_VAZIO,
              // fora do JSX inline o genérico do Select cai pro default —
              // o cast é o mesmo do "v as Tipo" do importar-csv
              onValueChange: (v) => onChange?.((v as string | null) ?? SENTINEL_VAZIO),
            }
          : { defaultValue: defaultValue || SENTINEL_VAZIO })}
      >
        <SelectTrigger id={triggerId} aria-labelledby={`${labelId} ${triggerId}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(items).map(([v, l]) => (
            <SelectItem key={v} value={v}>{l}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Data de nascimento — `type="date"` já emite ISO; o action rejeita futura. */
export function CampoNascimento({
  id,
  value,
  onChange,
  defaultValue,
  erro,
  icon: Icone,
}: {
  id?: string;
  value?: string;
  onChange?: (v: string) => void;
  defaultValue?: string | null;
  erro?: string | null;
  icon?: Icon;
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id} className={cn(Icone && "inline-flex items-center gap-1.5")}>
        {Icone && <Icone size={15} className="text-muted-foreground" aria-hidden />}
        Data de nascimento
      </Label>
      <Input
        id={id}
        name="data_nascimento"
        type="date"
        max="9999-12-31"
        aria-invalid={erro ? true : undefined}
        aria-describedby={erro ? `${id}-erro` : undefined}
        {...(value !== undefined
          ? { value, onChange: (e) => onChange?.(e.target.value) }
          : { defaultValue: defaultValue ?? "" })}
      />
      {erro && (
        <p id={`${id}-erro`} role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </div>
  );
}

/** Selects da ficha pessoal — atalhos sobre SelectOpcional com as opções do
 *  banco (CHECKs da 0034). */
export function CampoGenero(props: Omit<Parameters<typeof SelectOpcional>[0], "name" | "label" | "opcoes">) {
  return <SelectOpcional {...props} name="genero" label="Gênero" opcoes={GENERO_LABELS} />;
}

export function CampoCorRaca(props: Omit<Parameters<typeof SelectOpcional>[0], "name" | "label" | "opcoes">) {
  return <SelectOpcional {...props} name="cor_raca" label="Cor/raça (autodeclaração)" opcoes={COR_RACA_LABELS} />;
}

export function CampoPrefGenero(props: Omit<Parameters<typeof SelectOpcional>[0], "name" | "label" | "opcoes" | "vazioLabel">) {
  return (
    <SelectOpcional
      {...props}
      name="pref_genero_par"
      label="Preferência de gênero do par"
      opcoes={PREF_GENERO_LABELS}
    />
  );
}

export function CampoEscolaridade(props: Omit<Parameters<typeof SelectOpcional>[0], "name" | "label" | "opcoes">) {
  return <SelectOpcional {...props} name="escolaridade" label="Escolaridade" opcoes={ESCOLARIDADE_LABELS} />;
}

export function CampoUf(props: Omit<Parameters<typeof SelectOpcional>[0], "name" | "label" | "opcoes" | "vazioLabel">) {
  return (
    <SelectOpcional
      {...props}
      name="uf"
      label="UF"
      // "Não informado" trunca no select estreito e lê como resposta
      // negativa — aqui o vazio é só "ainda não escolheu"
      vazioLabel="Selecione"
      opcoes={Object.fromEntries(UFS.map((u) => [u, u]))}
    />
  );
}

/** Interesses — TagInput com as sugestões do programa; teto/cap do CHECK
 *  interesses_ok (20 × 60 chars). Sempre controlado (value/onChange). */
export function CampoInteresses({
  value,
  onChange,
  icon: Icone,
  visiveis,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  icon?: Icon;
  /** quantas sugestões aparecem antes do "Ver mais opções" */
  visiveis?: number;
}) {
  return (
    <div className="space-y-2">
      {/* o TagInput já tem aria-label próprio — Label solta criaria label
          órfão na árvore de acessibilidade */}
      <p className={cn("text-sm font-medium", Icone && "flex items-center gap-1.5")}>
        {Icone && <Icone size={15} className="text-muted-foreground" aria-hidden />}
        Interesses
      </p>
      <TagInput
        name="interesses"
        sugestoes={INTERESSES_SUGESTOES}
        value={value}
        onChange={onChange}
        max={20}
        maxChars={60}
        visiveis={visiveis}
        placeholder="Outro interesse…"
        inputLabel="Digite um interesse e pressione Enter"
      />
    </div>
  );
}

/** Chave da célula — "dia:periodo", o id estável nos sets da grade. */
const chaveCelula = (dia: DiaSemana, periodo: Periodo) =>
  `${dia}:${periodo}`;

/** Preposição do período nos aria-labels: "Segunda de manhã". */
const PERIODO_DE: Record<Periodo, string> = {
  manha: "de manhã",
  tarde: "de tarde",
  noite: "de noite",
};

/** Colunas da grade: rótulo de período + 7 dias — a mesma largura no
 *  cabeçalho e nas 3 linhas pra matriz alinhar. On mobile the label is a
 *  full-width strip above its row (col-span-7) so all 7 cells share the
 *  whole row width and clear the 44px tap target even at 360px; sm+ keeps
 *  the label as the leading column. */
const GRADE_COLS =
  "grid grid-cols-[repeat(7,minmax(0,1fr))] items-stretch gap-[3px] sm:grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] sm:gap-1";

/** Grade semanal — matriz 7 dias × 3 períodos, uma célula por encaixe
 *  (0100): "ter de manhã e qui à noite" era impossível de dizer com o
 *  produto de conjuntos. Clique alterna, arrastar pinta (o gesto fixa o
 *  modo da célula âncora e repete nas vizinhas), cabeçalhos alternam a
 *  coluna/linha inteira, setas navegam e Espaço/Enter alternam. Emite
 *  JSON {"celulas":[...]} no hidden `disponibilidade`, ou null quando
 *  nada ficou marcado. */
export function CampoDisponibilidade({
  value,
  onChange,
}: {
  value: Disponibilidade | null;
  onChange: (v: Disponibilidade | null) => void;
}) {
  // celulasDe tolera a forma legada — na janela de deploy uma grade velha
  // vinda do banco não pode renderizar vazia e ser salva por cima
  const marcadas = new Set(
    celulasDe(value).map((c) => chaveCelula(c.dia, c.periodo))
  );

  // roving tabindex: só uma célula entra no Tab; as setas movem o foco
  const [foco, setFoco] = useState(0);
  const celulasRef = useRef<(HTMLButtonElement | null)[]>([]);
  const rolagemRef = useRef<HTMLDivElement>(null);
  const [rola, setRola] = useState(false);
  useEffect(() => {
    const el = rolagemRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const medir = () => setRola(el.scrollWidth > el.clientWidth + 1);
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    medir();
    return () => obs.disconnect();
  }, []);

  // gesto de pintura: null fora de arraste; dentro carrega o modo (ligar
  // ou apagar, fixado pela célula âncora) e o conjunto de trabalho —
  // pointerenter sucessivos não podem esperar o re-render entre eventos
  const pintura = useRef<{ alvo: boolean; set: Set<string> } | null>(null);
  // toque no mobile: pointerdown só registra a âncora; o tap só pinta no
  // pointerup, se o dedo não tiver andado. Assim o deslize horizontal
  // rola a grade em vez de marcar disponibilidade sem intenção.
  const toque = useRef<{
    x: number;
    y: number;
    dia: DiaSemana;
    periodo: Periodo;
  } | null>(null);

  useEffect(() => {
    const fim = () => {
      pintura.current = null;
      toque.current = null;
    };
    // pointerup fora da grade também encerra o gesto — sem listener de
    // janela o arrasto ficava preso quando o dedo soltava noutra área
    window.addEventListener("pointerup", fim);
    window.addEventListener("pointercancel", fim);
    return () => {
      window.removeEventListener("pointerup", fim);
      window.removeEventListener("pointercancel", fim);
    };
  }, []);

  const emitir = (set: Set<string>) => {
    const celulas = DIAS_SEMANA.flatMap((dia) =>
      PERIODOS.flatMap((periodo) =>
        set.has(chaveCelula(dia, periodo)) ? [{ dia, periodo }] : []
      )
    );
    onChange(celulas.length ? { celulas } : null);
  };

  const comCelula = (
    base: Set<string>,
    dia: DiaSemana,
    periodo: Periodo,
    ligado: boolean
  ) => {
    const n = new Set(base);
    const k = chaveCelula(dia, periodo);
    if (ligado) n.add(k);
    else n.delete(k);
    return n;
  };

  const down =
    (dia: DiaSemana, periodo: Periodo, idx: number) =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      // botão secundário não pinta (e o menu de contexto segue vivo); um
      // segundo dedo no meio do gesto não reinicia a pintura
      if (e.button !== 0 || !e.isPrimary) return;
      // touch: não pinta no down. O gesto pode ser scroll horizontal da
      // grade em 320px; pintar aqui marcava a célula antes de o navegador
      // decidir. O tap vira toggle no pointerup, com limite de movimento.
      if (e.pointerType === "touch") {
        toque.current = { x: e.clientX, y: e.clientY, dia, periodo };
        return;
      }
      // sem seleção de texto nem scroll durante o arraste; o click
      // sintético do pointer morre aqui — teclado alterna via onClick
      e.preventDefault();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        // a captura implícita do touch prenderia o gesto na célula âncora
        // e o pointerenter das vizinhas nunca disparava
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      e.currentTarget.focus();
      setFoco(idx);
      const alvo = !marcadas.has(chaveCelula(dia, periodo));
      const set = comCelula(marcadas, dia, periodo, alvo);
      pintura.current = { alvo, set };
      emitir(set);
    };

  const enter = (dia: DiaSemana, periodo: Periodo) => () => {
    const p = pintura.current;
    if (!p) return;
    if (p.set.has(chaveCelula(dia, periodo)) === p.alvo) return;
    p.set = comCelula(p.set, dia, periodo, p.alvo);
    emitir(p.set);
  };

  // tap no mobile: alterna só se o dedo soltou praticamente no mesmo ponto
  // (deslize = scroll da grade, não pintura)
  const up =
    (dia: DiaSemana, periodo: Periodo) =>
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType !== "touch") return;
      const t = toque.current;
      toque.current = null;
      if (!t || t.dia !== dia || t.periodo !== periodo) return;
      if (Math.hypot(e.clientX - t.x, e.clientY - t.y) > 8) return;
      emitir(
        comCelula(
          marcadas,
          dia,
          periodo,
          !marcadas.has(chaveCelula(dia, periodo))
        )
      );
    };

  // só o click de teclado/AT (detail 0) alterna aqui — o click de pointer
  // (detail ≥1) já foi pintado no pointerdown e voltaria a desfazer a
  // célula: preventDefault NÃO suprime o click do tap, sem o guard todo
  // toque dupla-alternava e apagava a marca
  const alternar =
    (dia: DiaSemana, periodo: Periodo) =>
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (e.detail !== 0) return;
      emitir(
        comCelula(
          marcadas,
          dia,
          periodo,
          !marcadas.has(chaveCelula(dia, periodo))
        )
      );
    };

  const alternarColuna = (dia: DiaSemana) => {
    // coluna cheia apaga inteira; qualquer buraco marca inteira
    const ligado = !PERIODOS.every((p) => marcadas.has(chaveCelula(dia, p)));
    const set = new Set(marcadas);
    for (const p of PERIODOS) {
      if (ligado) set.add(chaveCelula(dia, p));
      else set.delete(chaveCelula(dia, p));
    }
    emitir(set);
  };

  const alternarLinha = (periodo: Periodo) => {
    const ligado = !DIAS_SEMANA.every((d) =>
      marcadas.has(chaveCelula(d, periodo))
    );
    const set = new Set(marcadas);
    for (const d of DIAS_SEMANA) {
      if (ligado) set.add(chaveCelula(d, periodo));
      else set.delete(chaveCelula(d, periodo));
    }
    emitir(set);
  };

  const setas = (di: number, pi: number) => (e: React.KeyboardEvent) => {
    const passo: Record<string, [number, number]> = {
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
    };
    const d = passo[e.key];
    if (!d) return;
    e.preventDefault();
    // as bordas dão a volta — ninguém fica preso no canto da grade
    const idx =
      ((pi + d[0] + PERIODOS.length) % PERIODOS.length) * DIAS_SEMANA.length +
      ((di + d[1] + DIAS_SEMANA.length) % DIAS_SEMANA.length);
    setFoco(idx);
    celulasRef.current[idx]?.focus();
  };

  return (
    <fieldset className="space-y-2">
      <input
        type="hidden"
        name="disponibilidade"
        value={JSON.stringify(value ?? { celulas: [] })}
      />
      <legend className="sr-only">Disponibilidade semanal</legend>
      {/* em 320px as 7 colunas não cabem com alvo de 44px: a rolagem é
          intencional e a grade inteira mantém a largura mínima em vez de
          espremer as células. No desktop o arraste segue sem scroll da
          grade (touch-none), no mobile o gesto horizontal pertence ao
          scroll e o toque alterna a célula */}
      <div
        ref={rolagemRef}
        className="-mx-1 overflow-x-auto px-1 pb-1 sm:mx-0 sm:overflow-visible sm:px-0 sm:pb-0"
      >
        <div
          role="grid"
          aria-label="Dias e períodos livres na semana"
          className="min-w-[20.5rem] touch-auto select-none space-y-1 sm:min-w-0 sm:touch-none"
        >
        {/* cabeçalho de dias — cada um alterna a coluna inteira. No celular
            cada célula já diz o dia, então o cabeçalho sai */}
        <div role="row" className={cn(GRADE_COLS, "max-sm:hidden")}>
          <span role="columnheader" aria-hidden className="hidden sm:block" />
          {DIAS_SEMANA.map((d) => (
            <span role="columnheader" key={d} className="min-w-0">
              <button
                type="button"
                onClick={() => alternarColuna(d)}
                aria-label={`Alternar ${DIAS_SEMANA_LABELS[d]} ${d === "sab" || d === "dom" ? "inteiro" : "inteira"}`}
                className="min-h-11 w-full rounded-md px-1 py-1 text-center text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:min-h-8"
              >
                {DIAS_SEMANA_CURTOS[d]}
              </button>
            </span>
          ))}
        </div>
        {PERIODOS.map((p, pi) => (
          <div role="row" key={p} className={GRADE_COLS}>
            <span role="rowheader" className="col-span-7 min-w-0 sm:col-span-1">
              <button
                type="button"
                onClick={() => alternarLinha(p)}
                aria-label={`Alternar ${PERIODOS_LABELS[p]} inteira`}
                className="flex h-11 w-full items-end rounded-md px-1 pb-1 text-sm font-semibold text-foreground transition-colors sm:items-center sm:pb-0 sm:text-[11px] sm:font-medium sm:text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-full sm:min-h-0 sm:px-1.5"
              >
                {PERIODOS_LABELS[p]}
              </button>
            </span>
            {DIAS_SEMANA.map((d, di) => {
              const idx = pi * DIAS_SEMANA.length + di;
              const ativo = marcadas.has(chaveCelula(d, p));
              return (
                <span role="gridcell" key={d} className="min-w-0">
                  <button
                    ref={(el) => {
                      celulasRef.current[idx] = el;
                    }}
                    type="button"
                    tabIndex={idx === foco ? 0 : -1}
                    aria-pressed={ativo}
                    aria-label={`${DIAS_SEMANA_LABELS[d]} ${PERIODO_DE[p]}`}
                    onPointerDown={down(d, p, idx)}
                    onPointerEnter={enter(d, p)}
                    onPointerUp={up(d, p)}
                    onPointerCancel={() => {
                      toque.current = null;
                    }}
                    onClick={alternar(d, p)}
                    onKeyDown={setas(di, pi)}
                    onFocus={() => setFoco(idx)}
                    className={cn(
                      "relative flex h-12 w-full items-center justify-center rounded-md border text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 sm:h-10",
                      ativo
                        ? "border-primary bg-primary/25 text-foreground"
                        : "border-border bg-card text-muted-foreground hover:bg-muted"
                    )}
                  >
                    <span aria-hidden className="leading-tight sm:sr-only">
                      {DIAS_SEMANA_CURTOS[d]}
                    </span>
                    {/* no canto, fora do fluxo: marcar não mexe no texto */}
                    <Check
                      size={12}
                      weight="bold"
                      aria-hidden
                      className={cn("absolute top-1 right-1 sm:static", !ativo && "invisible")}
                    />
                  </button>
                </span>
              );
            })}
          </div>
        ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        <span className="sm:hidden">
          Toque nos quadrados em que você costuma estar livre.
          {rola && " Deslize pro lado pra ver todos os dias."}
        </span>
        <span className="hidden sm:inline">
          Clique ou arraste pra marcar. O nome do dia ou do período marca tudo.
        </span>
      </p>
    </fieldset>
  );
}

/** Consentimento LGPD — já carimbado vira texto com a data; senão, checkbox
 *  `consent_lgpd` cujo check grava o carimbo (o action nunca desmarca). */
export function CampoConsentimento({
  carimbadoEm,
  defaultChecked = false,
}: {
  /** ISO do carimbo existente — quando presente, o checkbox nem renderiza. */
  carimbadoEm?: string | null;
  defaultChecked?: boolean;
}) {
  if (carimbadoEm) {
    return (
      <p className="text-xs text-muted-foreground">
        Consentimento LGPD registrado em{" "}
        {new Date(carimbadoEm).toLocaleDateString("pt-BR")}.
      </p>
    );
  }
  return (
    <label className="flex items-start gap-2 text-sm cursor-pointer">
      <Checkbox
        name="consent_lgpd"
        defaultChecked={defaultChecked}
        className="mt-0.5"
      />
      <span>
        A pessoa consentiu com o uso dos dados do cadastro no programa (LGPD):
        o carimbo registra a data de hoje.
      </span>
    </label>
  );
}
