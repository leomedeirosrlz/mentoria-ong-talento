"use client";

import { Camera, ImageSquare, Trash } from "@phosphor-icons/react";
import { useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { setAvatarJovem } from "@/lib/actions-jovem";
import {
  AVATAR_ACCEPT,
  AVATAR_MAX_BYTES,
  avatarPublicUrl,
  avisoImagemGrande,
} from "@/lib/avatar";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { novoUuid } from "@/lib/uuid";

const BOTAO =
  "absolute -right-2 -bottom-2 grid size-11 cursor-pointer place-items-center rounded-full bg-card text-foreground shadow-[var(--shadow-border)] transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/** Foto do jovem (REALIZA-419): o upload vai na pasta do profile_id (a policy
 *  do bucket `avatares` garante) e setAvatarJovem grava o caminho. A câmera
 *  abre "Trocar" e "Remover"; sem foto, vai direto ao arquivo. */
export function FotoPerfil({
  nome,
  pasta,
  src: inicial,
  fallbackSrc,
}: {
  nome: string;
  /** profile_id: a policy do bucket só deixa escrever na pasta própria */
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
  const escolherArquivo = () => fileRef.current?.click();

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
    <div className="relative shrink-0">
      <Avatar
        nome={nome}
        papel="mentorado"
        src={src}
        fallbackSrc={fallbackSrc}
        size={72}
        className="size-18! outline outline-1 outline-[var(--brand-ink)]/15"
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
      {src ? (
        <DropdownMenu>
          <DropdownMenuTrigger aria-label="Trocar ou remover foto" disabled={uploading} className={BOTAO}>
            <Camera size={16} aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-44">
            <DropdownMenuItem className="min-h-11" onClick={escolherArquivo}>
              <ImageSquare size={16} aria-hidden />
              Trocar foto
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11" onClick={() => setConfirmando(true)}>
              <Trash size={16} aria-hidden />
              Remover foto
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <button type="button" aria-label="Trocar foto" disabled={uploading} onClick={escolherArquivo} className={BOTAO}>
          <Camera size={16} aria-hidden />
        </button>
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
