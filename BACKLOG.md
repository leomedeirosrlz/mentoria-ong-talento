# Backlog — realiza.vc

Fila canônica de pendências. Intenção de mudança fica em `specs/`; histórico de decisão, em `docs/planos/`. Itens resolvidos são removidos das listas e somados ao resumo abaixo.

Resolvido até aqui: fuso SP em `ciclo.ts`, datas date-only, CSV multi-linha/BOM/`normWhatsapp`/`emailValido`, enum `sem papel`→`null` + validação de papéis/status, `agendarEncontro` (data inválida, número limitado ao ciclo, não reescreve `realizado`, dupla inativa, fuso resolvido no client com ISO + server aceita naïve como SP, `origem`/`link`/`created_by` preservados), `salvarRegistro` (só encontro passado/realizado da própria dupla, dupla ativa, enums validados, `created_by` só no insert, update→realizado checado), `RegistroForm` gated por data + editável com prefill, encaminhamentos em JSON com dedup + reset pós-salvar + keys estáveis + linha clicável inteira, open redirect em `/auth/confirm`, `erroAmigavel`, RLS endurecido (`0004`), semáforo respeita `iniciada_em` e congela pausada/encerrada + motivo com número real do encontro faltante, trilha completa esconde "agendar", coordenação não agenda/registra, `mentor_profile` não zera em update parcial + sincronizado nas transições de papel, `whatsapp` vazio→`null` e inválido→erro (não apaga campo), signup pentestado, mobile-first completo, copy pt-BR acentuado em `src/` e no seed/migration `0005`.

Reviews set/2026 (5 ondas executadas): RLS silenciosa→`ok:true` eliminada nas actions (`.select("id")`+guard), anti-self em `setPessoaAtivo`/`setPessoaRole`, `mentor_especialista` visível no NovaDuplaDialog + supervisor "Nenhum", remarcar dessincronizado corrigido, `nao_aconteceu` com confirm + reversível (`desfazerNaoAconteceu`), validações de e-mail/whatsapp/supervisor/`iniciada_em` (default = 1ª semana antes do 1º encontro do ciclo, via `inicioDefaultDupla`)/capacidade/números/URL scheme/`javascript:`, import (papel desconhecido→puladas, erro de `mentor_profiles` reportado, dedup intra-arquivo por whatsapp, `mapRole("supervisão")`, `normWhatsapp` respeita `+`, delimitador misto ignorado), loop de login morto (sign-out nas telas bloqueadas), login com erros pt-BR + `try/finally` + `useMemo` + "Usar outro e-mail", nudges naturais por caso (sem motivo interno), "Falar com mentorado" só coord/supervisor com nome, terminologia padronizada ("mentorado", "Programa de Mentoria Social", "ciclo", "Marcar apoio como atendido"), plurais `"(s)"` eliminados, tokens `--ok-text`/`--warn-text`/`--destructive`/`--danger` passando AA, hit areas, labels de Select associadas, `SemaforoDot` `role="img"`, `NudgeButton`→`<a>` com estado "Sem WhatsApp", "em breve" visualmente distinto, `not-found`/`error` pt-BR, "Close"→"Fechar", Lucide→Phosphor (lucide-react sem uso), sonner light fixo, `focus-visible` nos stretched-cards, metadata por rota, `eventoDaSemana` sem encontro velho, `diffDias`/`page.tsx` sem prop `me` morta, empty states agenda/materiais, `createPessoa` com whatsapp/capacidade validados. Migration `0005` aplicada no remoto (2026-09-18): 14 títulos + fases + instrumentos de `ciclo_eventos`, 12 linhas de `materiais` e `registros.atividades` acentuados — verificado com SELECTs, zero pendências.

Sprint set/2026 (agents em paralelo): bug semana 3×2 (agenda passou a usar `eventoDaSemana`, `diffDias` invertido removido); **agenda virou calendário mensal real** (`agenda-calendario.tsx`: grade dom–sáb, nº do encontro na célula, recesso como faixa, detalhe ao tocar, lista do mês, legenda, chip "Semana do Nº"); **guardas de dupla** (mentorado único em ativa/pausada + capacidade do mentor, em `createDupla`/`updateDupla` com `.neq` na própria); contador "X/Y" + disabled nos selects de mentor; prefill de terça-19h no agendamento; `mentor-home` reusando `saude.proximo`; **busca por nome** em `/pessoas` e `/duplas` (client components novos, normalização sem acento); nudge de registro pendente com link direto `#registrar-{id}`; **PWA** (`manifest.webmanifest`, icon/apple-icon/maskable, `themeColor` em `viewport`); matcher do middleware excluindo `manifest.webmanifest` + segment match `/login`.

## Decisões do Thiago (set/2026)

- **Termo do jovem**: `mentorado` — padronizado; "(a)" só onde o gênero importa. "jovem realizador" fica só no badge (nome oficial).
- **Nome do programa**: **Programa de Mentoria Social** — único.
- **"matching"**: termo oficial — mantido.
- **`nao_aconteceu`**: reversível com confirmação — implementado (confirm ao marcar + "Desfazer" na timeline + reagendar via dialog).
- **Re-match pós-encerramento**: válido — `0006` trocou o unique por índice parcial `WHERE status IN ('ativa','pausada')`.
- **`realizado_em`** = quando o encontro aconteceu de fato (não quando registraram) — `salvarRegistro` carimba `data_hora`; retroativo preenche com a data informada.

---

## Polimento contínuo set/2026 (waves de agents — executado)

**Correção/a11y**: `new Date()` de client components virou prop `agora`/`hoje` do server (hydration segura); dashboard voltou a server component (`headers()` → `origem`, `useSyncExternalStore` fora); CTA morto do supervisor; `scroll-mt` na âncora `#registrar-*`; touch targets 44px mobile em `buttonVariants`/`Input`/`SelectTrigger`; `prefers-reduced-motion` global; `.dark` removido (sem toggle); Label↔Select associado em todos os dialogs; fieldset/legend nos grupos do RegistroForm; inputs sem nome acessível corrigidos; selects não cortam mais opções longas; login com `<h1>`/`role="alert"`/foco no painel; `DialogFooter` nos dialogs destrutivos; calendário com `role="grid"` + roving tabindex + setas + `aria-pressed`/`aria-current` + detalhe `aria-live` + todos os dias clicáveis + `fmtCompleta` nos labels; `loading.tsx` no grupo `(app)`; dead code removido (lucide-react, next-themes, ui/{tabs,table,avatar,separator}, svgs boilerplate); `normaliza`→`lib/utils`; `/pessoas` com query leve `getDuplasResumo`; `queries.ts` lança erros (maybeSingle onde null é legítimo); NovaDuplaDialog ordenado + mentorado ocupado disabled; `0006` re-match no remoto; `/16`→`totalEncontros(eventos)` em tudo; `type="submit"` explícito.

**Features**: **encontro retroativo** (`0007` `realizado_em` + `registrarEncontroRetroativo` + dialog + CTAs na página da dupla e home do mentor — mata o falso "em atraso" de quem se encontrou fora da plataforma); **faixa "Esta semana"** no dashboard (realizaram/registros/aguardando + "Copiar resumo" pro WhatsApp da equipe); **semáforo preventivo** ("o Nº encontro é terça e ainda não foi agendado", ≤5d, sem row); **apoio de dupla pausada** visível (encerrada não — capítulo fechado); **TrajetoriaAvaliacoes** (sparkline de 16 dots no card e no header da dupla); **"Da última vez"** no RegistroForm (combinados pendentes com checkbox → conclusão em lote no `salvarRegistro`); **rascunho local** do registro (localStorage por encontro, restore com banner, limpa no submit); tag "criado no Nº encontro" nos encaminhamentos; **metadata do registro** ("Registrado em … por …" + chip "registro tardio" >3d, join `autor:profiles`); página da dupla com encontros futuros colapsados em `<details>`, link de material por encontro, "Falar com mentorado" pro mentor e "Enviar combinados" (wa.me com pendentes, gateado ao mentor); **anexos de evidência** (`0009`: `registro_anexos` + bucket privado `registro-anexos`, ordem row→upload exigida pela policy de storage, RLS testado por role, `/api/anexo/[id]` → signed URL 300s); **interacoes** (`0008`: log de nudges — `/api/nudge` loga + redireciona, `to` validado wa.me-only, dedup 60s anti-double-tap; "Último nudge dd/mm por …" nos cards); **matching board** em `/pessoas` (chip "Sem dupla · N livres", badges "X/Y duplas", "sem termo"/"sem formação", "especialista").

**Registro wizard + agenda**: `RegistroForm` virou wizard de 3 etapas ("Como foi" → "Sinais de atenção" → "Combinados") — etapas montadas com `hidden` (FormData/rascunho intactos), progresso "Passo X de 3" com foco no heading, portão da avaliação no Avançar e no submit, rodapé sticky; `onSaved` dispara em toda gravação; prop `embutido` tira moldura/título pra uso dentro de modal. Na agenda, o encontro realizado-sem-registro (ou agendado vencido) da dupla abre o form **em Dialog** (`sm:max-w-xl`, responsivo por si) — sem sair pra ficha; retroativo criado pela agenda volta pro dia e já abre o modal (`onCreated` nos dialogs substitui o `router.push` quando presente). **Copy**: "Encaminhamentos" → "Combinados" nas superfícies visíveis + linha explicativa na ficha ("Tarefas que a dupla combinou nos encontros — marque quando forem feitas") e "Novos combinados · o que ficou combinado de fazer até a próxima vez" no passo 3; mural sem microcopy de teclas.

**Gamificação de jornada** (`.devin/plan-gamificacao-jornada.md`): `jornadaDaDupla`/`marcosEntre` em `ciclo.ts` (derivação pura, zero backend — sem tabela de marcos/streak/pontos); `TrilhaJornada` = trilha de nós escopada na janela `iniciada_em` (lime = realizado+registro, âmbar = sem registro, anel âmbar = limbo, anel = agendado, riscado = não aconteceu, muted = futuro; "próximo" = anel lime + `aria-current` + ping único — posição não sobrescreve situação), marcos por limiar de posição (Flag/Medal/FlagCheckered/Trophy, só desenhados depois de atingidos), caption de fase real (`ciclo_eventos.fase`, 6 fases), mini-chave contextual; `MarcoNotifier` dispara toast do marco mais alto cruzado via `localStorage` (cobre retroativo/follow-up/correção passiva), só pro mentor; streak **cortado pelo Thiago** ("meio inútil"); staff vê trilha read-only na ficha, dashboard de coord/sup intocado — jornada individual, nunca competição entre duplas.

---

## Sprint visual "sai do genérico" (set/2026) — plano em execução

Diagnóstico (3 audits com skills): tudo `--background`=`--card`=branco puro (sem plano de fundo); `--accent` amarelo pinta hover de menus em ouro num app lime; tipografia de uma nota (font-medium ~66×, zero text-xl); hierarquia invertida na célula do calendário; "semana do encontro" não desenhada; recesso invisível.

