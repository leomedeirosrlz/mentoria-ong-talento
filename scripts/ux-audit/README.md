# Piloto de UX — runner determinístico

Mede uma rota em matriz viewport × pointer × tema e salva JSON +
screenshots. A pontuação (7 dimensões) e o diff baseline × depois são
puros e testáveis em `src/lib/ux-audit/` (`scorer.ts`, `diff.ts`); este
runner só coleta evidência bruta.

## Uso

```bash
pnpm ux-audit -- --url http://127.0.0.1:3099/jovem --estado inicial
pnpm ux-audit -- --url "http://127.0.0.1:3099/demo?papel=mentorado" \
  --viewports 390,768,1440 --temas light,dark \
  --cookie demo_role=mentorado --out ux-audit-out/jovem-baseline
```

Parâmetros (também via `node scripts/ux-audit/runner.mjs --…`):

| Flag | Padrão | Efeito |
|---|---|---|
| `--url` | obrigatória | Rota a medir (local/demo; produção é recusada) |
| `--viewports` | `390,1440` | Larguras em px, separadas por vírgula |
| `--temas` | `light,dark` | `colorScheme` emulado por célula |
| `--estado` | `inicial` | Rótulo da fixture (vai pro JSON e pro nome do screenshot) |
| `--cookie nome=valor` | — | Repetível; fixture de papel/demo por cookie |
| `--demo-onboarded-mentorado` | — | Atalho: `demo_role=mentorado` + `demo_onboarded_mentorado=1` (home demo da `/jovem` sem a etapa de onboarding) |
| `--out` | `ux-audit-out/<data>` | Pasta dos screenshots + `resultado.json` |
| `--commit` | `git rev-parse --short HEAD` | Commit carimbado no JSON |

Sem flag de fixture hardcoded: estado de demo entra pela **URL**
(query) e pelo **cookie** — quem chama declara o estado; o runner não
conhece papel nenhum.

## Matriz e métricas

- Pointer derivado da largura: `<= 768px` = `coarse` (toque, alvos de
  44px contam); acima = `fine` (mouse, `smallTouchTargets` sai 0).
- Por célula: `ovX` (overflow horizontal em px), `axeCriticalSerious`
  (nós com violação axe critical/serious), `smallTouchTargets`,
  `filledCtasAboveFold` (links/botões com fundo preenchido e texto,
  acima da dobra; heurística, só contexto), `consoleErrors`,
  `screenshot`.
- Achados extras (inputs com fonte < 16px, erros de console, célula que
  falhou) vão para `findings[]` com tipo e contagem.

## Limitações conhecidas

- Tema é o `colorScheme` emulado do browser; app que resolve tema por
  cookie precisa do `--cookie` correspondente na chamada.
- `axeCriticalSerious` conta nós, não regras: 1 regra em 12 nós = 12.
- Célula que falha na navegação entra zerada **e** com finding
  `erro-celula` — o diff não deve ser lido com esse achado presente.
- Matriz diferente entre rodadas produz células `sem-dado` no diff
  (ver `compararAuditorias`), nunca comparação inventada.
