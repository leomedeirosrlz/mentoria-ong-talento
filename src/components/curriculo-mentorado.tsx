"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  CircleNotch,
  DotsThreeVertical,
  LockSimple,
} from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import {
  definirCurriculoMentorado,
  removerCurriculoMentorado,
  salvarCurriculoUrlMentorado,
} from "@/lib/actions";
import { createClient } from "@/lib/supabase/client";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { Input } from "@/components/ui/input";
import { novoUuid } from "@/lib/uuid";

const LIMITE_BYTES = 20 * 1024 * 1024;
const BUCKET = "documentos";
// allowlist explícita — mesma do documento oficial (SVG/HEIC fora)
const TIPOS_ACEITOS = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
const ACCEPT = TIPOS_ACEITOS.join(",");

/** Nome do arquivo entra no path do storage — fica em ASCII seguro. */
function saneiaNome(nome: string): string {
  const limpo = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // combining marks do NFD
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return limpo || "documento";
}

/** Currículo do mentorado (0081) — documento confidencial do matching:
 *  link externo (Drive) que o form coleta e/ou arquivo no bucket privado
 *  `documentos`. Renderiza na ficha de /pessoas pra coordenação e auxiliar
 *  executivo — a page só monta o card pra staff e os campos chegam null
 *  pros demais (view mentorados_curriculo). `podeEditar` é coord-only:
 *  o auxiliar executivo lê, não gerencia. */
