"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { toast } from "@/lib/toast";
import { CircleNotch, Signature } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { maskCpf } from "@/lib/utils";
import type { ViaCepEndereco } from "@/lib/viacep";
import type { DadosCivis, Endereco } from "@/lib/types";
import { EnderecoCivilFields } from "@/components/endereco-civil-fields";

type Resultado = { error?: string; ok?: boolean };

/** Retrato dos dados civis conforme digitados no form — alimenta o preview
 *  vivo do documento (o que falta volta a virar blank sublinhado, como no
 *  papel). `parentesco` só existe no modo autorização. */
export type CivisDigitados = {
  nome_civil: string | null;
  rg: string | null;
  cpf: string | null;
  data_nascimento: string | null;
  endereco: Endereco;
  parentesco: string | null;
};

/** máscara live no input uncontrolled — reformat a cada tecla */
const onInputMask = (mask: (v: string) => string) => (e: React.FormEvent<HTMLInputElement>) => {
  e.currentTarget.value = mask(e.currentTarget.value);
};
const cpfMask = maskCpf;

/** Campos civis do signatário — compartilhados pelo termo do voluntário
 *  (logado), pela autorização do responsável (token) e pela ficha de
 *  cadastro (0046 — `opcional` porque a coordenação pode não ter tudo na
 *  mão ainda; a exigência real acontece no ato da assinatura). Os nomes
 *  dos inputs são o contrato com parseDadosCivis em actions-assinaturas.ts
 *  — `prefix` distingue o bloco do responsável na ficha do mentorado.
 *  `defaults` preenche com o que já está na ficha (prefill de 0046).
 *  `compacto` (cadastro) omite nome civil/nascimento/cidade/UF — a ficha
 *  já pede esses, o parser do action junta tudo no jsonb. `onEndereco`
 *  recebe o endereço resolvido pelo ViaCEP: no compacto o hospedeiro usa
 *  pra alimentar os campos simples cidade/UF que vivem fora do bloco. */
