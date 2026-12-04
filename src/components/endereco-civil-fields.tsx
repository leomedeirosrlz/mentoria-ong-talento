"use client";

import { useRef, useState } from "react";
import { CircleNotch } from "@phosphor-icons/react";
import { CheckboxLinha } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { STATUS_CEP, useBuscaCep } from "@/lib/use-busca-cep";
import type { Endereco } from "@/lib/types";
import type { ViaCepEndereco } from "@/lib/viacep";

export type EnderecoCivilFieldsProps = {
  defaults?: Endereco | null;
  prefix?: string;
  opcional?: boolean;
  compacto?: boolean;
  permitirExterior?: boolean;
  onEndereco?: (endereco: ViaCepEndereco) => void;
};

/** Bloco civil de endereço compartilhado. O wrapper `contents` deixa os
 *  campos participarem do grid do hospedeiro como antes da extração — sem
 *  isso o bloco viraria uma célula única e quebraria as linhas históricas
 *  de `/assinar` e dos cadastros admin. */
export function EnderecoCivilFields({
  defaults,
  prefix = "",
  opcional,
  compacto,
  permitirExterior = true,
  onEndereco,
}: EnderecoCivilFieldsProps) {
  const req = opcional ? undefined : true;
  const n = (k: string) => `${prefix}${k}`;
  const e = defaults;
  const [semCepBr, setSemCepBr] = useState(e?.sem_cep_br === true);
  const exterior = permitirExterior && semCepBr;
  const [end, setEnd] = useState({
    logradouro: e?.logradouro ?? "",
    numero: e?.numero ?? "",
    complemento: e?.complemento ?? "",
    bairro: e?.bairro ?? "",
    cidade: e?.cidade ?? "",
    uf: e?.uf ?? "",
  });
  const busca = useBuscaCep({
    cepInicial: e?.cep,
    onEndereco: (endereco) => {
      // Uma busca em voo pode terminar depois do toggle pro exterior — ela
      // nunca deve reescrever o endereço internacional nem alimentar os
      // campos BR simples do hospedeiro.
      if (exterior) return;
      setEnd((atual) => ({
        ...atual,
        logradouro: endereco.logradouro,
        bairro: endereco.bairro,
        ...(compacto
          ? {}
          : { cidade: endereco.cidade, uf: endereco.uf }),
      }));
      onEndereco?.(endereco);
    },
  });

  const blocoRef = useRef<HTMLDivElement>(null);

  /** Autofill do browser/gerenciador escreve nos inputs sem disparar
   *  change — e num campo controlado o estado reporia o valor velho na
   *  render seguinte. Foco ou blur em qualquer campo do bloco adota o que
   *  está no DOM; o CEP adotado segue a régua normal de busca. */
  function adotarAutofill() {
    const root = blocoRef.current;
    if (!root) return;
    const valor = (k: string) =>
      root.querySelector<HTMLInputElement>(`[name="${n(k)}"]`)?.value;
    const cepDom = valor("cep");
    if (!exterior && cepDom !== undefined) busca.onCepBlur(cepDom);
    const incluirCidade = !compacto || exterior;
    const incluirUf = !compacto && !exterior;
    setEnd((atual) => {
      const prox = {
        ...atual,
        logradouro: valor("logradouro") ?? atual.logradouro,
        numero: valor("numero") ?? atual.numero,
        complemento: valor("complemento") ?? atual.complemento,
        bairro: valor("bairro") ?? atual.bairro,
        ...(incluirCidade
          ? { cidade: valor("cidade") ?? atual.cidade }
          : {}),
        ...(incluirUf
          ? { uf: valor("uf")?.toUpperCase() ?? atual.uf }
          : {}),
      };
      return (Object.keys(prox) as (keyof typeof prox)[]).every(
        (k) => prox[k] === atual[k]
      )
        ? atual
        : prox;
    });
  }

  return (
    <div
      ref={blocoRef}
      onFocusCapture={adotarAutofill}
      onBlurCapture={adotarAutofill}
      className="contents"
    >
      {permitirExterior && (
        <div className="sm:col-span-2">
          <CheckboxLinha
            name={n("sem_cep_br")}
            value="1"
            checked={exterior}
            onCheckedChange={(marcado) => setSemCepBr(marcado)}
          >
            <span className="text-sm">Moro fora do Brasil (sem CEP brasileiro)</span>
          </CheckboxLinha>
        </div>
      )}

      {!exterior && (
        <div className="space-y-2">
          <Label htmlFor={n("cep")}>CEP</Label>
          <div className="relative">
            <Input
              id={n("cep")}
              name={n("cep")}
              required={req}
              inputMode="numeric"
              autoComplete="postal-code"
              maxLength={9}
              placeholder="00000-000"
              value={busca.cep}
              onChange={(ev) => busca.onCepChange(ev.target.value)}
              onBlur={(ev) => busca.onCepBlur(ev.currentTarget.value)}
              aria-describedby={n("cep_status")}
            />
            {busca.buscando && (
              <CircleNotch
                size={16}
                aria-hidden
                className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-muted-foreground"
              />
            )}
          </div>
          {busca.status !== "idle" && (
            <p
              id={n("cep_status")}
              aria-live="polite"
              className="text-xs text-muted-foreground"
            >
              {STATUS_CEP[busca.status]}
            </p>
          )}
        </div>
      )}

      {/* a 320px o grid fixo [1fr_100px] espremia o Logradouro em ~124px —
          número vira linha própria abaixo de 420px */}
      <div
        className={
          exterior
            ? "sm:col-span-2 grid grid-cols-1 gap-4"
            : "sm:col-span-2 grid grid-cols-1 min-[420px]:grid-cols-[1fr_100px] gap-4"
        }
      >
        <div className="space-y-2">
          <Label htmlFor={n("logradouro")}>
            {exterior ? "Endereço (rua e número)" : "Logradouro"}
          </Label>
          <Input
            id={n("logradouro")}
            name={n("logradouro")}
            required={req}
            placeholder={exterior ? "250 Bloor St W" : "Rua, avenida…"}
            autoComplete="street-address"
            autoCapitalize="words"
            value={end.logradouro}
            onChange={(ev) => setEnd({ ...end, logradouro: ev.target.value })}
          />
        </div>
        {!exterior && (
          <div className="space-y-2">
            <Label htmlFor={n("numero")}>Número</Label>
            <Input
              id={n("numero")}
              name={n("numero")}
              required={req}
              value={end.numero}
              onChange={(ev) => setEnd({ ...end, numero: ev.target.value })}
            />
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor={n("complemento")}>
          {exterior ? "Complemento ou código postal (opcional)" : "Complemento"}
        </Label>
        <Input
          id={n("complemento")}
          name={n("complemento")}
          placeholder={exterior ? "Apt 402, M8X 0B2" : "Opcional"}
          value={end.complemento}
          onChange={(ev) => setEnd({ ...end, complemento: ev.target.value })}
        />
      </div>

      {!exterior && (
        <div className="space-y-2">
          <Label htmlFor={n("bairro")}>Bairro</Label>
          <Input
            id={n("bairro")}
            name={n("bairro")}
            required={req}
            autoComplete="address-level3"
            autoCapitalize="words"
            value={end.bairro}
            onChange={(ev) => setEnd({ ...end, bairro: ev.target.value })}
          />
        </div>
      )}

      {(!compacto || exterior) && (
        <div className="space-y-2">
          <Label htmlFor={n("cidade")}>{exterior ? "Cidade e país" : "Cidade"}</Label>
          <Input
            id={n("cidade")}
            name={n("cidade")}
            required={req}
            placeholder={exterior ? "Toronto, Canadá" : undefined}
            autoComplete="address-level2"
            autoCapitalize="words"
            value={end.cidade}
            onChange={(ev) => setEnd({ ...end, cidade: ev.target.value })}
          />
        </div>
      )}

      {!compacto && !exterior && (
        <div className="space-y-2">
          <Label htmlFor={n("uf")}>UF</Label>
          <Input
            id={n("uf")}
            name={n("uf")}
            required={req}
            maxLength={2}
            placeholder="SP"
            autoComplete="address-level1"
            className="uppercase"
            value={end.uf}
            onChange={(ev) =>
              setEnd({ ...end, uf: ev.target.value.toUpperCase() })
            }
          />
        </div>
      )}
    </div>
  );
}
