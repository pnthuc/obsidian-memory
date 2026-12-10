<p align="center">
  <img src="assets/logo.svg" width="96" height="96" alt="Obsidian Memory logo" />
</p>

<h1 align="center">Obsidian Memory</h1>

<p align="center">
  <strong>Human-editable, strictly isolated Obsidian Vault long-term memory for AI coding agents.</strong><br/>
  Zero npm dependencies &middot; Auto-detects vaults on Windows, macOS &amp; Linux &middot; Built-in PII &amp; sandbox audit
</p>

<p align="center">
  <a href="https://github.com/pnthuc/obsidian-memory/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/pnthuc/obsidian-memory/ci.yml?style=flat-square&label=CI" alt="CI status" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-22c55e?style=flat-square" alt="Zero dependencies" />
  <img src="https://img.shields.io/badge/works_with-Antigravity_%7C_Claude_Code_%7C_Codex_%7C_Cursor-7C3AED?style=flat-square" alt="Multi-agent support" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT License" /></a>
</p>

<p align="center">
  <strong>English</strong> &middot; <a href="README.vi.md">Tiếng Việt</a>
</p>

---

## Why Obsidian Memory?

Most AI memory solutions hide state in opaque vector databases, bloat every prompt with huge context dumps, or silently read unrelated personal notes.

**Obsidian Memory** keeps long-term memory transparent, versionable, and lightweight:

1. **Strict `Memory/` Sandbox Isolation** — The agent reads, indexes, links, and writes **strictly inside `<Vault>/Memory/`**. Your personal notes outside `Memory/` are never touched, indexed, or linked unless you explicitly name a file.
2. **Progressive Disclosure (Low Context Cost)** — The always-on rule (`rules/AGENTS.md`) is under 15 lines. At session start, the agent opens only `Memory/INDEX.md` (<120 lines) and loads just the 1–2 relevant notes (`user-profile.md`, `projects/<slug>.md`).
3. **Update in Place, Never Append Logs** — Evergreen Markdown notes with YAML frontmatter and Obsidian `[[wikilinks]]` stay compact and graph-friendly instead of turning into noisy dated diaries.
4. **Zero-Dependency CLI & Deterministic Audit** — A single Node.js ESM script (`skills/obsidian-memory/scripts/obsidian-memory.mjs`) auto-detects your active Obsidian Vault from `obsidian.json` across Windows, macOS, and Linux, and audits every note for broken/sandbox-escaping wikilinks, orphan notes, and accidental secrets or PII leaks.

## Quick Install

### Option 1: Antigravity (Full Plugin — Global Rule + Skills)

Clone into your Antigravity global plugins directory:

```bash
git clone https://github.com/pnthuc/obsidian-memory.git ~/.gemini/config/plugins/obsidian-memory
```

On Windows PowerShell:

```powershell
git clone https://github.com/pnthuc/obsidian-memory.git "$env:USERPROFILE\.gemini\config\plugins\obsidian-memory"
```

Validate with Antigravity CLI:

```bash
agy plugin validate ~/.gemini/config/plugins/obsidian-memory --strict
```

### Option 2: `npx skills` (Claude Code, Codex, Cursor, Gemini CLI, Copilot, OpenCode)

```bash
npx skills add pnthuc/obsidian-memory -g -y
```

To enable automatic recall on every session in agents without plugin rules, copy [`rules/AGENTS.md`](rules/AGENTS.md) into your global agent rules file (e.g. `~/.claude/CLAUDE.md` or `~/.codex/AGENTS.md`).

### Initialize Your Vault

```bash
node skills/obsidian-memory/scripts/obsidian-memory.mjs detect --json
node skills/obsidian-memory/scripts/obsidian-memory.mjs init --json
```

`init` auto-detects your open Obsidian Vault, creates `<Vault>/Memory/` (`INDEX.md`, `user-profile.md`, `projects/`) without overwriting existing files, and stores a small pointer at `~/.config/obsidian-memory/config.json`.

## Folder Layout Inside Your Vault

```text
<Your Obsidian Vault>/
├── (your personal notes — untouched & isolated)
└── Memory/
    ├── INDEX.md                      # Central Map of Content (<120 lines)
    ├── user-profile.md               # Preferences, OS/shell quirks, workflow habits
    ├── projects/
    │   ├── <slug>.md                 # Operational context, team, build/test pitfalls
    │   ├── <slug>-architecture.md    # Codebase map (pairs well with Archify SVG/HTML or Mermaid)
    │   └── <slug>-architecture.svg   # Optional visual diagram embedded via ![[...]]
    └── lessons/                      # Created lazily for cross-project lessons
```

## CLI Reference (`obsidian-memory.mjs`)

Requires Node.js 18+ (zero external packages).

| Command | Description |
| :--- | :--- |
| `detect [--obsidian-config <file>] [--json]` | Auto-detect Obsidian vaults from `obsidian.json` (Windows, macOS, Linux + Flatpak), preferring the currently open vault. |
| `init [--vault <path>] [--folder Memory] [--json]` | Non-destructively scaffold `<Vault>/<folder>/` (`INDEX.md`, `user-profile.md`, `projects/`) and save `~/.config/obsidian-memory/config.json`. Rejects root `.` or `..` traversal. |
| `status [--memory-root <path>] [--json]` | Report configured `memoryRoot`, note count, asset count, and `INDEX.md` line budget. |
| `audit [--memory-root <path>] [--json]` | Enforce `INDEX.md` <= 120 lines, flag any wikilink broken or escaping `Memory/`, catch orphan notes, and scan for leaked tokens, JWTs, emails, and 10–16 digit phone/bank numbers. Exits `1` on findings. |

Override paths via environment variables if needed:
- `OBSIDIAN_MEMORY_ROOT` — direct path to `<Vault>/Memory`
- `OBSIDIAN_MEMORY_CONFIG` — custom config JSON path

## Included Skills

| Skill | Purpose |
| :--- | :--- |
| `obsidian-memory` | Vault setup, progressive recall, in-place note updates, and codebase map linking. |
| `obsidian-memory-audit` | Run deterministic privacy/isolation/link audit and compact `INDEX.md`. |

## Development & Tests

```bash
node --test tests/obsidian-memory.test.mjs
```

## License

[MIT](LICENSE)
