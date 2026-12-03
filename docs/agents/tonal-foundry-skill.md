# Tonal Foundry Skill

The canonical agent skill for creating and using Tonal Foundry palettes lives in `.agents/skills/tonal-foundry/`.

Use this repo copy as the versioned source of truth. Consumer apps can install it in either location:

- Repo-local shared skill: copy `.agents/skills/tonal-foundry` into the consumer repo's `.agents/skills/` directory and commit it.
- Codex user-global skill: copy `.agents/skills/tonal-foundry` into `${CODEX_HOME:-$HOME/.codex}/skills/` to make it available across repos on one machine.

From the consumer repo, invoke `$tonal-foundry` and ask it to identify its loaded `SKILL.md` path and open the linked model, workflow, and examples. Verify that the path is under the chosen installation directory and all three references open from that copy.
