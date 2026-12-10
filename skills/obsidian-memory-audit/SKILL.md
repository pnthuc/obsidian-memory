---
name: obsidian-memory-audit
description: >-
  Audit and compact the user's Obsidian Vault agent memory folder. Runs the
  deterministic obsidian-memory audit CLI to catch INDEX.md bloat, wikilinks
  escaping the Memory/ sandbox, broken links, orphan notes, and accidental
  secrets or PII leaks, then repairs findings in place.
license: MIT
---

# Obsidian Memory Audit

Use this workflow when the user asks to audit, clean up, verify privacy, or compact their Obsidian agent memory.

## Steps

1. Locate the bundled CLI script at `../obsidian-memory/scripts/obsidian-memory.mjs` (relative to this skill directory) and run:

   ```bash
   node <path-to>/obsidian-memory.mjs audit --json
   ```

2. Inspect every finding in the JSON output:
   - **`sandbox-or-broken-link`**: Remove links targeting personal notes outside `Memory/`, or fix mistyped internal `Memory/` wikilinks.
   - **`secret-or-pii`**: Redact or delete the flagged token, email, phone number, or bank account number immediately.
   - **`orphan-note`**: Either add a concise one-line entry in `INDEX.md` (or its parent project note) or merge/delete obsolete orphan notes.
   - **`index-budget-exceeded`**: Compact `INDEX.md` back under 120 lines by grouping or moving detail into linked topic notes.
   - **`missing-index`**: Run `init` to scaffold `INDEX.md` without overwriting existing notes.

3. Re-run `node <path-to>/obsidian-memory.mjs audit --json` until `ok: true` (`findings: []`) and report a short summary of what was fixed.
