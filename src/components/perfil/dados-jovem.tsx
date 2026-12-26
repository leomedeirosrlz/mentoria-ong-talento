"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  CampoDisponibilidade,
  CampoEscolaridade,
  CampoInteresses,
  CampoUf,
} from "@/components/campos-pessoais";
import { EnderecoCivilFields } from "@/components/endereco-civil-fields";
import { FormSurface } from "@/components/form-surface";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { marcaAcaoPropria } from "@/lib/acao-propria";
import { updateMeuPerfil } from "@/lib/actions";
import {
  confirmarMeuCadastro,
  salvarMeuEnderecoCivil,
} from "@/lib/actions-cadastro";
import {
  salvarDisponibilidadeJovem,
  salvarFichaJovem,
} from "@/lib/actions-jovem";
import {
  disponibilidadeTexto,
  ESCOLARIDADE_LABELS,
  formatWhatsApp,
} from "@/lib/ciclo";
import { demoAtivoClient } from "@/lib/demo/shared";
import { formatarEnderecoResumo } from "@/lib/endereco-civil";
import { toast } from "@/lib/toast";
import type { Escolaridade } from "@/lib/types";
import { maskWhatsApp } from "@/lib/utils";
import {
  camposQueFaltam,
  montarEnvio,
  proximoQueFalta,
  TITULOS,
  type Campo,
  type DadosDoJovem,
} from "./dados";
import { GrupoDados, LinhaDado } from "./linha-dado";

/** Só o que ajuda a decidir o que escrever, ou diz quem vai ver. */
const AVISOS: Partial<Record<Campo, string>> = {
  whatsapp: "Seu mentor e a coordenação falam com você por ele.",
  disponibilidade: "Marque quando você costuma estar livre.",
  objetivos: "Só seu mentor e a coordenação veem.",
  motivacao: "Só seu mentor e a coordenação veem.",
  endereco: "Não aparece para colegas.",
};