**Wave 1 — fundação + calendário + home** ✅ executada (3 agents)
- [x] `globals.css`: bg tingido (hsl 240 2% 97%), `--foreground`→15% (+siblings), `--accent` ouro→neutro, `--brand-yellow` morto removido, tokens `--shadow-border`/`-hover`, `.hatch-recesso`, `.animate-enter-x`+`--dir`, `::selection` lime/ink
- [x] `agenda-calendario`: hoje=círculo ink no numeral, selecionado=ring neutro (scale morreu), numeral top-left tabular, **faixa da semana** (wash lime/8 na row), recesso hatch+label "Recesso", chrome `text-lg`+fase+botão "Hoje"+transição `--dir`, detalhe editorial (número `text-3xl` + caption relativo + próximo evento), legenda 3 itens, lista agrupada por semana
- [x] `dashboard`/`mentor-home`/`duplas-lista`: semáforo na superfície (tint danger/5, warn/8), stats `text-3xl`, barra de progresso lime `N/16`, `Num` sem mono, Sep racionalizado (≤1 `·`), empty states com ícone+hierarquia, painéis internos→`bg-muted/40`

**Wave 2 — identidade** ✅ executada
- [x] **Rail do ciclo** (`1—16` clicável, estados realizado/atual ring/futuro, scrollIntoView no nó atual, reduced-motion) + layout 2-col desktop (detalhe sticky `lg:top-4`, lista full-width)
- [x] `duplas/[id]`: discos lime nos nº realizados (line-through em não-aconteceu), wash warn/5 em registro pendente, `text-balance` h1, `line-clamp-2` títulos, h2 semibold
- [x] Sweep surfaces + tipografia: overline unificado `text-[11px] font-semibold tracking-[0.08em]`, `peer-checked:font` fix, `text-[10px]`→11px, bottom-nav `ok-text`→`brand-ink`, sidebar ativo ink-on-lime, login h1 `text-lg`, `title` attrs, `break-words`

**Anti-slop travado**: sem gradiente/glass/glow/bento, sem deps novas, sem pills decorativas, sem stagger em 35 células, Mitr fica (problema é uso, não escolha).

## Sprint UX — skeletons + onboarding + funil (set/2026)

- [x] **Skeletons por rota** — 6 `loading.tsx` espelhando layout real (home/agenda/duplas/ficha/materiais/pessoas); home movida pra `(app)/(home)/` pra matar o boundary duplo do grupo (era skeleton genérico → skeleton da rota = 2 flashes; agora 1 por navegação)
- [x] **Checklist de setup da coordenação** — `setup-checklist.tsx`: card data-driven que se auto-risca e some quando completo; passos da dupla viram hint, não link (regra do domínio); `getContagemPessoas` head-count
- [x] **Linha de orientação pro mentor** — "Vocês marcam o encontro; depois registram aqui como foi." no header ink
- [x] **Documentos por pessoa** — `0012` no remoto: `documento_path` em profiles/mentorados + bucket privado `documentos` (row→upload exigido pela policy, coord-only leitura/escrita) + `/api/documento/[id]?tipo=` signed URL + seção "Documento oficial" nos dialogs de edição
- [x] **Export CSV do ciclo** — `/api/export` coord-only (403 supervisor/mentor): 12 colunas, `;` + BOM + `\r\n` pro Excel pt-BR, datas em SP, `motivo_reagendamento` incluso; botão "Exportar CSV" em `/duplas`
- [x] **Motivo de reagendamento** (substitui "frequência por pessoa") — `0011` no remoto: `encontros.motivo_reagendamento`; obrigatório quando a data muda num encontro já agendado (mesma data/só link não pede), 5 presets + "outro" livre (2–140), `· remarcado: {motivo}` auditável na timeline
- ~~**Candidatura pública**~~ — descartada por agora (Thiago, set/2026): funil fica no Google Forms, plataforma assume pós-seleção
- ~~**Frequência por pessoa**~~ — descartada: o motivo auditável de remarcação cobre o caso real ("ausência do mentorado") sem schema de participantes

## Sprint UX — caça-gaps (set/2026) ✅ executada

3 auditors + 3 fixers. **O beco sem saída**: encontro `agendado` com hora já passada era invisível (`saude.proximo`/`semRegistro` só viam futuro/`realizado`) → home dizia "ainda não agendado" → dialog sem motivo → servidor exigia motivo. Resolvido: `emLimbo` no `saudadeDaDupla` (agendado-passado vira registro pendente — motivo "agendado já passou — falta o registro", não conta como atraso), `atual` do dialog virou a row real do numero, motivo `required` só quando a data muda de fato, `agendarEncontro` rejeita data passada (aponta pro retroativo).

- [x] **Deep-link completo** — middleware preserva `?next=` (path+query), login-form repassa no `emailRedirectTo` **e** o `location.hash` (`#registrar-{id}` sobrevive ao magic link), `/auth/confirm` devolve `next` no erro, `/api/nudge` idem
- [x] **Login em duas abas** — o link do e-mail abre `/auth/confirmado` (check animado + `window.close` + "continuar" fallback: `window.close` só fecha janelas abertas por script, browsers bloqueiam na maioria) e a aba original entra sozinha via `onAuthStateChange` + poll `getSession` + `visibilitychange`/`focus`; painel "Link enviado" ganhou o aviso "esta página entra sozinha"
- [x] **`RevelarApos`** — gates de tempo (`NaoAconteceuButton`/`RegistroForm`) viram client-tick 30s; tab aberta revela os controles quando a hora do encontro chega
- [x] **Erros honestos** — `me()` null → "Sessão expirada — entre de novo." em 26 actions; try/catch→toast em todos os submits (antes falha de rede era silêncio); API routes devolvem 500 texto em vez de `throw`
- [x] **Coerção silenciosa morta** — `iniciada_em` vazio preserva (não zera), `capacidade` vazio→erro (não vira 1), whatsapp inválido no CSV→pulada (não null), `createMentorado` valida e-mail, `precisa_apoio` sticky na edição, `mentor_profiles` fetch-error não sobrescreve com defaults, `motivo_outro` minLength
- [x] **Infra de navegação** — `!me` no layout virou tela bloqueada (era loop infinito de redirect), nudges da página da dupla logam `duplaId`+`t=contato`, `encontro.link` visível na timeline, rows com pendência fora do `<details>` (âncora sempre alcançável), scroll-to-card após registro retroativo, `duplasPorDia` filtra ativas, `podeExcluir` alinhado ao guard do servidor (`temQualquerDupla` inclui encerrada)
- [x] **Login polish** — email trim+lowercase, autofocus, painel ecoa o e-mail, "Reenviar link ou usar outro e-mail", copy PKCE ("abra no mesmo navegador"), catch nos submits
- [x] **Forms** — autosave flush no unmount (não perde os últimos 500ms), `aviso`→`toast.warning`, editar-registro auto-colapsa, retroativo reseta ao fechar, `accept` restrito (pdf/png/jpg/webp — fora SVG/HEIC), "Baixar modelo" CSV, url required em material-link, "(em dupla)" no editar-dupla, erro de e-mail duplicado nomeia o campo, sonner 8s
- **Manual restante**: template do magic link no dashboard Supabase (PKCE prende o link ao navegador que pediu — se usar `{{ .ConfirmationURL }}`, considerar `{{ .TokenHash }}` ou código OTP pra fluxo in-app-browser) — **virou item em "Login & marca"** abaixo

## Sprint UX — auditoria de arquitetura da informação (set/2026) ✅ executada

Pesquisador gerou **`.devin/ux-checklist.md`** (64 checkpoints, 12 categorias — divulgação progressiva, Hick, carga cognitiva, Gestalt, hierarquia, affordance, pistas visuais, fricção, erros, mobile/touch, esforço, onboarding/empty states) e 8 fixers em paralelo aplicaram por tela. HIGHs resolvidos: **nudge do mentor apontava pro próprio WhatsApp** (gated por `!souMentor`); **detalhe-do-dia fora da viewport no mobile** (scrollIntoView ao selecionar por ponteiro — `e.detail` distingue toque de teclado, que mantém contexto); **ações enterradas em microcopy** ("Entrar na chamada"/"Material" promovidos a chips 44px, chamada vira lime na janela −15min/+2h; **múltiplos forms de registro inline** → `registro-inline.tsx`: 1 form aberto por vez, hash `#registrar-{id}` como fonte de verdade, deep-link e `RevelarApos` preservados).

Também entrou: stat-cards do dashboard viraram **filtros reais via URL** (`/?filtro=risco|atencao|pendentes`, `aria-current`, "Ver todas"); selects da NovaDupla ordenados por vagas/carga/disponibilidade (não alfabético); notas de efeito em Pausada/Encerrada/desativar/papel; `type="tel"` em todos os WhatsApp; toast de exclusão nomeia a entidade (`sucesso` prop no ConfirmDeleteButton, todos os callers); empty states com CTAs reais (dialogs embutidos); "em breve" vs "sem conteúdo" acionável em materiais + "Trocar arquivo" com restore em falha; RegistroForm em 3 `<details>` nomeados + `avaliacao` com validação inline `role="alert"`; `min` no datetime-local; segment control do login virou radios nativos + countdown de reenvio parseado do 429; skip-link, `aria-current`, live region enxuta na agenda, legenda dos dots perto do uso, `#encaminhamentos` âncora, skeleton com paridade de borda; copy bug: "Encerre a dupla antes de excluir" mentia vs guard do servidor.

**Registrado como débito consciente**: seleção do dia na agenda não persiste na URL (Suspense/SSR não-trivial); `chamadaAgora` é server-render (não vira lime sozinho com a aba aberta — revelação funcional segue no `RevelarApos`); assimetria coord-marca-`nao_aconteceu`-mas-não-registra mantida (decisão de modelo); "Registre aqui." ~20px da home = exceção inline WCAG documentada; `EditarRegistro` + form de criação podem coexistir (constraint cobre só criação); submit-sticky inviável (card `overflow-hidden` clipa).

## Sprint polish — identidade de papel + motion + declutter (set/2026) ✅ executada

Spec em **`.devin/polish-spec.md`** (128 linhas, produzida por idealizador; 4 implementadores paralelos + validador que corrigiu 4 pontos). Decisão central: **mentor = tinta do sistema** (lime colidiria com `--ok` e com a reserva pra ação), **mentorado = amarelo 48°** (`--role-mentorado` — o amarelo do ponto do logo, = `--chart-2`; violeta/esmeralda/âmbar-texto rejeitados em revisão). Regra final: **amarelo só como marcador** (dot `size-1.5` antes do nome, disco do avatar, label de parear) — nome de pessoa é sempre tinta do contexto, nunca cor de texto. `DuplaNomes` padroniza o lockup "X e Y" nos 5 lugares; `Avatar papel="mentorado"` tinge iniciais (mentorado não tem foto); dots de papel nos labels de parear.

