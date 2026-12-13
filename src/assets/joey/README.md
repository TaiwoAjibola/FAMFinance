# Joey artwork

Transparent WebPs generated from the source JPEGs in the repo-root `mascot/`
folder (Joey the kangaroo). Regenerate with:

```bash
node scripts/build-joey-assets.mjs
```

Expected files — one per state, 512px tall, transparent background:

```
idle.webp    wave.webp      walk.webp     income.webp   expense.webp
celebrate.webp  budget.webp  account.webp  debt.webp
```

`aiListen` / `aiTalk` have no dedicated pose yet; the registry
(`src/assets/joey/index.ts`) falls back to `idle` / `budget` for them.
Drop in `ai-listen.webp` / `ai-talk.webp` and they are picked up
automatically — no code change needed.