export function DadosJovem({
  inicial,
  origem,
  ongOrigem,
  precisaConfirmar,
}: {
  inicial: DadosDoJovem;
  /** mantidos pela coordenação: só leitura */
  origem: string | null;
  ongOrigem: string | null;
  precisaConfirmar: boolean;
}) {
  const router = useRouter();
  const formId = useId();
  const corpo = useRef<HTMLDivElement>(null);
  const [dados, setDados] = useState(inicial);
  const chegada = JSON.stringify(inicial);
  const [ultimaChegada, setUltimaChegada] = useState(chegada);
  if (chegada !== ultimaChegada) {
    setUltimaChegada(chegada);
    setDados(inicial);
  }

  const [campo, setCampo] = useState<Campo | null>(null);
  // o título continua o mesmo enquanto a folha fecha
  const [ultimo, setUltimo] = useState<Campo>("whatsapp");
  const [completando, setCompletando] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvo, setSalvo] = useState<Campo | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const gravou = useRef(false);

  // controlados: não passam por input nativo
  const [interesses, setInteresses] = useState<string[]>([]);
  const [grade, setGrade] = useState(inicial.ficha?.disponibilidade ?? null);
  // o Select não dispara o onChange do <form>: controlados para marcar o rascunho
  const [uf, setUf] = useState("");
  const [escolaridade, setEscolaridade] = useState("");

  const faltam = camposQueFaltam(dados);
  const ficha = dados.ficha;

  function abrir(c: Campo, emSequencia = false) {
    setCampo(c);
    setUltimo(c);
    setCompletando(emSequencia);
    setSujo(false);
    setErro(null);
    preparar(dados);
  }

  function preparar(d: DadosDoJovem) {
    setInteresses(d.interesses);
    setGrade(d.ficha?.disponibilidade ?? null);
    setUf(d.uf);
    setEscolaridade(d.ficha?.escolaridade ?? "");
  }

  function fechar() {
    setCampo(null);
    if (!gravou.current) return;
    gravou.current = false;
    // só no fim: a comemoração gasta a marca mesmo com a folha aberta
    marcaAcaoPropria();
    router.refresh();
  }

  useEffect(() => {
    if (!campo) return;
    // depois do foco inicial da folha, que iria para a alça ou o fechar
    const t = window.setTimeout(() => {
      // em ordem de preferência: a grade antes dos botões de linha inteira
      const alvo = [
        'input:not([type="hidden"]):not([aria-hidden="true"]), textarea',
        '[role="combobox"], [role="gridcell"] [tabindex="0"]',
        "button",
      ]
        // nos interesses o teclado cobriria as sugestões: foca a primeira
        .slice(campo === "interesses" ? 2 : 0)
        .map((s) => corpo.current?.querySelector<HTMLElement>(s))
        .find(Boolean);
      alvo?.focus();
      if (alvo instanceof HTMLInputElement || alvo instanceof HTMLTextAreaElement)
        alvo.setSelectionRange?.(alvo.value.length, alvo.value.length);
    }, 80);
    return () => clearTimeout(t);
  }, [campo]);

  useEffect(() => {
    if (!salvo) return;
    const t = window.setTimeout(() => setSalvo(null), 4000);
    return () => clearTimeout(t);
  }, [salvo]);

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!campo) return;
    const editado = new FormData(e.currentTarget);
    setSalvando(true);
    setErro(null);
    try {
      const res =
        campo === "disponibilidade"
          ? await salvarDisponibilidadeJovem(grade)
          : campo === "endereco"
            ? await salvarMeuEnderecoCivil(editado)
            : campo === "objetivos" ||
                campo === "motivacao" ||
                campo === "escolaridade"
              ? await salvarFichaJovem(montarEnvio(campo, editado, dados))
              : await updateMeuPerfil(montarEnvio(campo, editado, dados));
      if ("error" in res) {
        const texto = res.error ?? "Não foi possível salvar. Tente de novo.";
        // na demonstração o bloqueio não é erro do campo
        if (demoAtivoClient()) toast.error(texto);
        else setErro(texto);
        return;
      }
      const novo = aplicar(dados, campo, editado, {
        grade,
        interesses,
        endereco: "endereco" in res ? res.endereco : null,
      });
      setDados(novo);
      setSalvo(campo);
      setSujo(false);
      gravou.current = true;
      const proximo = completando ? proximoQueFalta(novo, campo) : undefined;
      if (proximo) {
        setCampo(proximo);
        setUltimo(proximo);
        preparar(novo);
      } else fechar();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  async function confirmar() {
    setConfirmando(true);
    try {
      const res = await confirmarMeuCadastro();
      if ("error" in res) toast.error(res.error);
      else {
        toast.success("Cadastro confirmado.");
        router.refresh();
      }
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setConfirmando(false);
    }
  }

  const linha = (c: Campo, valor: string, incompleto = false) => (
    <LinhaDado
      id={c === "endereco" ? "endereco" : undefined}
      rotulo={TITULOS[c]}
      valor={valor}
      incompleto={incompleto}
      salvo={salvo === c}
      aoTocar={() => abrir(c)}
    />
  );

  const mais = dados.interesses.length - 3;

  return (
    <section className="rounded-xl bg-card px-4 py-3 shadow-[var(--shadow-border)] sm:px-6">
      {/* altura do botão reservada: completar tudo não mexe no resto */}
      <div className="flex min-h-11 flex-wrap items-center justify-end gap-x-2">
        <h2 className="mr-auto text-lg font-semibold tracking-tight">Seus dados</h2>
        {faltam.length > 0 && (
          <>
            <p className="text-xs">
              {faltam.length === 1 ? "Falta 1 dado" : `Faltam ${faltam.length} dados`}
            </p>
            <Button variant="outline" className="min-h-11 px-3" onClick={() => abrir(faltam[0], true)}>
              Completar
            </Button>
          </>
        )}
      </div>

      {precisaConfirmar && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">Confirme seus dados</p>
          <Button variant="outline" className="min-h-11" disabled={confirmando} onClick={confirmar}>
            {confirmando ? "Confirmando…" : "Está tudo certo"}
          </Button>
        </div>
      )}

      <GrupoDados nome="Contato">
        {linha("nome_social", dados.nomeSocial || dados.nome)}
        {linha("whatsapp", formatWhatsApp(dados.whatsapp))}
        {linha("local", [dados.cidade, dados.uf].filter(Boolean).join(", "))}
        {ficha &&
          linha(
            "endereco",
            formatarEnderecoResumo(ficha.endereco) ?? "",
            faltam.includes("endereco")
          )}
      </GrupoDados>
      <GrupoDados nome="Sobre você">
        {linha(
          "interesses",
          dados.interesses.slice(0, 3).join(", ") + (mais > 0 ? ` +${mais}` : "")
        )}
        {linha("bio", dados.bio)}
      </GrupoDados>
      {ficha ? (
        <GrupoDados nome="Mentoria">
          {linha("disponibilidade", disponibilidadeTexto(ficha.disponibilidade) ?? "")}
          {linha("objetivos", ficha.objetivos)}
          {linha("motivacao", ficha.motivacao)}
          {linha(
            "escolaridade",
            ficha.escolaridade
              ? (ESCOLARIDADE_LABELS[ficha.escolaridade as Escolaridade] ??
                  ficha.escolaridade)
              : ""
          )}
        </GrupoDados>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">
          A coordenação ainda está ativando sua ficha de mentorado.
        </p>
      )}

      {ficha && (
        <div className="mt-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
          <dl className="space-y-0.5">
            {[
              ["ONG de origem", ongOrigem],
              ["Como chegou", origem],
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="flex justify-between gap-3">
                <dt className="shrink-0">{rotulo}</dt>
                <dd className="min-w-0 truncate text-right text-foreground" title={valor ?? undefined}>
                  {valor || "Não informado"}
                </dd>
              </div>
            ))}
          </dl>
          <p>A coordenação atualiza.</p>
        </div>
      )}

      <p role="status" className="sr-only">
        {salvo ? `${TITULOS[salvo]}: salvo` : ""}
      </p>

      <FormSurface
        open={campo != null}
        onOpenChange={(o) => !o && fechar()}
        titulo={TITULOS[ultimo]}
        descricao={AVISOS[ultimo]}
        size={ultimo === "disponibilidade" ? "2xl" : "lg"}
        confirmarFechar={sujo}
        footer={
          <>
            <Button type="button" variant="outline" className="min-h-11" onClick={fechar}>
              Cancelar
            </Button>
            <Button type="submit" form={formId} className="min-h-11" disabled={salvando}>
              {salvando
                ? "Salvando…"
                : completando && proximoQueFalta(dados, ultimo)
                  ? "Salvar e continuar"
                  : "Salvar"}
            </Button>
          </>
        }
      >
        <div
          ref={corpo}
          className="[&_[data-slot=input]]:h-12 [&_[data-slot=select-trigger]]:min-h-12"
        >
          <form
            key={ultimo}
            id={formId}
            onSubmit={salvar}
            onChange={() => setSujo(true)}
            className="space-y-3"
          >
            <CampoEmEdicao
              campo={ultimo}
              dados={dados}
              id={`${formId}-campo`}
              interesses={interesses}
              aoMudarInteresses={(v) => {
                setInteresses(v);
                setSujo(true);
              }}
              grade={grade}
              aoMudarGrade={(v) => {
                setGrade(v);
                setSujo(true);
              }}
              uf={uf}
              aoMudarUf={(v) => {
                setUf(v);
                setSujo(true);
              }}
              escolaridade={escolaridade}
              aoMudarEscolaridade={(v) => {
                setEscolaridade(v);
                setSujo(true);
              }}
              erroId={erro ? `${formId}-erro` : undefined}
            />
            {erro && (
              <p id={`${formId}-erro`} role="alert" className="text-sm text-destructive">
                {erro}
              </p>
            )}
          </form>
        </div>
      </FormSurface>
    </section>
  );
}

