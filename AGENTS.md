# Repository Guidelines

- Prefer shared UI primitives in `components/ui/`.
- Keep local storage access in `src/lib/palettes.ts` safe for SSR (`typeof window`).
- Add tests for engine logic changes. Verify affected behavior with the relevant lint, build, and test checks before review.
- PRs should include a clear summary, a linked issue when applicable, and screenshots for UI changes. Use short, imperative, sentence-case commit messages.

## Task references

- For palette creation, interpretation, export, consumer mapping, migration, or audit, use the [Tonal Foundry skill](.agents/skills/tonal-foundry/SKILL.md).
- For Mise en Mode light and dark token assignments, consult the [token matrix](docs/agents/tonal-mappings.md).
- To distribute or install the skill in a consumer app, follow the [installation guide](docs/agents/tonal-foundry-skill.md).
- When working with issues or PRDs, read [issue tracking](docs/agents/issue-tracker.md); for triage, read [triage labels](docs/agents/triage-labels.md).
- For domain terminology, use the [palette model](.agents/skills/tonal-foundry/references/model.md) and consult the root `CONTEXT.md` glossary if present. For architecture proposals, consult any relevant records in `docs/adr/` and identify decisions the proposal would change.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
