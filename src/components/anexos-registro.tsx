"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleNotch, Paperclip, Trash } from "@phosphor-icons/react";
import { toast } from "@/lib/toast";
import { formatDiaMes, formatTamanho } from "@/lib/ciclo";
import type { RegistroAnexo } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { novoUuid } from "@/lib/uuid";
import { prepararArquivoAnexo } from "@/lib/anexo-imagem";

// teto do storage no plano atual — o bucket também limita (0185)
const LIMITE_BYTES = 50 * 1024 * 1024;
const BUCKET = "registro-anexos";
// allowlist explícita — image/* admitiria SVG (conteúdo ativo) e HEIC (não renderiza)
const TIPOS_ACEITOS = ["application/pdf", "image/png", "image/jpeg", "image/webp"];
export const ACCEPT_ANEXO = TIPOS_ACEITOS.join(",");
const ACCEPT = ACCEPT_ANEXO;

/** Mensagem de recusa do arquivo, ou null quando ele pode subir — a mesma
 *  régua no uploader do card e no passo 3 do registro novo. */
export function recusaDoAnexo(file: File): string | null {
  if (!TIPOS_ACEITOS.includes(file.type))
    return "Formato não aceito: use PDF, PNG, JPG ou WebP.";
  if (file.size > LIMITE_BYTES)
    return "O arquivo passa de 50 MB. Envie uma versão menor.";
  return null;
}

/** Nome do arquivo entra no path do storage — fica em ASCII seguro. */
function saneiaNome(nome: string): string {
  const limpo = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return limpo || "anexo";
}

/** Sobe um arquivo de evidência pro registro — row de metadados, depois o
 *  objeto no storage. Nunca lança: devolve a row gravada ou a mensagem de
 *  erro pronta pro toast. */
export async function enviarAnexo(
  registroId: string,
  autorId: string,
  file: File
): Promise<{ row: RegistroAnexo } | { error: string }> {
  try {
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    // foto de câmera desce comprimida (WebP ~200 KB); PDF e imagem pequena
    // passam intactos — a row guarda nome/tamanho/mime do que subiu de fato
    const enviavel = await prepararArquivoAnexo(file);
    const path = `${registroId}/${novoUuid()}-${saneiaNome(enviavel.name)}`;

    // 1) a row de metadados vem ANTES do arquivo — a policy de INSERT do
    //    storage só aceita objeto cujo path já exista em registro_anexos
    const { data: row, error: rowError } = await supabase
      .from("registro_anexos")
      .insert({
        registro_id: registroId,
        path,
        nome: enviavel.name,
        tamanho: enviavel.size,
        mime: enviavel.type,
        created_by: autorId,
      })
      .select("id, registro_id, path, nome, tamanho, mime, created_by, created_at")
      .single();
    if (rowError || !row) {
      return { error: "Não foi possível registrar o anexo. Tente de novo." };
    }

    // 2) o arquivo em si
    const { error: upError } = await supabase.storage
      .from(BUCKET)
      .upload(path, enviavel);
    if (upError) {
      // sem o arquivo a row não vale (e seguraria o path pra sempre) —
      // se nem a limpeza rodar a row órfã fica: loga no console
      const { error: delError } = await supabase
        .from("registro_anexos")
        .delete()
        .eq("id", row.id);
      if (delError)
        console.error("enviarAnexo: limpeza da row de metadados:", delError);
      return { error: "Falha ao enviar o arquivo. Tente de novo." };
    }
    return { row: row as RegistroAnexo };
  } catch {
    return { error: "Sem conexão. Tente de novo." };
  }
}

