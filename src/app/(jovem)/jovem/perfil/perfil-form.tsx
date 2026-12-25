"use client";

import { Camera, CaretDown } from "@phosphor-icons/react";
import {
  CampoDisponibilidade,
  CampoEscolaridade,
  CampoInteresses,
  CampoUf,
} from "@/components/campos-pessoais";
import { SignOutButton } from "@/components/signout-button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FormSurface } from "@/components/form-surface";
import { Avatar } from "@/components/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  disponibilidadeTexto,
  disponibilidadeVazia,
  ESCOLARIDADE_LABELS,
  formatWhatsApp,
} from "@/lib/ciclo";
import { maskWhatsApp } from "@/lib/utils";
import { updateMeuPerfil } from "@/lib/actions";
import {
  salvarDisponibilidadeJovem,
  salvarFichaJovem,
  setAvatarJovem,
} from "@/lib/actions-jovem";
import { createClient } from "@/lib/supabase/client";
import {
  avatarPublicUrl,
  AVATAR_ACCEPT,
  AVATAR_MAX_BYTES,
  avisoImagemGrande,
} from "@/lib/avatar";
import { novoUuid } from "@/lib/uuid";
import {
  BotaoLapis,
  ChipsTags,
  cliqueSoDoDialog,
  ContaLinha,
  DialogoEmail,
  DialogoSenha,
  Linha,
} from "@/app/(app)/perfil/perfil-form";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "@/lib/toast";
import { TemaToggle } from "@/components/tema-toggle";
import type { Tema } from "@/lib/tema";
import type {
  Disponibilidade,
  Escolaridade,
  JovemPerfil,
  Profile,
} from "@/lib/types";

/** Perfil do jovem no desenho do /perfil de staff — mesmos primitivos
 *  (Linha, lápis→Dialog, ContaLinha): a diferença honesta é o escopo —
 *  dados de conta e apresentação descem em profiles via updateMeuPerfil
 *  (o canônico); os 3 auto-descritivos da ficha (objetivos, motivação,
 *  escolaridade) vão pela RPC jovem_update_ficha porque
 *  mentorados não tem UPDATE pro papel. */