function CampoEmEdicao({
  campo,
  dados,
  id,
  interesses,
  aoMudarInteresses,
  grade,
  aoMudarGrade,
  uf,
  aoMudarUf,
  escolaridade,
  aoMudarEscolaridade,
  erroId,
}: {
  campo: Campo;
  dados: DadosDoJovem;
  id: string;
  interesses: string[];
  aoMudarInteresses: (v: string[]) => void;
  grade: NonNullable<DadosDoJovem["ficha"]>["disponibilidade"];
  aoMudarGrade: (v: NonNullable<DadosDoJovem["ficha"]>["disponibilidade"]) => void;
  uf: string;
  aoMudarUf: (v: string) => void;
  escolaridade: string;
  aoMudarEscolaridade: (v: string) => void;
  erroId?: string;
}) {
  const erro = { "aria-invalid": erroId ? true : undefined, "aria-describedby": erroId };
  // o título da folha já nomeia o campo: o rótulo fica só para leitor de tela
  const rotulo = (texto: string) => (
    <Label htmlFor={id} className="sr-only">
      {texto}
    </Label>
  );
  const texto = (name: string, valor: string, maxLength: number, placeholder: string) => (
    <>
      {rotulo(TITULOS[campo])}
      <Textarea
        id={id}
        name={name}
        rows={5}
        maxLength={maxLength}
        defaultValue={valor}
        placeholder={placeholder}
        {...erro}
      />
    </>
  );

  switch (campo) {
    case "nome_social":
      return (
        <>
          {rotulo("Como quer ser chamado(a)")}
          <Input
            id={id}
            name="nome_social"
            maxLength={150}
            defaultValue={dados.nomeSocial}
            placeholder="Apelido ou nome social"
            autoComplete="nickname"
            autoCapitalize="words"
            enterKeyHint="done"
            {...erro}
          />
        </>
      );
    case "whatsapp":
      return (
        <>
          {rotulo("Seu WhatsApp")}
          <Input
            id={id}
            name="whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            enterKeyHint="done"
            maxLength={15}
            defaultValue={formatWhatsApp(dados.whatsapp)}
            onInput={(e) => {
              e.currentTarget.value = maskWhatsApp(e.currentTarget.value);
            }}
            placeholder="(11) 91234-5678"
            {...erro}
          />
        </>
      );
    case "local":
      return (
        <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
          <div className="space-y-2">
            <Label htmlFor={id}>Cidade</Label>
            <Input
              id={id}
              name="cidade"
              maxLength={100}
              defaultValue={dados.cidade}
              autoComplete="address-level2"
              autoCapitalize="words"
              {...erro}
            />
          </div>
          <CampoUf value={uf} onChange={aoMudarUf} />
        </div>
      );
    case "interesses":
      return <CampoInteresses value={interesses} onChange={aoMudarInteresses} visiveis={8} />;
    case "bio":
      return texto("bio", dados.bio, 1000, "O que você estuda, curte fazer e quer aprender.");
    case "disponibilidade":
      return <CampoDisponibilidade value={grade} onChange={aoMudarGrade} />;
    case "objetivos":
      return texto("objetivos", dados.ficha?.objetivos ?? "", 2000, "O que você quer alcançar no programa");
    case "motivacao":
      return texto("motivacao", dados.ficha?.motivacao ?? "", 2000, "O que te trouxe até aqui");
    case "escolaridade":
      return <CampoEscolaridade value={escolaridade} onChange={aoMudarEscolaridade} />;
    case "endereco":
      return (
        <div className="grid gap-4 sm:grid-cols-2">
          <EnderecoCivilFields defaults={dados.ficha?.endereco ?? null} />
        </div>
      );
  }
}

