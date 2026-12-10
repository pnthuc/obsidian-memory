---
name: obsidian-memory
description: >-
  Manage persistent, human-editable long-term agent memory stored inside a
  dedicated subfolder of the user's Obsidian Vault (default: <Vault>/Memory).
  Use this skill to initialize auto-detected vault memory, recall project/user
  context progressively, update evergreen notes in place, link codebase
  architecture maps (Archify HTML/SVG or Mermaid), and enforce strict folder
  isolation plus PII/secret safety.
license: MIT
---

# Obsidian Memory

Store durable agent memory as plain Obsidian Markdown notes inside a single isolated subfolder (`<Vault>/Memory/` by default) so humans can read, edit, and visualize everything in Obsidian Graph View without risking stale or private notes elsewhere in the vault.

## 1. First-Time Setup & Auto-Detection

Run the zero-dependency Node.js CLI bundled in `scripts/obsidian-memory.mjs` (replace `<skill-dir>` with this skill's installed directory):

```bash
node <skill-dir>/scripts/obsidian-memory.mjs detect --json
node <skill-dir>/scripts/obsidian-memory.mjs init --json
```

- `detect` reads Obsidian Desktop's official `obsidian.json` across Windows (`%APPDATA%\obsidian\obsidian.json`), macOS (`~/Library/Application Support/obsidian/obsidian.json`), and Linux (`~/.config/obsidian/obsidian.json` + Flatpak), preferring the currently open vault.
- `init` creates `<Vault>/Memory/` (`INDEX.md`, `user-profile.md`, `projects/`) **without overwriting existing files or touching anything outside `Memory/`**, and saves `~/.config/obsidian-memory/config.json`.
- Pass `--vault "<path>"` and optional `--folder "<subpath>"` if auto-detection finds multiple vaults or you want a custom subfolder name. `--folder` must be a non-empty relative subfolder (root `.` and `..` are rejected to guarantee isolation).

## 2. Strict Folder Isolation & Directory Layout

All memory reads, indexes, wikilinks, and writes stay strictly inside `memoryRoot` (`<Vault>/Memory/`):

- `INDEX.md` — Map of Content (MOC), kept under 120 lines. Every note inside `Memory/` must be reachable from `INDEX.md`.
- `user-profile.md` — Durable user preferences, communication style, local OS/shell quirks, and workflow habits.
- `projects/<slug>.md` — Operational memory per repository (workspace path, team roles, architecture invariants, build/test commands, pitfalls).
- `projects/<slug>-architecture.md` — Optional codebase architecture map paired with interactive HTML/SVG exports (e.g. from `archify`) or Mermaid diagrams stored right beside the note inside `Memory/projects/`.
- `lessons/<topic>.md` — Created lazily only for cross-project lessons that do not fit `user-profile.md` or a single project note.

**Hard boundary:** Never read, index, link to, or modify personal notes outside `memoryRoot` unless the user explicitly points to a specific file for the current request.

## 3. Obsidian Note Conventions

Start every Markdown note inside `Memory/` with minimal YAML frontmatter:

```markdown
---
tags:
  - agent-memory
  - project
updated: YYYY-MM-DD
---
```

- Use vault-scoped `[[wikilinks]]` pointing strictly to files inside `Memory/`, e.g. `[[Memory/user-profile|User Profile]]`, `[[Memory/projects/my-app|My App]]`, or `![[Memory/projects/my-app-architecture.svg]]`.
- Never link out to notes at the vault root or other personal folders.

## 4. Write, Compaction & Verification Rules

1. **Read before editing:** Always read `INDEX.md` and the target note before changing anything.
2. **Update in place, never append logs:** Replace outdated facts, delete obsolete bullets, and refresh `updated: YYYY-MM-DD`. Never dump dated session journals, command logs, or raw diffs.
3. **Never store secrets or PII:** Never write API keys, OAuth tokens, JWTs, passwords, cookies, personal email addresses, phone numbers, or bank account/reference numbers.
4. **Verify after edits:** Run the deterministic audit gate to verify `INDEX.md` budget, strict sandbox isolation, orphan notes, and PII/secret safety:

```bash
node <skill-dir>/scripts/obsidian-memory.mjs audit --json
```