**Motion** (lib `motion` 13.4 — `motion/react`): vocabulário em `src/components/motion.tsx` (`EASE`=`--ease-snappy`, `T.micro/enter/panel/pill` spring bounce:0, `fade`); `MotionConfig reducedMotion="user"` no root layout (guard CSS não cobre JS). Aplicado: pill `layoutId` no segment Link|Senha, crossfade form↔enviado + campo senha expandindo (`height:"auto"`), pills `nav-bottom`/`nav-side` deslizando entre rotas, crossfade do detalhe do dia na agenda, `RegistroInlinePanel` que cresce (autosave sobrevive: subtree fica montado até o fim do exit). CSS segue dono de hover/stagger/dialogs.

**Bugfixes do feedback**: banner ink do mentor-home não encostava no topo → `-mt-(--card-spacing)` cobre o `py` do Card + `pt-(--card-spacing)` devolve o respiro interno; avatar quebrava quando o `<img>` falhava antes da hidratação (onError nunca disparava) → `ref` callback checa `complete && naturalWidth===0` no mount.

**Anotações do mentor** (`0015` `encontro_notas` + `salvarNotaEncontro` + `nota-encontro.tsx`): plano de aula/lembretes por nº do encontro — chave `(dupla_id, numero)`, não FK de `encontros` (existe antes do agendar e segue o nº na remarcação). Autosave debounce 800ms + flush no blur, `<details>` nativo, preview da 1ª linha no summary. Na agenda: editor no bloco do encontro oficial (rotulado pelo mentorado se >1 dupla) + sob "Sua dupla" pra encontro remarcado fora do dia oficial. Na ficha: editor por `EncontroRow` (mentor ativa) / leitura pros demais com nota. Plano em `.devin/plan-agenda-notas.md`.

**Declutter**: zona de meta única em duplas-lista, "último lembrete" junto da ação (nudge→lembrete, termo em pt-BR), badge "pendências" consolidado, "sugerido" omitido em encontro realizado, supervisor→`text-xs`, card Mentorado ganhou o nome (estava ausente), overlines padronizadas. Validador corrigiu: foco no crossfade (ref callback no mount real — `mode="wait"` atrasa o alvo 150ms), "e" do lockup ilegível sobre ink (→`text-white/50`), h2 "Encontros" fora da gramática (→overline), `aria-hidden` em ícones. Débitos LOW: badge overflow residual em pessoas (4 badges/row possíveis), `transition-all` pré-existente em copiar-resumo, padding dentro do height-animado, deep-link `#registrar-*` anima no load, morph cosmético do pill ao remontar form, h1 do login `text-lg` (fora da escala — tela de marca).

## Sprint caça-redundância (set/2026) ✅ executada — agents com login real

3 auditores autenticados no dev server via cookie de sessão (`/tmp/realiza-dev-auth.sh` gera: login por senha de teste → cookie `sb-*-auth-token` base64) extraíram o texto renderizado e corrigiram. Destaques: **"sugerido {data}" ×16** → "datas sugeridas pelo guia" uma vez no rótulo da seção Encontros; **"Em dia/Em dia"** → `SemaforoBadge` suprime motivo idêntico ao rótulo; faixa "Esta semana" sem "2º encontro" duplicado e sem zeros forçados (plurais corrigidos); **palavra-tipo dos eventos da agenda** só renderiza quando o título não a carrega (`tipoDitoNoNome`); prefixo "Nº encontro ·" suprimido na linha do mês (fica em sr-only — o grupo já diz); fase do mês só aparece quando o mês inteiro é de uma fase; "Supervisor: {self}" suprimido na visão do supervisor; motivo=status deduplicado com o chip; badge "especialista" morto (o Select de papel já diz); "Sem dupla · N livres" → "Sem dupla · N"; "E-mail (login por link de acesso)" → "E-mail"; subtítulo de materiais trocou enumeração por função.

**Bug encontrado pela auditoria — Select.Value cru**: Base UI renderiza o `value` quando o Root não tem `items` — a página mostrava `mentor_especialista`/`coordenacao` crus e **UUIDs** nos selects de parear. Fix: `items={Record<valor,label>}` em todos os Selects (13 arquivos: agents nos deles, eu em editar-dupla/nova-dupla/agendar/registro-form/retroativo). Convenção nova: **todo `<Select>` leva `items`** — registrado na spec.

## Sprint perfis internos — "rede social" controlada (set/2026) ✅ implementada

**`/pessoas/[id]`** — página de perfil interna que resolve `profiles` OU `mentorados` pelo id (`getPessoaPerfil`): avatar grande (foto → Gravatar → iniciais), papel/status, chips de contato (wa.me + mailto), lista de duplas linkadas e **mural de notas**. Acesso: coord/supervisor abrem qualquer perfil; **mentor abre só o mentorado da própria dupla** — `pessoa_notas` RLS limita leitura/escrita ao vínculo (inclusive dupla encerrada) e `mentorados` RLS retorna null fora dele → 404 natural; perfil de staff pra mentor → `notFound()` explícito; o próprio perfil redireciona pra `/perfil`. Entradas: nomes viram links em `/pessoas` (com avatar 32px na row — foto ou iniciais) e no card Mentorado da ficha; `VoltarLink` volta no histórico quando a origem é interna (coord vem de /pessoas, mentor da dupla), senão cai no fallback por papel.

**`pessoa_notas`** (`0016` + **`0017` privada do autor**): mural por pessoa — `num_nonnulls(profile_id, mentorado_id)=1`, texto ≤10k, `created_by` FK. RLS: **select/delete só do próprio `created_by`** (caderneta privada — decisão do Thiago; a visão colaborativa de `0016` morreu); insert escopado (staff em qualquer mural, mentor só no do mentorado da própria dupla — a nota nasce visível só pra quem escreveu); sem update (imutáveis). `addPessoaNota`/`deletePessoaNota` devolvem `{error}` e o `.select("id")` pós-write detecta bloqueio silencioso de policy. Feed sem autor (toda nota visível é sua), mais recente primeiro; composer só pra quem pode anotar.

**Foto no cadastro** — `FotoField` (preview circular via object URL revogada, `accept` PNG/JPG/WebP, toast se >2MB) em NovaPessoa, NovoMentorado e nos dialogs de edição (PessoaActions/MentoradoActions, com a foto atual de preview). Upload **server-side dentro da action** (`subirFoto` em actions.ts): o FormData leva o File, o insert cria o id, a foto sobe pra `avatares/<id>/<uuid>.<ext>` e o path é persistido — falha de upload não derruba o cadastro, vira `aviso`→`toast.warning`. Na edição, foto nova remove a antiga do bucket. `mentorados.avatar_path` criado; policy `avatares_coord_write` deixa a coordenação escrever em qualquer pasta (a pasta-por-usuário de `0014` segue pro self-upload do /perfil). Avatar do mentorado no h1 da ficha agora usa a foto quando existe.

**Bug encontrado em teste**: `papelLabel` morava em `app-shell` ("use client") — importar função de módulo client em server component quebra o render (a página de staff dava 404). Movida pra `lib/ciclo.ts` junto dos outros maps de label; regra: **helper compartilhado nunca exporta de arquivo "use client"**.

## Sprint agenda zero-fricção + mural privado (set/2026) ✅ implementada

Planos em `.devin/plan-mural-perfil.md` + `.devin/plan-agenda-zero-friccao.md`. Gatilho: o erro "use 'Registrar encontro'" apontava pra um controle que não existia na agenda (só "Registrar passado" na ficha).

**Mural vira caderneta** — sem botão "Publicar": rascunho em `localStorage` (`mural-nota:{pessoaId}`, restaurado no lazy-init com `suppressHydrationWarning`), publica no blur/Enter/unmount (best-effort — se a aba fechar, o rascunho sobrevive), Shift+Enter quebra linha, Esc limpa. Falha mantém o rascunho; sucesso limpa campo+storage só se o texto ainda é o publicado (digitação durante o voo não se perde). Hint "Só você vê suas notas aqui". Refactor pós-lint: refs atualizados em effect (react-hooks/refs proíbe escrita no render).

**Avatar clicável** — um `<Link>` único englobando avatar+nome+meta nas listas (tabstop único) e os avatares sobrepostos do h1 da ficha viram links pros respectivos perfis.

**`alvoAgendamento(dupla, eventos)`** em `ciclo.ts` — derivação única de `proximoNumero`/`encontroAlvo`/`sugeridoProximo`/`faltantes`/`cicloCompleto` (era copiada em ficha, mentor-home e agenda; `EncontroFaltante` moveu do dialog pra cá).

**Dialog dual-mode** (`AgendarEncontroDialog`): encontro novo com data passada → `registrarEncontroRetroativo` + navega pro `#registrar-{id}` (mesma coreografia do retroativo: scrollTarget + `realiza:hash`); campos origem/link escondem no modo retroativo; submit vira "Registrar encontro"; `min` removido pra novo (fica só na remarcação); prop `trigger` injetável. Em remarcação o passado segue proibido — erro bifurcado no server aponta o controle certo por contexto ("ficha da dupla ou agenda do dia").

**Agenda com CTA contextual** (`AcaoDiaMentor`, só mentor com dupla ativa — coord/sup monitoram, não agendam): dia oficial futuro sem row → "Agendar"; oficial passado sem row → "Registrar" com nº+data pré-selecionados (`numeroInicial`/`quandoPadrao` novos no `RegistrarRetroativoDialog`); row agendada → "Remarcar"; dia qualquer → mesmo critério pro próximo pendente (passado oferece retroativo com o dia como "quando foi"; `proximoNumero` entra nas opções mesmo sem ser oficial vencido). Realizado sem registro não ganha CTA — a linha "Sua dupla" já linka `#registrar-`.

**`?dia=YYYY-MM-DD`** deep-link na agenda (mês+seleção iniciais; fora da janela do ciclo → fallback na heurística antiga). `revalidatePath("/agenda")` nas 5 actions de encontro (dots/status não ficam mais velhos).

**Pendente**: teste ao vivo como mentor (senha de teste do thixaraujo ≠ senha123) — fluxo de mentor verificado por leitura + coord confirmou ausência de CTAs.

## Sprint forms UX — auditoria → frentes → validação (set/2026) ✅ executada

Spec em **`.devin/formularios-ux.md`** (3 auditores: lado coord, lado respondente, consistência/slop; 3 implementadores em frentes disjuntas; validação visual desktop+mobile + react-doctor). Entregue:

