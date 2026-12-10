# Obsidian Long-Term Memory

Config pointer: `~/.config/obsidian-memory/config.json` (`memoryRoot`, or `OBSIDIAN_MEMORY_ROOT` env var). If unconfigured when memory is needed, load the `obsidian-memory` skill to auto-detect the active Obsidian Vault and initialize `<Vault>/Memory`.

- **Strict sandbox isolation:** Read, index, link, and write **only** inside `memoryRoot` (`<Vault>/Memory/`). Never read, link to, or modify personal notes elsewhere in the user's Obsidian Vault unless the user explicitly names a file for the current turn.
- **Progressive recall:** On the first substantive task of a session (or when preferences, project conventions, or past decisions matter), read `<memoryRoot>/INDEX.md`, then open only the 1–2 relevant linked notes (`user-profile.md`, `projects/<slug>.md`). Skip recall for trivial standalone questions.
- **Update in place:** When the user states a durable preference, corrects a workflow mistake, asks to remember something, or settles an architectural decision/pitfall, load `obsidian-memory` and update the target note in place (merge/replace stale bullets instead of appending logs).
- **Zero secrets & PII:** Never store API keys, tokens, passwords, personal emails, phone numbers, or bank account/reference numbers in memory notes.