export function DadosCivisFields({
  defaults,
  opcional,
  prefix = "",
  compacto,
  permitirExterior,
  onEndereco,
}: {
  defaults?: DadosCivis | null;
  opcional?: boolean;
  prefix?: string;
  compacto?: boolean;
  /** Os fluxos atuais já entendem `sem_cep_br`: assinatura usa
   *  parseEnderecoCivilForm e os dialogs admin passam por parseCivis, que
   *  preserva o modo exterior sem aplicar normalização brasileira. */
  permitirExterior?: boolean;
  onEndereco?: (endereco: ViaCepEndereco) => void;
}) {
  const req = opcional ? undefined : true;
  const n = (k: string) => `${prefix}${k}`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {!compacto && (
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor={n("nome_civil")}>Nome civil completo</Label>
          <Input
            id={n("nome_civil")}
            name={n("nome_civil")}
            required={req}
            autoComplete="name"
            autoCapitalize="words"
            defaultValue={defaults?.nome_civil ?? ""}
          />
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor={n("rg")}>RG</Label>
        <Input
          id={n("rg")}
          name={n("rg")}
          required={req}
          placeholder="12.345.678-9"
          autoComplete="off"
          defaultValue={defaults?.rg ?? ""}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={n("cpf")}>CPF</Label>
        <Input
          id={n("cpf")}
          name={n("cpf")}
          required={req}
          inputMode="numeric"
          autoComplete="off"
          maxLength={14}
          placeholder="000.000.000-00"
          onInput={onInputMask(maskCpf)}
          defaultValue={defaults?.cpf ? cpfMask(defaults.cpf) : ""}
        />
      </div>
      {!compacto && (
        <div className="space-y-2">
          <Label htmlFor={n("data_nascimento")}>Data de nascimento</Label>
          <Input
            id={n("data_nascimento")}
            name={n("data_nascimento")}
            type="date"
            autoComplete="bday"
            defaultValue={defaults?.data_nascimento ?? ""}
          />
        </div>
      )}
      <EnderecoCivilFields
        defaults={defaults?.endereco}
        prefix={prefix}
        opcional={opcional}
        compacto={compacto}
        permitirExterior={permitirExterior}
        onEndereco={onEndereco}
      />
    </div>
  );
}

/** A action devolve só a frase: daqui sai o campo de que ela fala. A validação
 *  continua toda no servidor. */
const CAMPOS_DO_ERRO: [RegExp, string[]][] = [
  [/nome civil/i, ["nome_civil"]],
  [/\bRG\b/, ["rg"]],
  [/CPF/, ["cpf"]],
  [/nascimento/i, ["data_nascimento"]],
  [/nome completo/i, ["assinatura_texto"]],
  [/parentesco/i, ["parentesco"]],
  [/endereço/i, ["cep", "logradouro", "numero", "bairro", "cidade", "uf"]],
  [/\bUF\b/, ["uf"]],
  [/CEP/, ["cep"]],
];

function campoDoErro(
  form: HTMLFormElement | null,
  msg: string
): HTMLInputElement | null {
  const nomes = CAMPOS_DO_ERRO.find(([re]) => re.test(msg))?.[1];
  if (!form || !nomes) return null;
  const campos = nomes
    .map((n) => form.querySelector<HTMLInputElement>(`input[name="${n}"]`))
    .filter((el) => el != null);
  return campos.find((el) => !el.value.trim()) ?? campos[0] ?? null;
}

/** Form de assinatura — o preview do documento fica por conta da página;
 *  aqui são os dados civis, o aceite e o nome digitado. `acao` é a server
 *  action (assinarTermo logado / assinarComToken por link). */
export function AssinaturaForm({
  modo,
  alvoNome,
  acao,
  dados,
  parentesco,
  etapas,
  onSucesso,
  id,
  semBotao,
  onMudanca,
  onPendingChange,
}: {
  modo: "termo" | "autorizacao";
  /** nome do jovem (autorização) — read-only, vem do servidor */
  alvoNome?: string;
  acao: (formData: FormData) => Promise<Resultado>;
  /** dados civis já na ficha (0046) — o form nasce preenchido, a pessoa só
   *  confere/corrige e digita o nome */
  dados?: DadosCivis | null;
  /** parentesco já cadastrado (autorização) */
  parentesco?: string;
  /** passo a passo numerado da página — quando ativo, o bloco final ganha
   *  o título "3 · Assine" com a âncora que o índice de etapas aponta */
  etapas?: boolean;
  /** chamada depois do ok da action — o passo de termo do onboarding usa
   *  pra avançar pro fechamento (o router.refresh() interno continua; a
   *  instância do wizard sobrevive ao refresh e preserva o step) */
  onSucesso?: () => void;
  /** id do <form> — o botão externo do rodapé fixo submete via `form=` */
  id?: string;
  /** o primário mora no rodapé fixo do wizard — sem submit interno */
  semBotao?: boolean;
  /** cada tecla/autocomplete reemite o retrato dos civis — o preview do
   *  documento interpola o que já foi digitado (REALIZA-497) */
  onMudanca?: (d: CivisDigitados) => void;
  /** espelha `pending` pro rodapé fixo (desabilita/subtitui o primário) */
  onPendingChange?: (p: boolean) => void;
}) {
  const [pending, start] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [campoErrado, setCampoErrado] = useState<HTMLInputElement | null>(null);
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    onPendingChange?.(pending);
    // o cleanup solta o pending do rodapé fixo quando o passo desmonta
    // no meio do submit — sem ele "Assinar depois" ficava morto
    return () => onPendingChange?.(false);
  }, [pending, onPendingChange]);

  /** FormData → retrato dos civis — mesmos `name`s do parseDadosCivis, só
   *  que tolerante: vazio vira null e o preview repõe o blank sublinhado. */
  function retrato(): CivisDigitados {
    const f = formRef.current;
    const s = (k: string) => String(f ? new FormData(f).get(k) ?? "" : "").trim();
    return {
      nome_civil: s("nome_civil") || null,
      rg: s("rg") || null,
      cpf: s("cpf").replace(/\D/g, "") || null,
      data_nascimento: s("data_nascimento") || null,
      endereco: {
        logradouro: s("logradouro") || null,
        numero: s("numero") || null,
        complemento: s("complemento") || null,
        bairro: s("bairro") || null,
        cidade: s("cidade") || null,
        uf: s("uf") || null,
        cep: s("cep").replace(/\D/g, "") || null,
        sem_cep_br: ["1", "on", "true"].includes(s("sem_cep_br").toLowerCase()),
      },
      parentesco: s("parentesco") || null,
    };
  }

  /** O autofill do ViaCEP escreve nos inputs controlados fora do ciclo de
   *  change — junta o endereço resolvido ao retrato atual e reemite. */
  function reportarAutofill(endereco: ViaCepEndereco) {
    const atual = retrato();
    onMudanca?.({
      ...atual,
      endereco: {
        ...atual.endereco,
        logradouro: endereco.logradouro,
        bairro: endereco.bairro,
        cidade: endereco.cidade,
        uf: endereco.uf,
      },
    });
  }

  function marcar(el: HTMLInputElement | null) {
    campoErrado?.removeAttribute("aria-invalid");
    campoErrado?.removeAttribute("aria-describedby");
    el?.setAttribute("aria-invalid", "true");
    el?.setAttribute("aria-describedby", "assinatura-erro");
    el?.focus();
    setCampoErrado(el);
  }

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      setErro(null);
      marcar(null);
      try {
        const res = await acao(fd);
        if (res?.error) {
          setErro(res.error);
          marcar(campoDoErro(formRef.current, res.error));
          return;
        }
        toast.success("Documento assinado.");
        router.refresh();
        onSucesso?.();
      } catch {
        // action rejeitada (rede, sessão) sem catch deixava o pending
        // preso — o primário externo nunca destravava
        setErro("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <form
      ref={formRef}
      id={id}
      onSubmit={onSubmit}
      onChange={(e) => {
        if ((e.target as Element) === campoErrado) {
          marcar(null);
          setErro(null);
        }
        onMudanca?.(retrato());
      }}
      // autofill do browser/gerenciador não dispara change — foco/blur
      // reemitem o retrato e o documento vivo interpola (REALIZA-503)
      onFocusCapture={() => onMudanca?.(retrato())}
      onBlurCapture={() => onMudanca?.(retrato())}
      // validação é a da action (mensagens pt-BR no card): o submit
      // externo (form=id) mostraria a bolha nativa em inglês
      noValidate
      className="grid gap-6"
    >
      {modo === "autorizacao" && (
        <>
          <div className="space-y-2">
            {/* rotula um <p> read-only — <p> em vez de <Label> órfão */}
            <p className="text-sm font-medium">Jovem autorizado(a)</p>
            <p className="rounded-lg bg-muted px-3 py-2.5 text-sm font-medium">
              {alvoNome}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="parentesco">Seu parentesco com o(a) jovem</Label>
            <Input
              id="parentesco"
              name="parentesco"
              required
              placeholder="Mãe, pai, avó, tio…"
              autoCapitalize="sentences"
              defaultValue={parentesco ?? ""}
            />
          </div>
        </>
      )}

      <DadosCivisFields
        defaults={dados}
        permitirExterior
        onEndereco={reportarAutofill}
      />

      {etapas && (
        <h3
          id="assinar"
          className="scroll-mt-4 border-t border-border pt-5 text-sm font-semibold"
        >
          3 · Assine
        </h3>
      )}

      <label className="flex items-start gap-3 rounded-xl border border-input bg-muted/40 p-3.5 text-sm leading-relaxed sm:p-4">
        <Checkbox name="aceite" required className="mt-0.5" />
        <span>
          Li o documento acima e declaro que as informações são verdadeiras.
          Entendo que esta assinatura eletrônica tem a mesma validade de uma
          assinatura em papel.
        </span>
      </label>

      <div className="space-y-2">
        <Label htmlFor="assinatura_texto">Assinatura: digite seu nome completo</Label>
        <Input
          id="assinatura_texto"
          name="assinatura_texto"
          required
          autoComplete="name"
          autoCapitalize="words"
          placeholder="Como consta no documento"
          className="font-medium italic"
        />
      </div>

      {erro &&
        (() => {
          const aviso = (
            <p
              id="assinatura-erro"
              role="alert"
              className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {erro}
            </p>
          );
          // logo abaixo do campo de que fala; sem campo, aqui no pé
          return campoErrado?.parentElement
            ? createPortal(aviso, campoErrado.parentElement)
            : aviso;
        })()}

      {/* w-full no mobile como todo CTA público — no desktop volta ao
          tamanho natural alinhado à esquerda do form. `semBotao`: no
          wizard o primário mora no rodapé fixo (submit via form=id) */}
      {!semBotao && (
        <Button type="submit" disabled={pending} className="h-12 w-full justify-center sm:h-9 sm:w-auto sm:px-8">
          {pending ? (
            <CircleNotch size={16} className="animate-spin" aria-hidden />
          ) : (
            <Signature size={16} aria-hidden />
          )}
          {pending ? "Assinando…" : "Assinar eletronicamente"}
        </Button>
      )}
    </form>
  );
}