- **Geração em massa**: dialog agrupa destinatários por papel (DPP/especialista/supervisor/mentorado — coord fora) com checkbox-mãe indeterminate, busca, "N de M selecionados", "já tem link" marcado; pós-gerar vira painel "links prontos" com copiar/WhatsApp por pessoa; genérico reutiliza o pendente (não duplica mais por clique); `gerarLinksFormulario` deduplica payload, checa erro nas leituras e devolve `links[]` emitidos
- **Ficha operacional**: faixa "N pendentes · respondidos · expirados" sob o header (warn nos pendentes), leitura das perguntas por padrão com editor atrás de `<details>`, `FormularioPreview` renderiza o `FormularioPublico` real (`preview` desliga o submit), excluir sai do header pra zona de perigo, lista mostra `pendentes` (links vivos não respondidos — o "quem falta?"), `reemitirLinkFormulario` rotaciona token de expirado com trava `.is("usado_em", null)` contra resposta concorrente
- **Público `/f/[token]`**: validação por campo (`noValidate` + mapa de erros, inline + `aria-describedby`/`aria-invalid` + scroll/focus no primeiro), barra de progresso sticky `role="progressbar"` + "N de M", perguntas numeradas, "(opcional)" no lugar de `*`, erro de rede separado de token inválido (card "Tentar de novo"), `mailto:` nos becos, `generateMetadata` com título real (preview do WhatsApp), linha de privacidade, `enterKeyHint`, segmentos com `has-checked:ring-2`
- **Dívida paga**: miolo extraído pra `src/components/forms/` (CopiarLink/urlPublica/ValidadeLinks/DestinoCheckRow/LinksProntos — as cópias nos dois dialogs já divergiam); `useOrigem` via `useSyncExternalStore` corrige `window.location.origin` no render que **quebrava a SSR da ficha** (latente — mesmo padrão segue em `assinaturas-pessoa.tsx:435`); Selects crus (`escala_1_5`/`0` visíveis) ganham `items`

**Fica de fora (próximas waves)**: rascunho localStorage do form público (privacidade — avaliar), tipo `secao`/`rotulo_min`/`ajuda` por campo (schema), filtros na lista, "expandir todas", forced-colors pass, autosave do builder, `assinaturas-pessoa` com o mesmo fix de SSR.

## Sprint forms UX v2 — paradigma Google Forms (set/2026) ✅ executada

Spec em **`.devin/formularios-ux-v2.md`** (3 críticos com skills: público respondendo / builder criando / coord lendo respostas — cada um contra o modelo mental do GForms; 4 implementadores em frentes disjuntas; validação: gates + react-doctor + screenshots desktop/mobile). Entregue:

- **Público**: card de título com faixa lime + **um card por pergunta** (a mudança estrutural central — antes era um card único), pill de progresso sticky standalone com safe-area, erro = card contornado em vermelho (tratamento único, sem layout shift), banner de validação limpa ao corrigir, selecionado com fill lime (não mais ring tímido), labels de pergunta 15–16px, escala sem âncoras "Muito ruim/bom" hardcoded, aria de grupo uma vez no fieldset, checkbox com card-clicável inteiro, sucesso com scroll determinístico, submit off na prévia
- **Builder**: anatomia GForms — enunciado + tipo na mesma linha, rodapé com duplicar (`novoId()` — respostas apontam pro id)/mover/excluir + Switch "Obrigatória" (`ui/switch.tsx` novo sobre `@base-ui/react/switch`), **opções como lista de linhas** (Enter cria próxima, X remove, cap 30 — mata a textarea "uma por linha"), mock inerte por tipo dentro do card, "+" entre cards foca o novo, validação client-side por card (espelho de `validaCampos`) com scroll+focus, erro de action via toast, `beforeunload` quando dirty, "Pré-visualizar" renderiza o draft real (não a versão salva — a armadilha morreu)
- **Coord**: pendente em form encerrado não oferece Copiar/WhatsApp (ação morta) + hint "reative pra voltar a coletar", meta da lista sem zeros + "última resposta em" + "nenhum link gerado ainda", âncoras `Perguntas · Links (N) · Respostas (N)` na ficha, faixa lidera "N de M responderam", links ordenam pendente→expirado→respondido, link genérico sem WhatsApp falso + hint "não identifica quem respondeu", chips "já respondeu"/"já tem link" no dialog, "Copiar todos" nos links prontos, `generateMetadata` com o título
- **Respostas**: resumo cobre **todos** os tipos — texto/data viram lista com autoria (a vista "por pergunta" do GForms dentro do resumo; Autoavaliação 5×texto_longo tinha ZERO resumo antes), checkbox agrega Sim/Não marcado, "N de M responderam" (opcional com 3/30 não lê mais como consenso), `{n} · {pct}%` nas barras, média por faixa (1,8/5 não pinta verde), accordions por `respondido_em` desc, respostas na ordem dos campos (órfãs por último), **`/api/export?tipo=respostas`** coord-only (o "Planilhas" do GForms — BOM/`;`/anti-formula, coluna por campo, órfãs preservadas no fim)

**Fica de fora (consciente)**: abas Perguntas|Respostas (gatilho: >15 respostas/form virar norma — âncoras cobrem hoje), grid na home (lista densa vence no volume), stepper "1 de N" (accordion + "expandir todas" melhor pra N≤30), `*` vermelho de obrigatório (convenção "(opcional)" + linha que a ensina), rascunho localStorage do builder (`beforeunload` cobre), `ajuda`/`rotulo_min`/`rotulo_max` por campo (schema), duplicar formulário, busca na lista (~12+ forms), drag Reorder no builder, fusão links+individuais numa lista única, rate limit próprio.

# Pendências

## Gestão/domínio — pequenos, alto retorno