/** O que a linha passa a mostrar antes de o servidor devolver a página. */
function aplicar(
  d: DadosDoJovem,
  campo: Campo,
  fd: FormData,
  extra: {
    grade: NonNullable<DadosDoJovem["ficha"]>["disponibilidade"];
    interesses: string[];
    endereco: NonNullable<DadosDoJovem["ficha"]>["endereco"];
  }
): DadosDoJovem {
  const v = (k: string) => {
    const s = String(fd.get(k) ?? "").trim();
    return s === "__nenhum" ? "" : s;
  };
  const naFicha = (patch: Partial<NonNullable<DadosDoJovem["ficha"]>>) =>
    d.ficha ? { ...d, ficha: { ...d.ficha, ...patch } } : d;
  switch (campo) {
    case "nome_social":
      return { ...d, nomeSocial: v("nome_social") };
    case "whatsapp":
      return { ...d, whatsapp: v("whatsapp") };
    case "local":
      return { ...d, cidade: v("cidade"), uf: v("uf") };
    case "interesses":
      return { ...d, interesses: extra.interesses };
    case "bio":
      return { ...d, bio: v("bio") };
    case "disponibilidade":
      return naFicha({ disponibilidade: extra.grade });
    case "endereco":
      return naFicha({ endereco: extra.endereco });
    default:
      return naFicha({ [campo]: v(campo) });
  }
}