export function AnexosRegistro({
  registroId,
  autorId,
  podeAnexar,
  podeRemover,
  anexos,
}: {
  registroId: string;
  /** Mantido no contrato do bloco do registro (o path é por registro_id). */
  duplaId: string;
  /** Profile de quem anexa — vira `created_by` na row de metadados. */
  autorId: string;
  /** Anexar é escrita do mentor (RLS mentor-only). */
  podeAnexar: boolean;
  /** Remover cobre moderação da coordenação (RLS mentor+coord). */
  podeRemover: boolean;
  anexos: RegistroAnexo[];
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  // deltas otimistas sobre a prop — o servidor segue a fonte da verdade:
  // o refresh traz a lista canônica e os extras já nela saem pelo dedupe.
  // Host com prop estática (a etapa pós-save do RegistroForm) precisa ver
  // o anexo na hora, sem depender de refresh no pai — derivar a lista vale
  // mais que espelhar estado em efeito
  const [extras, setExtras] = useState<RegistroAnexo[]>([]);
  const [removidos, setRemovidos] = useState<ReadonlySet<string>>(new Set());
  const mostrados = useMemo(() => {
    const naLista = new Set(anexos.map((a) => a.id));
    return [
      ...anexos.filter((a) => !removidos.has(a.id)),
      ...extras.filter((x) => !naLista.has(x.id) && !removidos.has(x.id)),
    ];
  }, [anexos, extras, removidos]);

  function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // limpa o input pra escolher o mesmo arquivo de novo disparar onChange
    e.target.value = "";
    if (!file) return;

    const recusa = recusaDoAnexo(file);
    if (recusa) {
      toast.error(recusa);
      return;
    }

    start(async () => {
      const res = await enviarAnexo(registroId, autorId, file);
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success("Arquivo anexado.");
      setExtras((prev) => [...prev, res.row]);
      router.refresh();
    });
  }

  async function removerAnexo(a: RegistroAnexo): Promise<{ error?: string; ok?: boolean }> {
    const modulo = await import("@/lib/supabase/client").catch(() => null);
    if (!modulo) return { error: "Sem conexão. Tente de novo." };
    const supabase = modulo.createClient();
    // objeto primeiro: a policy de DELETE do storage exige a row de metadados
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([a.path]);
    if (storageError) return { error: "Não foi possível remover o arquivo." };
    const { error: rowError } = await supabase
      .from("registro_anexos")
      .delete()
      .eq("id", a.id);
    if (rowError)
      return { error: "O arquivo saiu, mas a referência ficou. Atualize a página." };
    setRemovidos((prev) => new Set(prev).add(a.id));
    return { ok: true };
  }

  // estado vazio não renderiza nada — o botão de anexar mora junto ao registro
  if (mostrados.length === 0 && !podeAnexar) return null;

  return (
    <div className="space-y-2 pt-1">
      {mostrados.length > 0 && (
        <ul className="space-y-1.5">
          {mostrados.map((a) => (
            <li key={a.id} className="text-xs">
              <span className="flex min-w-0 items-center gap-1.5">
                <Paperclip size={12} className="shrink-0 text-muted-foreground" />
                <a
                  href={`/api/anexo/${a.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={a.nome}
                  // min-h-11: o link é o alvo de toque do anexo no celular
                  // (o texto-xs sozinho batia ~16px); no desktop a linha
                  // volta à densidade normal
                  className="flex min-h-11 min-w-0 flex-1 items-center truncate underline underline-offset-2 hover:text-foreground md:min-h-0 md:inline"
                >
                  {a.nome}
                </a>
                {podeRemover && (
                  <ConfirmDeleteButton
                    titulo={`Remover "${a.nome}"?`}
                    descricao="O arquivo sai do registro e é apagado."
                    sucesso={`Anexo "${a.nome}" removido.`}
                    onConfirm={() => removerAnexo(a)}
                    trigger={
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remover ${a.nome}`}
                        className="size-11 shrink-0 text-muted-foreground md:size-6"
                      >
                        <Trash size={13} />
                      </Button>
                    }
                  />
                )}
              </span>
              {/* meta na linha 2 — nome fica com a largura total (o recuo
                  alinha com o texto, depois do clipe de 12px + gap 6px) */}
              <span className="block pl-4.5 text-muted-foreground">
                {[
                  a.tamanho != null ? formatTamanho(a.tamanho) : null,
                  a.autor?.nome ? `por ${a.autor.nome}` : null,
                  formatDiaMes(a.created_at),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {podeAnexar && (
        <div className="space-y-1">
          <input
            ref={fileRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={onPick}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={pending}
            aria-busy={pending}
            onClick={() => fileRef.current?.click()}
          >
            {pending ? <CircleNotch size={14} className="animate-spin" /> : <Paperclip size={14} />}
            {pending ? "Enviando…" : "Anexar arquivo"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Foto ou PDF de até 50 MB.
          </p>
        </div>
      )}
    </div>
  );
}