- [x] ~~**Encaminhamento editável/apagável**~~ — menu ⋯ por item (Editar em dialog / Excluir com confirm). Só o mentor edita/apaga; coord mantém o toggle feito/pendente (correção operacional, não reescrita do acordo).
- [x] ~~**"Meu perfil"**~~ — `/perfil` com foto (upload → Gravatar do e-mail → iniciais), nome/WhatsApp self-edit e troca de senha. `0014`: `profiles.avatar_path` + bucket público `avatares` (pasta `<profile_id>/`). Avatar aparece no shell (sidebar/topbar) e no header da dupla. ✅ sprint perfis: avatar nas rows de /pessoas, `mentorados.avatar_path` + foto opcional no cadastro/edição.
- [x] ~~**`duplas.ciclo` com default fixo**~~ — seletor nos dois dialogs (`cicloVigente`/`ciclosOpcoes` em ciclo.ts, default = vigente).
- [x] ~~**Desativar mentor com dupla ativa**~~ — o confirm nomeia o impacto ("tem N dupla(s) ativa(s) — vão ficar sem mentor") com label "Desativar" no botão.
- [x] **"Sem papel" em pessoa com dupla**: dupla continua listando ela como mentor — aviso. (Mitigado: `setPessoaRole` trava papel de quem tem dupla ativa/pausada; resta o caso do papel já removido antes do guard.) — **feito**: o embed do mentor na `DUPLA_SELECT` passou a trazer `profile_papeis` e a ficha da dupla mostra um pill de aviso pra staff quando falta o papel esperado da trilha ("ajuste em Pessoas" pra coordenação, "avise a coordenação" pro auxiliar).
- [x] **Statuses mortos**: `remarcado`/`cancelado`/`atrasado` — implementar ou remover do enum. `duracao_min` ✅ persistido (whitelist no `salvarRegistro` + prefill na edição). — **verificado, nada morto**: `remarcado` é legado lido em rows antigas (remarcação grava `agendado` + `encontro_remarcacoes` — tirar do enum quebraria histórico), `cancelado` é transição reservada pelo guard 0043 tratada nos leitores da agenda, `atrasado` nem é do enum de encontro — é `EncaminhamentoStatus` derivado (pendente + prazo < hoje).
- [x] ~~**`materiais.ordem`**~~ — persistida no `editarMaterial` (edição de metadados implementada no MaterialActions).
- [x] ~~**Ordenação case-insensitive**~~ — `localeCompare pt-BR` em pessoas e nos selects de parear.
- [x] ~~**Trigger no banco**~~ — `0043`: `encontros_status_guard` barra saída de `realizado` (TOCTOU fechado).
- [x] ~~**Supervisor em `/duplas`**~~ — usa `getMinhasDuplas()` (RLS no banco, não filtro JS).
- [~] **`queries.ts`**: `as unknown as Dupla[]` → `supabase gen types`. `src/lib/database.types.ts` gerado do remoto (2256 linhas, schema vivo); adoção gradual nos casts — os tipos locais são hand-narrowed com embeds.
- [x] ~~**Kit UI residual**~~ — verificado nov/2026: `material-actions.tsx` tem 2 consumidores reais (`MaterialActions` na biblioteca + `MaterialMenu` no /jovem/materiais) — o inline descaracterizaria. Nada a fazer.
- [x] ~~**`sonner` `richColors`**~~ — verificado: `sonner.tsx` já mapeia `--success/--error/--warning` pros tokens `--ok`/`--warn`/`--danger`. Nada a fazer.
- [x] ~~**`importar-csv-dialog`**~~ — input reseta (`value=""`), leitura `arrayBuffer()` com fallback UTF-8→Win-1252 + catch pt-BR.
- [x] ~~**`NovaDuplaDialog`/`EditarDuplaDialog`**~~ — skeleton no 1º load, erro honesto com retry, refetch falho → toast sem bloquear.
- [x] ~~**Padronizar import de `cn`**~~ — feito nov/2026 (`e05118b5`): 24 arquivos que importavam do pacote `cn` direto passaram pro alias `@/lib/utils` (re-export da mesma função).
- [x] ~~**Pessoas com só dupla encerrada**~~ — `temQualquerDupla` desabilita o excluir com nota explicativa; "Sem dupla ativa" com menção ao histórico.
- [ ] **wa.me diretos na página da dupla** ("Falar com mentorado", "Enviar combinados") não passam por `/api/nudge` → não logam em `interacoes`. Decidir se contato do mentor entra no log (hoje só nudges de coord/supervisor via NudgeButton).
- [x] ~~**`me()` em actions.ts**~~ — 58 call sites com early-return "Sessão expirada" (auditoria completa).
- [ ] **Refactor de complexidade** (react-doctor): `duplas/[id]/page.tsx` e `registro-form.tsx` estão grandes — candidatos a split quando a próxima feature tocar neles.
- [x] ~~**Anexos**: teste E2E~~ — RLS provado contra o remoto; **e** `deleteDupla` remove os objetos do bucket antes da row (sem órfãos em `registro-anexos`).
- [x] ~~**Import do form semanal — normalização fraca + modal apertado**~~ (**REALIZA-164**, merge `0951485` / PR #82): match por score de certeza weakest-link + contexto (auto ≥90 com os dois lados ≥80 e sem ambiguidade; provável sugere, manual nunca pré-seleciona), evidências legíveis por linha, trilhas dedicadas pra placeholder e par-sem-dupla, modal `sm:max-w-6xl` agrupado por ação, dedup `(dupla,nº)` no executar e no CLI. Benchmark no CSV real: 38 auto / 4 provável / 1 manual.

## Decisões de produto — maiores

- [x] ~~**Avaliação por terceiros**~~ (**REALIZA-165**, merge `f9e6df5` / PR #83, `0103` em prod): instrumento do guia DPP semana 1→2 — o jovem indica até 9 pessoas (cap 3 por vínculo), cada uma responde 2 perguntas por link público `/t/[token]` sem login; mentor lê identificado e publica síntese anônima que o jovem lê na home. Tabelas dedicadas (fora da forms engine: respondente externo, 9 links por dupla), token self-minted, reemissão reutiliza pendente/roda expirado, respondido nunca se apaga, notificação `terceiro_respondeu`. E2E cobre o caminho inteiro.
- [x] ~~**Trilha especialista — restos**~~ — `0037`: encerramento antecipado, prazo de 3 meses (chip urgente/vencido) e devolutiva notificando o mentor DPP.
- [x] ~~Materiais de verdade~~ — `0010`: `materiais.path` + bucket privado `materiais` (policies de storage espelham a audiência — coord lê tudo, trilha só a própria, supervisor só "todos"); upload no `NovoMaterialDialog` (toggle arquivo/link, 20MB, PDF/imagem) e "Anexar arquivo" no `MaterialActions`; `/api/material/[id]` → signed URL 300s; card de encontro na página da dupla abre o arquivo.
- [x] ~~**Avaliação geral final do especialista**~~ (guia-esp §13) — `0104`: form oficial `sistema='avaliacao_especialista'` (trilha + programa/coordenação), emitido **dentro** da RPC `encerrar_trilha_especialista` com dedup por (form, dest, dupla) + notificação `avaliacao_pendente` → `/f/<token>` logado. Bypass fechado em review: `Editar dupla` não oferece "encerrada/concluída" pra trilha esp e `updateDupla` recusa server-side (sem o rito não há link/motivo/devolutiva); `avaliacao_esp_da_dupla` (definer) devolve token só pro especialista e estado pra coord — CTA/status no `TrilhaFechamento`; emissão manual bloqueada (picker + action). Validador REST 20/20.
- [ ] **PDM nativo na plataforma** — **decisão fechada (REALIZA-181)**: o PDM deixa de ser só `duplas.pdm_url` (link Drive) e vira modelo de dados próprio — `pdm_metas` (meta SMART: descrição, área da vida, indicador de sucesso, prazo, status) + `pdm_submetas` com progresso. Co-edição mentor+mentorado, coord lê, superfícies na ficha da dupla / portal do jovem / resumo de jornada. `pdm_url` fica como legado opcional.
- [x] ~~**Roteiros semanais 5–10**~~ — os cartões-roteiro dos encontros 1–10 estão em prod como `materiais` (`tipo=conteudo`, `audiencia=dpp`, `encontro_num` 1–10, bloco contíguo de `ordem` 3–12, grupo "Encontro N", acervo progressivo). 7–10 subiram em out/2026. **11–16 seguem sem fonte**: não existem PDFs além da semana 10 — subir conforme a equipe produzir (mesmo padrão).
- [ ] **Termos da equipe executiva** (coordenação/supervisores): todo mundo que entra na plataforma deveria assinar, mas hoje só mentores (`termo-voluntario`) e mentorados (`termo-mentorando`/`autorizacao-responsavel`) têm documento. Quando o jurídico definir o modelo da equipe, vira mais um slug em `documento_templates` + renderer em `src/lib/documentos/` — a infra de assinatura/evidência/link já é genérica.
- [ ] **LGPD — dados livres no matching e na IA (decisão do DPO, auditoria nov/2026)**. Três frentes:
  - O doc de matching do mentorado inclui motivação, objetivos, escolaridade, ONG de origem, interesses e até 5 campos livres do `form_bruto`, de menores inclusive. Ele vai ao provedor de temas (`IA_API_BASE`) e à OpenAI (embeddings) em `src/lib/ia/matching.ts` e `scripts/vetorizar-pessoas.mjs`, sem base legal registrada para a transferência internacional. O comentário de `src/lib/ia/embed.ts` ("só a pergunta") não vale para o matching. Caminho sugerido: tirar o `form_bruto` e os campos sem finalidade declarada do doc.
  - A `0158` tirou a triagem: demanda e motivo escritos pelo jovem vão direto ao mural de todo `mentor_especialista` ativo.
  - `ia_confirmacoes` (`0163`) guarda os args completos (mensagem de até 4000 chars) e só é limpa pelo próprio dono na próxima prévia. Um usuário inativo retém esses dados para sempre. Falta um job de limpeza global.
- [ ] **Contra-assinatura do presidente**: subir o PNG em qualquer ficha → seção Assinaturas → engrenagem (ou `documentos/sistema/contra-assinatura.png` no storage). Os PDFs do termo já saem assinados pelo instituto quando a imagem existe.
- [ ] **"Aconteceu como planejado?" × avaliação do encontro** (R19 do recon da REALIZA-508): a pergunta do registro mede aderência ao plano, mas grava no `registros.avaliacao` de 4 pontos ("Não" → `baixa`) que alimenta trajetória e semáforo como QUALIDADE. Um encontro fora do planejado pode ter sido ótimo — são duas leituras que hoje dividem um enum só. Espera decisão de produto (pergunta muda, ou o mapeamento deixa de conflar); até lá pergunta e mapeamento ficam como estão.

## REALIZA-238 — auditoria dos guias vs catálogo (out/2026)

> Relatório completo: `docs/planos/feedback-leo-2026-10/auditoria-238.md` (22 itens, tabela de decisão + lacunas + ambiguidades). Resumo: **14 manter, 6 ajustar, 1 criar, 1 escalar**. O catálogo cobre a espinha da metodologia; o que falta é conteúdo de apoio.

- [ ] **Materiais das ferramentas de condução** (M1–M4) — Perguntas Eficazes (existe só no `seed.sql`, não em prod), Feedback Construtivo, Escuta Ativa/CNV/quebra-gelo/check-in, Modelo SMART. Hoje o cronograma cita as cinco como "instrumento" e nenhuma tem material. Ou viram material, ou saem da coluna `instrumentos` e passam a competência.
- [ ] **Templates sem arquivo** (M7) — seis linhas de `materiais` com `path`/`url` nulos (Mensagem de preparação, Mensagem às pessoas indicadas, Consolidação da avaliação por terceiros, PDM, Mensagem de encaminhamento, Checklist de competências). Renderizam "em breve". A "Autoavaliação do mentor" saiu do catálogo em out/2026.
- [ ] **Consolidação da avaliação por terceiros** (M6) — o template PDF 56 não existe como instrumento; a coordenação lê contato por contato na ficha.
- [ ] **`formularios` — checagens de revisão das metas** (F2) — o template oficial fecha com três perguntas de auto-revisão ("ajudam a chegar onde quero / são importantes / consigo explicar"); o form `metas` só tem prioridade implícita em `meta_1`.
- [ ] **`formularios` — submetas por nível com IS e prazo** (F3) — o form `pdm` guarda um `texto_longo` por meta; o `pdm_itens` nativo já suporta árvore (`parent_id`) + indicador, mas nada o alimenta além de uma linha de texto.
- [ ] **`formularios` — meta SMART por área da Roda** (F4) — `pdm_itens.area_vida` existe e nunca é populado.
- [ ] **`intake_mentorado` — formação acadêmica** (F7) — o guia (PDF 31) cita "formação acadêmica ou curso atual" como dado do matching; o form da 0129 não pergunta. `mentorados.escolaridade` é select de 6 opções (não texto livre) — a decisão é qual dos dois o intake captura. (Disponibilidade do jovem **é** coletada no onboarding — `profiles.disponibilidade`, jsonb por dia — e o matching **já cruza** as duas no `AfinidadePar` (alerta "Sem sobreposição de dia e período"); o problema é que o jovem só preenche o onboarding **depois** da dupla ser formada, então o aviso não dispara do lado dele. Ver REALIZA-278.)
- [x] ~~**Janela da Roda inicial** (S1)~~ — aceito: a Roda da Vida vai na "Mensagem de preparação do mentorado" (enc. 1), que é o canal pré-encontro; a estação do enc. 1 espelha isso.
- [x] ~~**Especialista não registra meta no PDM** (S2)~~ — **decisão out/2026: não abre.** O especialista registra na trilha (`registros`/`devolutiva_pdm`) e o mentor DPP transporta para o PDM; `pdm_pode_editar` segue recusando `trilha='especialista'`.
- [ ] **Títulos 3 a 7 do cronograma divergem do guia** (S6) — paráfrases ("Declaração de Visão e metas SMART" no lugar de "Metas e checagem SMART"), e o mentor lê os dois lado a lado. Depende do Leo.
- [x] ~~**Dataset demo com 12 materiais**~~ (E6) — stale: o catálogo demo tem ~29 itens (2 guias + 16 roteiros + templates e links), acima dos 25 de prod. Coberto.
- [x] ~~**Duas linhas com `ordem = 17` em produção**~~ (E7) — biblioteca reordenada 1 a 25 sem empate em out/2026.
- [x] ~~**Anamnese Social e Autoavaliação do mentor**~~ — decidido em out/2026: a anamnese é **processo externo** (o intake é o único canal; a referência mora no campo de notas do mentorado) e a autoavaliação **saiu de vez** (0128+0132 + material apagado de prod, seed e demo).
- [x] ~~**PDM do especialista e divergência "PDM fora da plataforma"**~~ (E1/S2) — feito nov/2026 (`8faaa231`+`4a90e3bc`): o tour do mentor ganhou o item "PDM do mentorado: metas e plano vivem na plataforma" com print real da aba Instrumentos (PDM aberto com metas/indicadores/submetas).

## Intake e documentos (out/2026)

- [x] ~~**Currículos dos mentorados como link do Drive**~~ — os 33 mentorados agora têm `curriculo_url` preenchido com o link do form de matching (ficha em `/pessoas/[id]`, confidencial coord/auxiliar). Nada foi re-uploadado: o arquivo continua no Drive e a ficha oferece o link. Os 17 currículos que já estavam no bucket privado `documentos` (import de 24/set) seguem lá como arquivo morto opcional — remover só com pedido explícito.
- [x] ~~**Anexos do intake**~~ — os 178 arquivos dos três forms (matching mentores/mentorados + cadastro BP) já estão importados desde 24/set: 45 pessoas, 138 arquivos → 115 rows em `documentos_pessoa` (RG/CNH, comprovante de residência, comprovante bancário, CPF e currículo dos mentores e da equipe) + 23 avatares. `scripts/importar-intake.ts` é idempotente e roda de novo sem duplicar.

## Anti-regressão — pendências do nível 2 (nov/2026)

Feito em 18/nov/2026 (nível 1 — branch `docs/regression-proof`): constitution em `.specify/memory/`, AGENTS novo, specs + fluxo SDD, job `repo-guard` no CI, 5 specs de contrato (allowlist pública do proxy, matcher, integridade das migrations, jobs/cron, gates de deploy) e docs corrigidos (README, architecture, ci-e2e).

- [ ] **Fronteiras de código**: dependency-cruiser com regras de fronteira (demo/ não importa módulo server; regra de escrita só em `escritas.ts`), knip para código morto e type-coverage com piso — definir pisos antes de virar gate.
- [ ] **Lacunas de teste** do `docs/regression-map.md`: PII do `/resumo` (`resumo-acesso.ts`), paridade TS×SQL de vocabulários (`AcaoProduto`, `AUDIENCIAS`), `refazer` (`0209`), auth do `/api/mcp`, handoff em SQL (`0181`/`0175`/`0050`), trigger de encerramento e `rematch_dupla`.
- [ ] **e2e vermelho latente no `staging`** (descoberto pelo PR #179, o primeiro PR desde #146 — o `e2e-app` só dispara em PR, e os pushes diretos de 16–17/11 passaram sem rodar): `demo/avaliacao-360.spec.ts:75`, `demo/instrumentos.spec.ts:74` e `:128` (elemento não encontrado — a rodada UI/UX + audit de 17/11 mudou a marcação) e `app/pdm.spec.ts:665` (Metas → árvore do PDM; pode ser drift ou regressão real do `0209`). É a "rodada-2 do audit" que faltava + prova de por que push direto em `staging` não pode ser o fluxo.
- [ ] **Proteção de branch**: ligar required checks (`gates`, `repo-guard`, `schema-contract`, `e2e-app / e2e`) em `main` e `staging` com `enforce_admins:false` — comando pronto em `docs/convencoes/ci-e2e.md`.
- [ ] **Decisões que travam teste**: documento revogado (0206 vs emissão manual), dupla tardia sem grace period, especialista em "Aguardando par" (com o Leo).

## Produção

- [x] ~~Sender provisório `contato@thisux.tech`~~ — **feito 15/10**: consolidado na conta Resend do Léo ("tudo numa conta só"), `realiza.vc` verificado lá. Senders finais: `noreply@realiza.vc` (transacional, `EMAIL_FROM` em `.env.local` + Vercel prod/preview, key `realiza-transacional`) e `auth@realiza.vc` (SMTP do magic link no Supabase Auth, key `realiza-auth`). Atendimento humano/reply segue em `mentoria@realiza.vc` (caixa real no Google). Domínios `realiza.vc` e `mentoria.realiza.vc` removidos da conta thicosta (nunca enviaram).
- [x] ~~Remover login por senha~~ — virou feature: primeiro acesso via magic link cai em `/auth/definir-senha` (flag `user_metadata.senha_em`), depois a pessoa entra por senha **ou** link. Resta só garantir que contas de teste não fiquem com senha fraca compartilhada (`senha123`).
- [x] ~~Signup aberto → convite/allowlist~~ — `0045`: trigger em `auth.users` exige e-mail pré-cadastrado em `profiles` (signup público E `admin.createUser` — dentro do GoTrue são indistinguíveis; SQL direto/migrações bypassam). **Coordenação precisa pré-cadastrar antes de convidar** — magic link de e-mail novo falha com mensagem pt-BR.
- [x] ~~Deploy Vercel~~ — `https://realizavc.vercel.app` no ar (projeto `thisux1s-projects/realiza.vc`, repo `thisux1/realiza.vc` conectado — push na main já dispara redeploy). Envs de prod: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (todas Config/exposed). Dashboard Supabase: ~~Site URL `https://realizavc.vercel.app` + Redirect URLs `/**`~~ — feito. Resta o SMTP da tarefa acima.
- [x] ~~E-mail pra coordenação quando `precisa_apoio = true`~~ — feito nov/2026 (`0204` + salvarRegistro): o trigger do 0084 abre o chamado dentro da transação, então a action nova (`chamado_do_registro`, definer) devolve id/numero/destinatários pra `enviaEmailChamadoDepois` mandar o `emailChamadoUrgencia` (coord + supervisor da dupla — mesma régua do `abrir_chamado`).
- [x] ~~Observabilidade (Sentry)~~ — org `realizavc`/`realizamentoria-nextjs`: erros + tracing (10% prod), tunnel `/monitoring`, PII off + scrub de bearer tokens (path + query + fragment), sem Replay. Falta: `SENTRY_AUTH_TOKEN` na Vercel prod+preview (source maps).
- [x] ~~Export CSV de pessoas/mentorados~~ — `/api/export?tipo=pessoas` coord-only, agora com bloco sensível (nascimento/gênero/pref/motivação) via views `*_pessoal`.
- [x] ~~`middleware`→`proxy`~~ — feito (build reconhece `ƒ Proxy`).

## Qualidade

- [x] ~~Vitest~~ — `vitest@5.0.0`, `pnpm test`: **136 testes** cobrindo `saudadeDaDupla`, agendamento, jornada, formatação, `parseCsv`/`normWhatsapp`/`mapRole`, encerramento, forms schema, documentos. `vitest.config.mts` com `TZ=America/Sao_Paulo` fixo. Bônus: `erroAmigavel` desduplicado (6 cópias → `utils.ts`) e `emailValido` agora aceita domínio multi-label (`@empresa.com.br`).

## Notificações in-app + avisos (feito)

Migrations `0018` + `0019` aplicadas via Management API (o `db push` diverge do
histórico remoto: 17 versões timestamped aplicadas pelo MCP não existem como
arquivos locais — reconciliar algum dia com `db pull` ou repair). Auditoria em
4 frentes + correções: href não aceita mais `//externo`, insert por não-coord
restrito ao fluxo de pedido de apoio, UPDATE só mexe em `lida_em`, delete pra
coord, audiência `equipe` (coord+supervisores), `'todos'` não vaza pra anon.
Coord bloqueada nas actions de agenda/registro/nota — a regra "a dupla agenda"
vale no contrato, não só na UI. Smoke test E2E das policies passou no remoto.

Pendente só de UX real: primeira publicação de aviso pela coord no app e olhar
o painel do sino no browser (abrir, marcar lida, mobile).

## Sprint leitura de registros + evidência do mentor (set/2026)

**Evidência é escrita do mentor** — `0020`: `registro_anexos` INSERT e storage
INSERT ficaram mentor-only (coord perdeu o "Anexar evidência" que aparecia na
ficha); coord mantém SELECT (acompanha) e DELETE (moderação). UI dividida:
`podeAnexar` (mentor) vs `podeRemover` (mentor+coord) no `AnexosRegistro`.
Foco com contraste real: `--ring` era o lime 53% (~1.9:1 no branco) → 38% (~4:1).

**`/registros`** (coord + supervisor, nav "Registros") — resposta a "uma página
pra ver tudo que os mentores responderam no form": cards agrupados por nº de
encontro (desc), chips de triagem clicáveis (apoio em aberto / avaliação baixa /
dificuldade — contagens globais do papel), filtros server-side por searchParams
(encontro, avaliação, dificuldade+`com`, dupla, busca em tema/reflexões/obs),
`<details>` com o `RegistroView` completo + `ResolverApoioButton` inline,
stretched-link pra `duplas/[id]#registrar-{encontro}`, paginação acumulativa
`?pagina=` (100/página, grupos nunca quebram). RLS faz o escopo — supervisor
vê só as suas. Entrada contextual: "Ver registros →" na faixa "Esta semana"
do dashboard (já filtrada no encontro corrente).

**"Detalhes do encontro" na agenda** — pra coord/sup a linha da dupla no
detalhe do dia virou botão que abre modal (`EncontroDetalheDialog`): status,
meta (agendado/realizado/remarcação), sugestão do guia, plano do mentor
(read-only), `RegistroView` completo, combinados gerados por aquele registro,
anexos lazy-fetch (`registro_anexos` via RLS de select), `ResolverApoioButton`
pra coord, "Abrir na ficha" no rodapé. `RegistroView` extraído da ficha —
display do registro vive num componente só.

**Dupla especialista bloqueada** — `createDupla`/`updateDupla` rejeitavam
`mentor_especialista` e os selects de mentor marcavam "trilha especialista (em
breve)": criar produzia calendário/semáforo errados silenciosos (trilha de 5
encontros não modelada). `setPessoaRole` também trava: trocar papel de quem
tem dupla ativa/pausada deixava escrita indevida via `mentor_id` nas policies.
*(Superado — a trilha foi modelada na `0027`+ e o bloqueio caiu: `createDupla`
deriva `trilha` do papel do mentor. O que resta está na seção Pendências.)*

**Auditoria pós-diff — abertos (decisão):**
- Policies `*_mentor_write` de `encontros`/`registros`/`encaminhamentos`/
  `encontro_notas` seguem `for all` + coord — "largas pra correções", mas a
  0020 endureceu anexos na RLS: postura inconsistente. Apertar exige trigger
  por coluna (coord escreve `precisa_apoio`, status de encontro, toggle de
  combinado — write parcial legítimo).
- Objetos órfãos no bucket `registro-anexos`: cascade de `deleteDupla` apaga
  rows, não os arquivos — e a storage-delete exige a row existir, então o
  objeto vira indeletável por policy. Cleanup via trigger ou no deleteDupla.

**Pós-review UX (`7aaad1b` corrigiu os médios) — baixos deferidos:**
- Bottom nav mobile com 6 tabs pra coord ("Registros" ~60px em 360px) —
  conferir visualmente em device real; se apertar, agrupar em "Mais".
- `EncontroDetalheDialog` quase vazio pra encontro sem reg/nota/evento/link
  (badge + link só) — estado legítimo; se incomodar, listar "o que falta".
- `STATUS_LABEL` duplicado (dialog vs `STATUS_ENCONTRO_LABEL` da agenda) —
  unificar na próxima vez que tocar ali.
- Teste real em device: iOS/Safari + VoiceOver (sino, wizard modal, `<details>`
  dos registros) — tudo conferido por leitura, não por uso.

**Auditoria de segurança (set/2026) — 0023/0024/0025/0026 aplicadas; deferido:**
- ~~`profiles_select` "autenticado lê tudo"~~ — **resolvido na `0026`**:
  grant de coluna (`id, user_id, nome, role, ativo, avatar_path, created_at`)
  + view `profiles_contato` (definer) escopada por papel — coord vê tudo com
  `documento_path`, supervisor vê os mentores das duplas ativas/pausadas que
  supervisiona, qualquer um vê a própria linha. `documento_path` sai null via
  CASE pra não-coord. Policies `documentos_storage_*` recriadas lendo a view
  (subconsultavam a coluna revogada). Queries mergeam contato por id via
  `getContatos()`/`comContato()` em `queries.ts`; testado com JWT real —
  `select=email` em `profiles` dá 403 pra mentor e coord (grant é por DB role,
  a view é o caminho).
- Policies `for all` remanescentes (fora anexos, já endurecidos): os triggers
  de autoria da 0023 cobrem a parte de autoria; o restante (colunas de status)
  exige trigger por coluna ou RPCs dedicadas.

## Sprint UI — padronização de telas + skeletons + transições (out/2026)

Pedido do Thiago: as telas funcionam mas não têm cara de produto único —
anatomia diverge entre superfícies, loaders faltam em rotas novas, e trocar
de tela é seco. Rodar como sprint com recon de inventário primeiro.

- [ ] **Padronização de telas** — recon inventaria anatomia por rota
  (header/padrão de título, espaçamento, composição de cards, empty states,
  hierarquia de ações) e propõe os padrões-canônicos antes de tocar código;
  `/jovem` × staff têm shells diferentes mas as mesmas moléculas devem valer.
- [ ] **Skeleton loaders nativos — fechar as rotas sem `loading.tsx`**:
  hoje 25 rotas cobertas espelhando layout; faltam `/jovem/especialistas`
  (a página nova do WP6!), `/chamados`, `/assinar/[token]`, `/avaliar/[token]`,
  `/privacidade`. Manter a regra do sprint anterior: skeleton espelha a
  anatomia real, nunca spinner genérico; um boundary por navegação.
- [ ] **Animações de alternância de tela** — transição sutil entre rotas
  (fade/slide curto, respeitando `prefers-reduced-motion`). **Atenção:** este
  Next tem breaking changes — ver `node_modules/next/dist/docs/` antes
  (ViewTransition/componente nativo vs. CSS puro); definir escopo
  (rota inteira vs. só o conteúdo) e onde aplicar (shell app + jovem).
- [ ] **Gates:** demo e2e existente segue verde (skeletons não devem vazar
  pro DOM estável), + spec visual simples de transição se o mecanismo
  escolhido for verificável.

## Tema & navegação — pendências (out/2026)

Pedido do Thiago (perdido numa sessão anterior, resgatado em 24/out):

- [ ] **Dark mode toggleável** — hoje `.dark` não existe (removido na
  sprint polish). Voltar como tema opcional com toggle persistido;
  tokens semânticos já cobrem a base (`--background`, `--card`, semáforo),
  mas a auditoria de contraste por superfície precisa acontecer antes —
  sem `dark:` hardcoded por componente, decidir o mecanismo (classe no
  `html` + tokens, sem lib nova).
- [ ] **Redesign da navegação** — a nav atual (sidebar desktop + bottom
  bar mobile) não escala bem com as seções novas; prioridade é a
  **navegação da coordenação** (superfícies operacionais cresceram:
  chamados, turmas, relatórios, formulários). Recon de IA primeiro —
  agrupamento por tarefa, não por entidade.

## Login & marca — pendências (out/2026)

- [ ] **"Esqueci minha senha / e-mail" na tela de login** — recuperação
  visível: senha esquecida → link de acesso resolve (entra e redefine em
  `/perfil`) ou `resetPasswordForEmail` se fizer sentido; e-mail esquecido
  → caminho pra falar com a coordenação (conta é pré-cadastrada, a plataforma
  não "descobre" qual e-mail a pessoa usou).
- [ ] **Refazer o template do e-mail OTP/magic link** — hoje é o default
  do Supabase; identidade própria (logo, pt-BR, aviso "abra no mesmo
  navegador", instrução do fluxo em 2 abas). Absorve o "Manual restante"
  da sprint caça-gaps: `{{ .ConfirmationURL }}` prende ao navegador que
  pediu (PKCE) — avaliar `{{ .TokenHash }}`/código OTP pra in-app-browser.
  Editado no dashboard Supabase Auth, não em código.
- [ ] **Mudar o favicon** — trocar o atual pela marca (alinhar com a
  família icon/apple-icon/maskable que o PWA já tem).
- [x] **Centralizar o logo na tela de login** — lockup de marca
  centralizado; revisar junto o débito já documentado do h1 `text-lg`
  fora da escala (tela de marca é exceção aceita, mas o alinhamento não).

## Rebranding & ajustes de UX (out/2026)

- [ ] **Rebranding da marca** — hoje o app se chama "realiza.vc" em todo
  lugar (e-mails transacionais, magic link, assunto de notificações,
  título da aba, favicon). Tornar explícito que é a plataforma de
  mentoria: "Realiza.vc — Plataforma de Mentoria" (ou similar) na copy
  de e-mails, notificações e superfícies de marca. Manter "realiza.vc"
  como domínio mas reforçar a identidade de mentoria.
- [ ] **Mentores especialistas fora de "aguardando par"** — o status
  "aguardando par" é do fluxo DPP (mentor-mentorado). Mentores
  especialistas não fazem parte desse fluxo e não devem aparecer em
  "aguardando par". Filtrar por trilha/papel nas queries e na UI.
  — **recon (nov/2026)**: a fila é `turma_inscricoes.status='aguardando'`
  (coord-gerenciada, CHECK só permite `mentor`/`mentorado` — não há trilha
  na inscrição). Um especialista inscrito como `mentor` vira "Aguardando
  par" nos dois consumidores (`pessoas-status.ts` e a linha "Sem dupla" do
  relatório). Caminhos possíveis: (a) enum `papel_esperado` ganha
  `mentor_especialista` → inscrição vira "disponível pra pedidos" sem fila
  DPP; (b) UI suprime o papel quando a pessoa só tem `mentor_especialista`
  em `profile_papeis`. Decide com Leo: a fila de especialista sequer
  existe como conceito operacional? (eles pegam pedidos no mural, não
  aguardam par).
- [ ] **Filtros da aba Pessoas reorganizados** — os pills de filtro devem
  ficar abaixo, logo antes da lista de pessoas. Transformar "aguardando
  par" em um dropdown e movê-lo para cima dos filtros/pesquisa. — **recon
  (nov/2026)**: o controle hoje é a seção/pill derivado de
  `papeisNaTurma`/`rankNaTurma` em `pessoas-status.ts` +
  `pessoas-listas.tsx`; o reshape depende do desfecho do item anterior
  (se "aguardando" mudar de semântica, o dropdown muda junto — fazer os
  dois juntos).
- [ ] **Card de disponibilidade (FR-014)** — recorte do REALIZA-459 que
  ficou fora da fatia por decisão do orquestrador: a UI pra dupla declarar
  os horários possíveis (o planner de "ficar em dia" já lê ritmo/janela;
  falta a superfície que alimenta a disponibilidade semanal). Quando
  entrar, o `plano_propor` passa a sugerir datas dentro dos slots
  declarados em vez de só evitar colisão. Registrar junto: a policy de
  `encontro_guia_ajustes` pro jovem também ficou fora da fatia — liberar
  depois é migration nova de policy, não mudança de código.

## Rodada UI/UX — 23/nov/2026

Pipeline em andamento (feedback → recon → spec → issues → implementação → review → aprovação manual):

- [ ] **REALIZA-511** — Instrumentos, modais e Roda da Vida. Spec `specs/010-instrumentos-visual/`.
- [ ] **REALIZA-512** — PDM cascateado e seletor de mentorado. Spec `specs/011-pdm-cascata/`.
- [ ] **REALIZA-515** — Conquistas, nova rodada e preview de especialista. Spec `specs/012-conquistas-especialista/`.
- [ ] **REALIZA-513** — “Ficar em dia” até o encerramento (1 encontro/dia). Spec `specs/013-ficar-em-dia/`.
- [ ] **REALIZA-514** — Evals das novas tools da Liza. Spec `specs/014-liza-evals/`.
- [ ] **REALIZA-510** — Revisão e2e UI/UX das trilhas de especialista. Spec `specs/015-e2e-especialista-uiux/`.
- [ ] **REALIZA-516** — Badges isométricas e níveis de jornada. Spec `specs/016-badges/`.

Recon consolidado: `docs/planos/issues/_recon/rodada-2026-11-23.md`.

## Rodada plano "ficar em dia" 2.0 — 23/nov/2026

Pipeline em andamento (recon + specs + opinião entregues; implementação aguarda aprovação):

- [ ] **REALIZA-518** — Autonomia do plano: ritmo em pills, disponibilidade cruzada, recesso antes de simular, 4 papéis propondo, um aceite basta. Spec `specs/017-plano-autonomia/`.
- [ ] **REALIZA-519** — Fusão de encontros no plano e registro combinado sem cópia (cobertura nativa + avaliação única). Spec `specs/018-fusao-registro/`.
- [ ] **REALIZA-520** — Card "Sua semana" nas homes (jovem 1 card, mentor por dupla, staff lista de risco). Spec `specs/019-sua-semana/`.
- [ ] **REALIZA-521** — Doc do combinado determinístico + roteiros semanais lazy + geração sob demanda. Spec `specs/020-docs-do-plano/`.
- [ ] **REALIZA-522** — Materiais estruturados gerados pela Liza (backlog, schema fechado, coordenação publica). Spec `specs/021-materiais-liza/`.

Recon + opinião: `docs/planos/issues/_recon/plano-518-522-2026-11-23.md` e `plano-518-522-opiniao.md` (SQL sugerido em texto; próximo número de migration livre: 0225). O item "Card de disponibilidade (FR-014)" acima tem a parte do planner coberta pela spec 017; a superfície de edição da grade segue pendente.

## Backlog — relatórios (nov/2026)

- [ ] **REALIZA-523** — Relatórios: filtros por papel/tipo de mentor e mais granularidade. Manter a tabela default como está e acrescentar pills extras; default não mostra staff nem especialistas. Pills: mentor DPP, mentor especialista, coordenação, auxiliar, todos; combinar com trilha/turma/status/período; URL + limpar + exportação/contagens coerentes.
- [ ] **Digest semanal configurável por email** — relatório recorrente de produção/produto para a coordenação: uso/analytics (`produto_eventos` ou fonte equivalente), instrumentos respondidos/pendentes, sinais operacionais (duplas paradas, registros em atraso, chamados abertos) e possíveis preenchimentos errados. Configurável: destinatários, frequência/janela, seções incluídas e limites/severidade. Para preenchimentos suspeitos (registros, respostas de instrumentos, feedbacks), priorizar detecção **determinística com pontuação explicável**, não jogar tudo para LLM: texto curto demais, ausência de palavras válidas em pt-BR, caracteres aleatórios/keyboard mashing, repetição, proporção de vogais/consoantes, tokens desconhecidos, respostas uniformes/inconsistentes e velocidade de preenchimento. LLM, se usado, entra só depois como revisão contextual dos casos já triados. Privacy-first: não vazar conteúdo sensível no email; usar ids/metadados/trechos mínimos conforme a política do produto.

## Backlog — avaliação do jovem (nov/2026)

- [x] **REALIZA-524** — Modal de avaliação: mostrar data e dia da semana além do número/nome do encontro; fallback para data nula; cobrir também o fluxo por token.

## Backlog — acervo (nov/2026)

- [ ] **"Formação EaD" é curso, para mentorado e mentor** — no acervo da plataforma o item aparece como "trilha opcional para mentores", o que estreita o público e troca o tipo. Corrigir na próxima leva: tratar como **curso** (tipo `curso`, não `link`/`trilha`), audiencia para **os dois papéis**, e alinhar título/descrição/CTA nas duas vitrines (jovem e mentor). Enquanto isso, a descrição fica neutra ("Curso gratuito com certificado."). Ver `docs/planos/copy/auditoria-1125.md`.

## Backlog — QA de experiência 25/11 (mentorado + mentor)

Recon completo em `docs/planos/qa/qa-1125.md`. Corrigidos na branch de copy: "pra ficar em dia", "Em verde", ⋯ ghost, densidade do card do plano, recesso colapsável.

- [ ] **Próximo encontro: uma fonte só** — card, lista, home e ficha divergem; ordenar por data e marcar quando um encontro é adiantado.
- [ ] **Confirmar data checa conflito** — hoje aceita o mesmo slot oferecido ao passo seguinte, sem aviso, e não revalida a tela.
- [ ] **Contestar/recesso com feedback e trava** — POST sem toast/estado, botão reenvia.
- [x] **Link da chamada como ação primária** — está cinza e sem ícone de externo na home.
- [x] **Roteiro do jovem ≠ guia do mentor** — `/jovem/roteiro/[n]` entrega "Preparação do(a) mentor(a)" com checkboxes mortos.
- [ ] **Liza sem vazamento de implementação** e lendo as mesmas queries das telas.
- [x] **Sessão de especialista com "Editar link"** — paridade com as sessões de mentor.
- [x] **Nome nunca truncado por badge** — Sofia Nog… em Pessoas; bio sem saída.
- [x] **WhatsApp da ficha** — URL pública e mensagem em 1ª pessoa.
- [ ] **"Não serve pra mim" da ficha** — ação real ou remover.
- [ ] **Números com um denominador** — progresso em 3 réguas, "0 de 3 metas" com submetas ✓.
- [ ] **Formatos de data** — um curto e um longo por contexto.
- [x] **Densidade: tabs cortadas, filtro "Mat…", CTA sob a nav.**

## Backlog — UI campanha (dez/2026)

- [ ] **Trilha de marcos: radius harmônico, padding dinâmico e curvas G2** — os thumbs dos marcos usam `rounded-lg`/`rounded-xl` utilitário e padding fixo; evoluir para radius harmônico (squircle) alinhado ao banner editorial da home, padding interno proporcional ao tamanho do thumb e easing G2-contínuo no conector de progresso. Depende de tokens de radius do DS e de avaliação visual em 375/1440.

## Backlog — agenda, remarcação e registro (dez/2026) — investigação

- [ ] **Investigar o atrito recorrente de remarcar/registrar encontros e o "encontro seguinte" fantasma** — vários mentores relatam o mesmo atrito (não é caso único). Caso-gatilho dez/2026, sem dados pessoais: a mentora remarcou o encontro para um dia; ele escorregou um dia por imprevisto da outra parte; ela registrou no dia seguinte, mas a plataforma manteve a data remarcada; e o encontro seguinte apareceu como realizado na véspera sem ela ter marcado. O dado do caso-gatilho foi corrigido à mão em produção (só `realizado_em` do encontro registrado); o encontro seguinte duplicado ficou para decisão.
  - **Causas mapeadas na base `d19d5d2e`:**
    - Remarcar só aceita data futura e nunca encontro realizado: `src/lib/escritas.ts:98` (realizado não remarca) e `src/lib/escritas.ts:112` (`quando <= agora` → erro) em `agendarEncontroCore` (`:63`). Encontro que escorregou e já passou não tem como ser remarcado para a data real.
    - `RegistroForm` (`src/components/registro-form.tsx`) não tem campo de data do encontro, e o registro grava `realizado_em = realizado_em ?? data_hora` (`src/lib/actions.ts:3497`; o cálculo `quando` em `src/lib/actions.ts:3237`, dentro de `salvarRegistro`, `:3097`). Registrar no dia seguinte copia a data marcada, não a data real.
    - Não existe edição de data depois do registro: a UI esconde "remarcar" de encontro realizado e o servidor barra (`escritas.ts:98`; trigger `guard_encontro_status`).
    - O fluxo retroativo só cria ou converte encontro (`registrarEncontroRetroativo`, `src/lib/actions.ts:2935`); não corrige a data de um encontro já registrado.
    - As telas já exibem `realizado_em ?? data_hora`, então, quando `realizado_em` copia `data_hora`, a divergência real nunca aparece para ninguém.
  - **Encontro seguinte datado na véspera — causa a confirmar (hipótese forte):** no caso-gatilho, o encontro "seguinte" nasceu `realizado`, `origem = externo`, sem registro, criado pela **mentorada** no mesmo dia do encontro real. Isso bate com o retroativo do jovem (`registrarRetroativoJovem`, `src/lib/actions-jovem.ts:342` → RPC `registrar_retroativo_mentorado`, versão atual em `supabase/migrations/0248_retroativo_sem_motivo.sql`): o jovem escolhe o número e, como o encontro anterior seguia datado no dia remarcado (sem registro ainda), declarou o fato como o próximo número. Resultado: o mesmo encontro contado duas vezes e a numeração inflada em 1. Confirmar reproduzindo; checar se a RPC deveria detectar "já existe encontro agendado/remarcado vencido perto dessa data" antes de criar outro.
  - **Investigação pedida:**
    1. Reproduzir ponta a ponta no Supabase efêmero (sem produção): remarcar antes e depois do horário; escorregar sem remarcar e registrar no dia seguinte; mentor registra depois de o jovem já ter declarado pelo retroativo (e vice-versa); geração automática/cadência do encontro seguinte; `nao_aconteceu` e desfazer; retroativo do mentor e do jovem.
    2. Medir em dados agregados e anonimizados (só contagens, sem nomes): quantos encontros realizados têm registro criado ≥1 dia depois com `realizado_em = data_hora` (indício de data real invisível); quantos agendados vencidos existem; quantos pares de encontros realizados da mesma dupla ficam a ≤2 dias um do outro com um deles `origem = externo` criado pelo jovem (indício de duplicata).
    3. Mapear o que dá para levantar de relatos repetidos de mentores (suporte, WhatsApp da coordenação, chamados), sem copiar dado pessoal.
    4. Fechar com **causas confirmadas separadas de hipóteses** e **propostas priorizadas** (ex.: campo "quando aconteceu" no registro; remarcar/ajustar data pós-horário; edição de data pós-registro com trilha; deduplicação no retroativo do jovem; aviso visível quando a data exibida é a marcada e não a real).
  - **Recorte: avisos de agenda, colisão simultânea e deduplicação.**
    - **O que já existe** (trigger `encontro_notifica_agenda`, `supabase/migrations/0072_agenda_livre_dpp.sql:114-158`): o sino avisa o "outro lado" quando o encontro é marcado (INSERT agendado), alterado ("moveu para DD/MM às HH:MM" + motivo, UPDATE agendado→agendado com data/link), desmarcado (DELETE), não aconteceu, e remarcado depois de falta.
    - **Lacunas do caso-gatilho:**
      - virar `realizado` e o retroativo que já nasce realizado ficam fora desse aviso (`0072:114-116` e `:157`);
      - `registrar_retroativo_mentorado` (`supabase/migrations/0248_retroativo_sem_motivo.sql`) cria encontro novo sem detectar que o mesmo encontro real já está aberto na dupla. O mentor recebe só um lembrete genérico "registrou o Nº encontro" (`0248:142-151`), sem alerta de colisão ou duplicidade;
      - nenhum dos lados é avisado quando os dois mexem no mesmo encontro quase ao mesmo tempo.
    - **Investigação:**
      1. Mapear todas as notificações de agenda existentes, com tipo, ator e destinatário nos dois lados (mentor e jovem), incluindo as que nascem fora do trigger (RPCs de retroativo, jobs de lembrete).
      2. Medir, em dados agregados e anonimizados, quantos encontros `externo`/retroativos duplicam um encontro já aberto (agendado/remarcado vencido) da mesma dupla no mesmo dia.
      3. Avaliar a deduplicação no retroativo do jovem (mesmo dia, encontro aberto existente, horários sobrepostos) com comportamento degradado honesto: avisar e oferecer reusar o encontro aberto em vez de criar outro, sem apagar nada sozinho.
      4. Avaliar um aviso de conflito quando os dois lados alteram o mesmo encontro numa janela curta, sem gerar ruído nem duplicar avisos (respeitar o dedup por destino + tipo + corpo que o trigger já faz).
  - **Atenção:** o fix em andamento do campo "data em que aconteceu" no registro (branch separada do implementer) é **parcial**. Ele não cobre remarcação pós-horário, edição de data pós-registro nem o encontro seguinte duplicado pelo retroativo do jovem.

## Backlog — sobras da revisão de telas (25/dez/2026, specs 037 e 038)

Achados durante a revisão que ficaram fora do escopo dela (dado, regra ou método), com o ponto do código:

- [ ] **"Em dia" conta a fusão de encontros** — `src/lib/plano-em-dia.ts` (`emDia`) aceita a convergência de 1 encontro por dia como prova de que não há dívida; conferir com a coordenação se é essa a régua.
- [ ] **Simulação do plano não devolve o recesso já respondido** — `src/lib/actions-plano.ts` (~340); a tela contorna guardando a resposta no cliente.
- [ ] **Início do jovem repete assunto** — avaliações pendentes aparecem em "Para fazer agora" e em "Suas avaliações"; pedidos de ajuda, na linha e no card. Decisão de produto: qual dos dois fica.
- [ ] **Toque logo após abrir a ficha não faz nada** — os botões aparecem antes de responder: cerca de 0,3 s no computador e 1,5 s com processador 4x mais lento, medido depois do `load` em `/duplas/[id]?aba=instrumentos` (igual antes desta revisão). Avaliar carregar menos código na ficha (1,8 MB em 95 arquivos).
- [ ] **Imagens do cadastro do mentor sem uso** — `public/onboarding/mentor_dpp-*` ficaram órfãs com o guia na tela real; `scripts/capturar-onboarding.mjs` ainda as gera.

## Backlog — sobras de 26/dez/2026 (specs 039, 040 e 041)

Decisões de produto:

- [ ] **Lembrete de avaliação ao jovem** e "Aconteceu?" por aviso. Precisa de SQL e alcança pessoas reais, inclusive menores.
- [ ] **Avaliação mais alta na fila do jovem** e mentor podendo enviar o link.
- [ ] **Início do mentor**: cartão da dupla acima dos destaques.
- [ ] **Resposta do chamado abre em "Nota interna"** (`src/components/chamado-detalhe.tsx`): quem quer responder à pessoa precisa trocar antes.
- [ ] **Liza ler o texto dos registros** pede o parecer jurídico de `docs/lgpd/base-legal.md` §6.
- [ ] **Digest e nome do jovem** em endereço fora do domínio da equipe: confirmar se fica.
- [ ] **Motivo fixo no reagendamento pelo plano** ("Data nova combinada no plano pra ficar em dia"): vale como motivo?

Técnico:

- [ ] **Lembrete de registro cobra encontro já coberto por sessão combinada**: a consulta do job não olha `registros.cobertura`. Correção é SQL.
- [ ] **Síntese da Liza lê colunas que não usa** (`IA_FICHA_SELECT`): o texto não sai na resposta, mas é lido do banco. Tirar pede coluna computada ou RPC.
- [ ] **Medição**: gravar o primeiro uso, separar conta de teste e tirar `guia_liza` das RPCs de adoção. SQL.
- [ ] **"Sem uso" com filtro de papel** ainda lista tela que o papel não abre (`src/app/(app)/relatorios/operacionais/secao-adocao.tsx`).
- [ ] **Jovem escolhe horário em outro dia sem ver a disponibilidade do mentor**: o seletor só cruza os horários sugeridos.
- [ ] **Botão dentro do cabeçalho que abre e fecha** em `/perfil` ("Dados de cadastro"): leitor de tela lê os dois como um só.
- [ ] **Buscas que ainda perdem o texto digitado antes de a página ficar pronta**: `fila-acompanhar`, `chamados-app`, `registros-filtros` e `jovem-diretorio` (o gancho é `src/lib/use-busca-antes-de-hidratar.ts`).
