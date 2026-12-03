# Tonal Foundry Skill

The canonical agent skill for creating and using Tonal Foundry palettes lives in `.agents/skills/tonal-foundry/`.

Copy the entire skill directory to a location your agent uses to discover skills:

- For a project installation, use the consumer repo’s skills directory and commit the copy. For agents that discover `.agents/skills/`, the installed path is `.agents/skills/tonal-foundry/`.
- For a user installation, use your agent’s user-level skills directory. For example, Codex uses `${CODEX_HOME:-$HOME/.codex}/skills/`.

From the consumer repo, ask your agent to use the Tonal Foundry skill and report the path of the `SKILL.md` it loaded. Confirm that the path points to your chosen installation. Ask the agent to open the linked model, workflow, and examples from that copy and report any file it could not read.