function DialogoDados({ me }: { me: Profile }) {
  const formId = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [sujo, setSujo] = useState(false);
  const [interesses, setInteresses] = useState<string[]>(me.interesses ?? []);
  const [bioLen, setBioLen] = useState(me.bio?.length ?? 0);

  function aoMudarAberto(proximo: boolean) {
    if (proximo) {
      setInteresses(me.interesses ?? []);
      setBioLen(me.bio?.length ?? 0);
      setSujo(false);
    }
    setOpen(proximo);
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvando(true);
    try {
      const res = await updateMeuPerfil(new FormData(e.currentTarget));
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Alterações salvas.");
      setSujo(false);
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={aoMudarAberto}
      trigger={
        <BotaoLapis label="Editar seus dados" className="-mr-1.5 -my-1.5" />
      }
      titulo="Seus dados"
      descricao="Seu mentor e a coordenação usam esses contatos pra falar com você."
      size="xl"
      confirmarFechar={sujo}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => aoMudarAberto(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={salvar}
        onChange={() => setSujo(true)}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="jf-nome-social">Como quer ser chamado(a)</Label>
            <Input
              id="jf-nome-social"
              name="nome_social"
              maxLength={150}
              defaultValue={me.nome_social ?? ""}
              placeholder="Apelido ou nome social"
              autoComplete="nickname"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="jf-whatsapp">Seu WhatsApp</Label>
            <Input
              id="jf-whatsapp"
              name="whatsapp"
              inputMode="tel"
              autoComplete="tel"
              maxLength={15}
              defaultValue={formatWhatsApp(me.whatsapp)}
              onInput={(e) => {
                e.currentTarget.value = maskWhatsApp(e.currentTarget.value);
              }}
              placeholder="(11) 91234-5678"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="jf-cidade">Cidade</Label>
            <Input
              id="jf-cidade"
              name="cidade"
              maxLength={100}
              defaultValue={me.cidade ?? ""}
              autoComplete="address-level2"
            />
          </div>
          <CampoUf defaultValue={me.uf ?? ""} />
        </div>
        <CampoInteresses
          value={interesses}
          onChange={(v) => {
            setInteresses(v);
            setSujo(true);
          }}
        />
        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <Label htmlFor="jf-bio">Sobre você</Label>
            <span
              aria-hidden
              className="text-xs tabular-nums text-muted-foreground"
            >
              {bioLen}/1.000
            </span>
          </div>
          <Textarea
            id="jf-bio"
            name="bio"
            rows={3}
            maxLength={1000}
            defaultValue={me.bio ?? ""}
            onChange={(e) => setBioLen(e.target.value.length)}
            placeholder="O que você estuda, o que curte fazer, o que quer aprender com a mentoria."
          />
        </div>
      </form>
    </FormSurface>
  );
}

/** "Seus dados" — o análogo do "Perfil público" de staff: preview em
 *  <dl> sempre visível e edição na FormSurface do lápis, nunca inline. */
export function DadosSecao({ me }: { me: Profile }) {
  return (
    <section className="max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:p-6 sm:shadow-[var(--shadow-border)]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">
            Seus dados
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Seu mentor e a coordenação usam esses contatos pra falar com você.
          </p>
        </div>
        <DialogoDados me={me} />
      </div>
      <dl className="mt-4 space-y-4">
        <Linha rotulo="Como quer ser chamado(a)" valor={me.nome_social?.trim() || "Não informado"} />
        <Linha rotulo="WhatsApp" valor={formatWhatsApp(me.whatsapp) || "Não informado"} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Linha
            rotulo="Cidade"
            valor={me.cidade?.trim() || "Não informado"}
            className="sm:col-span-2"
          />
          <Linha rotulo="UF" valor={me.uf?.trim() || "Não informado"} />
        </div>
        <Linha
          rotulo="Interesses"
          valor={
            me.interesses?.length ? <ChipsTags itens={me.interesses} /> : "Não informado"
          }
        />
        <Linha rotulo="Sobre você" valor={me.bio?.trim() || "Não informado"} />
      </dl>
    </section>
  );
}

/** Foto do jovem no banner (REALIZA-419) — mesmo protocolo do /perfil de
 *  staff: upload instantâneo na pasta do profile_id (a policy do bucket
 *  `avatares` garante), setAvatarJovem grava mentorados.avatar_path e a
 *  troca aplica no estado local sem refresh. O botão "Remover foto" é
 *  irmão do avatar no flex do header, não filho deste wrapper. */
export function FotoPerfil({
  nome,
  pasta,
  src: inicial,
  fallbackSrc,
}: {
  nome: string;
  /** profile_id — a policy do bucket só deixa escrever na pasta própria */
  pasta: string;
  src: string | null;
  /** Gravatar já confirmado no server; null = iniciais direto */
  fallbackSrc: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [confirmando, setConfirmando] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState<string | null>(inicial);
  const [uploading, setUploading] = useState(false);

  async function trocarFoto(file: File) {
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error(avisoImagemGrande(file.size));
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "png";
      const path = `${pasta}/${novoUuid()}.${ext}`;
      const { error } = await supabase.storage
        .from("avatares")
        .upload(path, file, { contentType: file.type });
      if (error) {
        toast.error("Não foi possível enviar a foto. Tente de novo.");
        return;
      }
      const res = await setAvatarJovem(path);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      setSrc(avatarPublicUrl(path));
      toast.success("Foto atualizada.");
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function removerFoto() {
    setConfirmando(false);
    setUploading(true);
    try {
      const res = await setAvatarJovem(null);
      if ("error" in res) {
        toast.error(res.error);
      } else {
        setSrc(null);
        toast.success("Foto removida.");
      }
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex shrink-0 flex-col items-start gap-1">
      <div className="relative z-10 -mt-10 sm:-mt-12">
        <Avatar
          nome={nome}
          papel="mentorado"
          src={src}
          fallbackSrc={fallbackSrc}
          size={80}
          className="size-20! ring-4 ring-card outline outline-1 outline-[var(--brand-ink)]/15 sm:size-24!"
        />
        <input
          ref={fileRef}
          type="file"
          accept={AVATAR_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void trocarFoto(f);
          }}
        />
        <button
          type="button"
          aria-label="Trocar foto"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
          className="absolute -right-2 -bottom-2 grid size-11 place-items-center rounded-full bg-card text-foreground shadow-[var(--shadow-border)] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:-right-1 sm:-bottom-1 sm:size-9"
        >
          <Camera size={15} aria-hidden />
        </button>
      </div>
      {src && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={uploading}
          onClick={() => setConfirmando(true)}
          className="text-muted-foreground"
        >
          Remover foto
        </Button>
      )}
      <Dialog open={confirmando} onOpenChange={setConfirmando}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Remover sua foto?</DialogTitle>
          </DialogHeader>
          <DialogDescription>
            Seu perfil fica sem a foto. Você pode enviar outra quando quiser.
          </DialogDescription>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmando(false)}>
              Voltar
            </Button>
            <Button variant="destructive" onClick={removerFoto}>
              Remover foto
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Corpo do Dialog da ficha — estado próprio e Salvar que chama a RPC
 *  jovem_update_ficha: a escrita é em mentorados, então não usa FormSecao
 *  (que posta pro updateMeuPerfil de profiles). Os 3 campos sempre descem
 *  juntos; vazio vira "limpar" no servidor. */
function DialogoFicha({ perfil }: { perfil: JovemPerfil }) {
  const formId = useId();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [sujo, setSujo] = useState(false);

  function aoMudarAberto(proximo: boolean) {
    if (proximo) setSujo(false);
    setOpen(proximo);
  }

  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSalvando(true);
    try {
      const res = await salvarFichaJovem(new FormData(e.currentTarget));
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Alterações salvas.");
      setSujo(false);
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Sem conexão. Tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <FormSurface
      open={open}
      onOpenChange={aoMudarAberto}
      trigger={<BotaoLapis label="Editar sua ficha" className="-my-3" />}
      titulo="Sua ficha no programa"
      descricao="Um pouco sobre seus objetivos e o que te trouxe ao programa. Só seu mentor e a coordenação veem."
      size="xl"
      confirmarFechar={sujo}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            onClick={() => aoMudarAberto(false)}
          >
            Cancelar
          </Button>
          <Button type="submit" form={formId} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={salvar}
        onChange={() => setSujo(true)}
        className="space-y-4"
      >
        <div className="space-y-2">
          <Label htmlFor="jf-objetivos">Seus objetivos com a mentoria</Label>
          <Textarea
            id="jf-objetivos"
            name="objetivos"
            rows={3}
            maxLength={2000}
            defaultValue={perfil.objetivos ?? ""}
            placeholder="O que você quer alcançar no programa"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="jf-motivacao">O que te motiva a participar</Label>
          <Textarea
            id="jf-motivacao"
            name="motivacao"
            rows={3}
            maxLength={2000}
            defaultValue={perfil.motivacao ?? ""}
            placeholder="O que te trouxe até aqui"
          />
        </div>
        <CampoEscolaridade defaultValue={perfil.escolaridade ?? ""} />
      </form>
    </FormSurface>
  );
}

/** "Sua ficha no programa" (REALIZA-420) — a gaveta no molde do staff:
 *  summary com badge de pendências + lápis que abre o Dialog (o onClick
 *  da summary segura o toggle — ver cliqueSoDoDialog). Os auto-descritivos
 *  ganharam edição própria; o que é da coordenação (ONG de origem, como
 *  você chegou — dado de importação/matching, REALIZA-429 — e o que não
 *  aparece aqui) continua só leitura. Pendência = campo editável vazio. */
export function FichaSecao({ perfil }: { perfil: JovemPerfil | null }) {
  const escolaridadeRotulo = perfil?.escolaridade
    ? (ESCOLARIDADE_LABELS[perfil.escolaridade as Escolaridade] ??
      perfil.escolaridade)
    : null;
  const pendentes = perfil
    ? [perfil.objetivos, perfil.motivacao, perfil.escolaridade].filter(
        (v) => !v?.trim(),
      ).length
    : 0;

  return (
    <details
      className="group/ficha max-sm:border-t max-sm:border-border max-sm:pt-3 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]"
      open={!perfil || pendentes > 0}
    >
      <summary
        onClick={cliqueSoDoDialog}
        className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 py-2 transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:rounded-xl sm:px-6 sm:py-4 sm:group-open/ficha:rounded-b-none [&::-webkit-details-marker]:hidden"
      >
        <span className="text-sm font-semibold">Sua ficha no programa</span>
        {perfil ? (
          pendentes > 0 ? (
            <Badge
              variant="outline"
              className="border-[var(--warn)]/60 font-normal text-[var(--warn-text)]"
            >
              {pendentes} {pendentes === 1 ? "pendente" : "pendentes"}
            </Badge>
          ) : (
            <span className="text-xs text-[var(--ok-text)]">completo</span>
          )
        ) : (
          <Badge
            variant="outline"
            className="border-[var(--warn)]/60 font-normal text-[var(--warn-text)]"
          >
            em ativação
          </Badge>
        )}
        {perfil && <DialogoFicha perfil={perfil} />}
        <CaretDown
          size={15}
          aria-hidden
          className="ml-auto shrink-0 text-muted-foreground transition-transform group-open/ficha:rotate-180"
        />
      </summary>
      <div className="pt-4 pb-2 sm:border-t sm:border-border sm:px-6 sm:pt-5 sm:pb-6">
        {!perfil ? (
          <p className="text-sm text-muted-foreground">
            A coordenação ainda está ativando sua ficha de mentorado. Assim que
            ficar pronta, seus dados aparecem aqui.
          </p>
        ) : (
          <>
            <dl className="space-y-4">
              <Linha
                rotulo="Seus objetivos com a mentoria"
                valor={perfil.objetivos?.trim() || "Não informado"}
                pendente={!perfil.objetivos?.trim()}
              />
              <Linha
                rotulo="O que te motiva"
                valor={perfil.motivacao?.trim() || "Não informado"}
                pendente={!perfil.motivacao?.trim()}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Linha
                  rotulo="Escolaridade"
                  valor={escolaridadeRotulo || "Não informado"}
                  pendente={!perfil.escolaridade}
                />
                <Linha
                  rotulo="Como você chegou"
                  valor={perfil.origem?.trim() || "Não informado"}
                />
              </div>
              <Linha
                rotulo="ONG de origem"
                valor={perfil.ong_origem?.trim() || "Não informado"}
              />
            </dl>
            <p className="mt-4 text-xs text-muted-foreground">
              Você pode editar objetivos, motivação e escolaridade. Os outros
              dados são atualizados pela coordenação.
            </p>
          </>
        )}
      </div>
    </details>
  );
}

/** Corpo do Dialog da grade — estado próprio (remonta a cada abertura, o
 *  rascunho descartado não vaza) e Salvar que chama a RPC do jovem: a
 *  escrita é em mentorados, não em profiles — por isso não usa FormSecao
 *  (que posta pro updateMeuPerfil). */
export function DisponibilidadeCard({
  grade,
}: {
  grade: Disponibilidade | null;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [disp, setDisp] = useState<Disponibilidade | null>(grade);
  const [pending, start] = useTransition();
  const vazia = disponibilidadeVazia(grade);
  const alterada = JSON.stringify(disp) !== JSON.stringify(grade);

  function aoMudarAberto(proximo: boolean) {
    if (proximo) setDisp(grade);
    setOpen(proximo);
  }

  function salvar() {
    start(async () => {
      try {
        const res = await salvarDisponibilidadeJovem(disp);
        if ("error" in res) {
          toast.error(res.error);
          return;
        }
        toast.success("Disponibilidade salva.");
        setOpen(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <section className="max-sm:border-t max-sm:border-border max-sm:pt-5 sm:rounded-xl sm:bg-card sm:p-6 sm:shadow-[var(--shadow-border)]">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold">
            Sua disponibilidade
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Os dias e períodos que costumam ser livres pra você. A agenda
            do seu mentor cruza com eles pra marcar os encontros.
          </p>
        </div>
        <FormSurface
          open={open}
          onOpenChange={aoMudarAberto}
          trigger={
            <BotaoLapis
              label="Editar sua disponibilidade"
              className="-mr-1.5 -my-1.5"
            />
          }
          titulo="Sua disponibilidade"
          descricao="Toque nos dias e períodos em que costuma ter tempo livre. Com a sua grade e a do seu mentor, a agenda acha horários em comum pros encontros."
          size="2xl"
          confirmarFechar={alterada}
          footer={
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => aoMudarAberto(false)}
              >
                Cancelar
              </Button>
              <Button type="button" onClick={salvar} disabled={pending}>
                {pending ? "Salvando…" : "Salvar"}
              </Button>
            </>
          }
        >
          <CampoDisponibilidade value={disp} onChange={setDisp} />
        </FormSurface>
      </div>
      <dl className="mt-4 space-y-4">
        <Linha
          rotulo="Dias e períodos livres"
          valor={disponibilidadeTexto(grade) ?? "Não informado"}
          pendente={vazia}
        />
      </dl>
    </section>
  );
}

/** "Conta" — as mesmas linhas de credencial do perfil de staff:
 *  e-mail, senha, aparência e saída, cada uma abrindo seu Dialog/form real. */
export function ContaSecao({ me, tema }: { me: Profile; tema: Tema }) {
  return (
    <>
      <section className="max-sm:border-t max-sm:border-border max-sm:pt-5 [&>*:not(h2)]:max-sm:px-0 sm:rounded-xl sm:bg-card sm:shadow-[var(--shadow-border)]">
        <h2 className="text-base font-semibold sm:px-6 sm:pt-5">
          Conta
        </h2>
        <ContaLinha
          titulo="E-mail"
          descricao={me.email}
          acao={<DialogoEmail email={me.email} />}
        />
        <ContaLinha
          titulo="Senha"
          descricao="O link de e-mail continua valendo mesmo com senha definida."
          acao={<DialogoSenha email={me.email} />}
          borda
        />
        {/* mesma linha do perfil de staff — preferência do dispositivo,
            não do programa */}
        <ContaLinha
          titulo="Aparência"
          descricao="Aparência do app neste aparelho."
          acao={<TemaToggle tema={tema} />}
          borda
        />
        <ContaLinha
          titulo="Sessão"
          descricao="Sai da sua conta neste aparelho."
          acao={
            <SignOutButton
              variant="outline"
              size="sm"
              iconSize={15}
              formClassName="contents"
            />
          }
          borda
        />
      </section>
    </>
  );
}