export function CurriculoMentorado({
  mentoradoId,
  curriculoPath,
  curriculoUrl,
  podeEditar,
}: {
  mentoradoId: string;
  /** Path no bucket `documentos` — baixado via /api/documento?tipo=curriculo. */
  curriculoPath?: string | null;
  /** Link externo já sanitizado (http/https) pela page. */
  curriculoUrl?: string | null;
  /** Só a coordenação anexa arquivo e edita o link. */
  podeEditar: boolean;
}) {
  const [pending, start] = useTransition();
  const [linkOpen, setLinkOpen] = useState(false);
  const [removerOpen, setRemoverOpen] = useState(false);
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  // arquivo anexado vale mais que o link; com os dois, o link vai pro menu
  const principal = curriculoPath
    ? `/api/documento/${mentoradoId}?tipo=curriculo`
    : curriculoUrl;

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // limpa o input pra escolher o mesmo arquivo de novo disparar onChange
    e.target.value = "";
    if (!file) return;
    if (!TIPOS_ACEITOS.includes(file.type)) {
      toast.error("Formato não aceito. Use PDF, PNG, JPG ou WebP.");
      return;
    }
    if (file.size > LIMITE_BYTES) {
      toast.error("O arquivo passa de 20 MB. Envie uma versão menor.");
      return;
    }
    start(async () => {
      try {
        const supabase = createClient();
        const path = `documentos/${novoUuid()}-${saneiaNome(file.name)}`;
        // 1) o path entra na row ANTES do upload — a policy de INSERT do
        //    storage só aceita objeto cujo name já é curriculo_path de alguém
        const res = await definirCurriculoMentorado(mentoradoId, path);
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        // 2) o arquivo em si
        const { error: upError } = await supabase.storage
          .from(BUCKET)
          .upload(path, file);
        if (upError) {
          // desfaz o vínculo — sem o objeto a referência ficaria morta
          await removerCurriculoMentorado(mentoradoId);
          toast.error("Falha ao enviar o arquivo. Tente de novo.");
          return;
        }
        // 3) na substituição o objeto antigo ficou órfão — remove depois do
        //    upload ok (o path novo já garante a referência)
        if (curriculoPath && curriculoPath !== path) {
          await supabase.storage.from(BUCKET).remove([curriculoPath]);
        }
        toast.success("Currículo anexado.");
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  function salvarLink(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const url = String(new FormData(e.currentTarget).get("curriculo_url") ?? "");
    start(async () => {
      try {
        const res = await salvarCurriculoUrlMentorado(mentoradoId, url);
        if (res?.error) {
          toast.error(res.error);
          return;
        }
        toast.success(url.trim() ? "Link do currículo salvo." : "Link removido.");
        setLinkOpen(false);
        router.refresh();
      } catch {
        toast.error("Sem conexão. Tente de novo.");
      }
    });
  }

  async function removerArquivo(): Promise<{ error?: string; ok?: boolean }> {
    // objeto primeiro: zerar a row depois não deixa arquivo órfão no bucket
    if (curriculoPath) {
      const supabase = createClient();
      const { error: storageError } = await supabase.storage
        .from(BUCKET)
        .remove([curriculoPath]);
      if (storageError) return { error: "Não foi possível remover o arquivo." };
    }
    return removerCurriculoMentorado(mentoradoId);
  }

  return (
    <section className="rounded-xl bg-card px-4 py-2 text-sm shadow-[var(--shadow-border)] sm:px-5">
      <div className="flex min-h-11 items-center gap-2">
        <h2 className="flex items-center gap-1.5 text-lg font-semibold tracking-tight">
          Currículo
          {/* o cadeado carrega sozinho o sinal de confidencialidade, como no
              card de notas */}
          <LockSimple
            size={13}
            role="img"
            aria-label="Confidencial: só coordenação e auxiliar executivo"
            className="text-muted-foreground"
          />
        </h2>
        <div className="ml-auto flex items-center gap-1">
          {principal ? (
            <a
              href={principal}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Abrir currículo
              <span className="sr-only"> (abre em nova aba)</span>
            </a>
          ) : (
            <span className="text-muted-foreground">Nenhum</span>
          )}
          {podeEditar && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Ações do currículo"
                disabled={pending}
                className={buttonVariants({ variant: "ghost", size: "icon", className: "size-11" })}
              >
                {pending ? (
                  <CircleNotch size={16} className="animate-spin" aria-hidden />
                ) : (
                  <DotsThreeVertical size={18} weight="bold" aria-hidden />
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => fileRef.current?.click()}>
                  {curriculoPath ? "Substituir arquivo" : "Anexar arquivo"}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setLinkOpen(true)}>
                  {curriculoUrl ? "Editar link externo" : "Adicionar link externo"}
                </DropdownMenuItem>
                {curriculoPath && curriculoUrl && (
                  <DropdownMenuItem
                    render={<a href={curriculoUrl} target="_blank" rel="noopener noreferrer" />}
                  >
                    Abrir link externo
                  </DropdownMenuItem>
                )}
                {curriculoPath && (
                  <DropdownMenuItem variant="destructive" onClick={() => setRemoverOpen(true)}>
                    Remover arquivo
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
      {/* quem não edita ainda precisa alcançar o link quando há os dois */}
      {!podeEditar && curriculoPath && curriculoUrl && (
        <a
          href={curriculoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center underline underline-offset-2"
        >
          Abrir link externo
        </a>
      )}

      {podeEditar && (
        <>
          {/* fora do menu: o conteúdo dele desmonta ao fechar */}
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={onPick}
          />
          {linkOpen && (
            <form onSubmit={salvarLink} className="flex flex-wrap items-center gap-2 py-2">
              <Input
                name="curriculo_url"
                type="url"
                inputMode="url"
                maxLength={300}
                autoFocus
                defaultValue={curriculoUrl ?? ""}
                placeholder="https://drive.google.com/…"
                aria-label="Link externo do currículo"
                className="min-w-0 flex-1 basis-48"
              />
              <Button type="submit" variant="outline" disabled={pending} aria-busy={pending}>
                Salvar link
              </Button>
              <Button type="button" variant="ghost" onClick={() => setLinkOpen(false)}>
                Cancelar
              </Button>
            </form>
          )}
          <ConfirmDeleteButton
            open={removerOpen}
            onOpenChange={setRemoverOpen}
            titulo="Remover o currículo?"
            descricao="O arquivo é apagado e sai da ficha. Não dá para desfazer."
            sucesso="Currículo removido."
            acao="Remover currículo"
            onConfirm={removerArquivo}
          />
        </>
      )}
    </section>
  );
}
