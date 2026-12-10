import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  auditMemory,
  detectVaults,
  getStatus,
  initMemory,
} from '../skills/obsidian-memory/scripts/obsidian-memory.mjs';

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('detectVaults prefers open vault over newer closed vault and falls back to latest ts', () => {
  const tmp = makeTempDir('obsidian-memory-detect-');
  try {
    const v1 = path.join(tmp, 'VaultOpen');
    const v2 = path.join(tmp, 'VaultNewerClosed');
    const v3 = path.join(tmp, 'VaultOlderClosed');
    fs.mkdirSync(v1);
    fs.mkdirSync(v2);
    fs.mkdirSync(v3);

    const cfgOpen = path.join(tmp, 'obsidian-open.json');
    fs.writeFileSync(
      cfgOpen,
      JSON.stringify({
        vaults: {
          a: { path: v1, ts: 100, open: true },
          b: { path: v2, ts: 999, open: false },
        },
      }),
    );

    const resOpen = detectVaults({ obsidianConfigPath: cfgOpen });
    assert.equal(resOpen.recommended?.path, path.resolve(v1));
    assert.equal(resOpen.recommended?.open, true);

    const cfgClosed = path.join(tmp, 'obsidian-closed.json');
    fs.writeFileSync(
      cfgClosed,
      JSON.stringify({
        vaults: {
          b: { path: v2, ts: 999, open: false },
          c: { path: v3, ts: 500, open: false },
        },
      }),
    );

    const resClosed = detectVaults({ obsidianConfigPath: cfgClosed });
    assert.equal(resClosed.recommended?.path, path.resolve(v2));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('initMemory scaffolds Memory/ non-destructively, preserves external notes, and blocks unsafe folders', () => {
  const tmp = makeTempDir('obsidian-memory-init-');
  try {
    const vault = path.join(tmp, 'MyVault');
    fs.mkdirSync(vault);
    const personalNote = path.join(vault, 'personal-note.md');
    fs.writeFileSync(personalNote, '# Private personal note\n', 'utf8');

    const cfgPath = path.join(tmp, 'config.json');

    assert.throws(() => initMemory({ vaultPath: vault, folder: '.', configPath: cfgPath }));
    assert.throws(() => initMemory({ vaultPath: vault, folder: '../escape', configPath: cfgPath }));

    const first = initMemory({ vaultPath: vault, folder: 'Memory', configPath: cfgPath });
    assert.equal(first.memoryRoot, path.join(vault, 'Memory'));
    assert.equal(fs.existsSync(path.join(first.memoryRoot, 'INDEX.md')), true);
    assert.equal(fs.existsSync(path.join(first.memoryRoot, 'user-profile.md')), true);
    assert.equal(fs.readFileSync(personalNote, 'utf8'), '# Private personal note\n');

    // Re-running init must not overwrite customized notes.
    const profilePath = path.join(first.memoryRoot, 'user-profile.md');
    fs.writeFileSync(profilePath, '# Custom Profile\n', 'utf8');
    const second = initMemory({ vaultPath: vault, folder: 'Memory', configPath: cfgPath });
    assert.equal(second.createdFiles.length, 0);
    assert.equal(fs.readFileSync(profilePath, 'utf8'), '# Custom Profile\n');

    const status = getStatus({ configPath: cfgPath });
    assert.equal(status.healthy, true);
    assert.equal(status.noteCount, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('auditMemory passes on clean isolated vault with SVG embeds, 8-digit IDs, and 40-char SHAs', () => {
  const tmp = makeTempDir('obsidian-memory-audit-ok-');
  try {
    const vault = path.join(tmp, 'Vault');
    const memoryRoot = path.join(vault, 'Memory');
    const projectsDir = path.join(memoryRoot, 'projects');
    fs.mkdirSync(projectsDir, { recursive: true });

    fs.writeFileSync(path.join(projectsDir, 'demo-arch.svg'), '<svg></svg>', 'utf8');
    fs.writeFileSync(
      path.join(memoryRoot, 'INDEX.md'),
      [
        '# Memory Index',
        '- [[Memory/user-profile|Profile]]',
        '- [[Memory/projects/demo|Demo]]',
      ].join('\n'),
      'utf8',
    );
    fs.writeFileSync(
      path.join(memoryRoot, 'user-profile.md'),
      '# Profile\n- Student ID: `24120228`\n- Updated: 2026-12-10\n- Inline example: `[[not-a-real-link]]`\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(projectsDir, 'demo.md'),
      [
        '# Demo Project',
        '- Commit: `0440da96ce4226536c48969f45ad9ebc5b11de4b`',
        '![[Memory/projects/demo-arch.svg]]',
      ].join('\n'),
      'utf8',
    );

    const audit = auditMemory({ memoryRoot });
    assert.equal(audit.ok, true, JSON.stringify(audit.findings, null, 2));
    assert.equal(audit.checkedFiles, 3);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('auditMemory catches sandbox-escaping links, orphan notes, and PII/secret leaks', () => {
  const tmp = makeTempDir('obsidian-memory-audit-fail-');
  try {
    const vault = path.join(tmp, 'Vault');
    const memoryRoot = path.join(vault, 'Memory');
    fs.mkdirSync(memoryRoot, { recursive: true });

    // Personal note outside Memory/ that must never be linked.
    fs.writeFileSync(path.join(vault, 'personal-note.md'), '# Outside\n', 'utf8');

    fs.writeFileSync(
      path.join(memoryRoot, 'INDEX.md'),
      '# Index\n- [[personal-note]]\n- [[Memory/leaks|Leaks]]\n',
      'utf8',
    );
    fs.writeFileSync(
      path.join(memoryRoot, 'leaks.md'),
      [
        '# Leaky Note',
        'Email: alice.example@domain.com',
        'Token: ghp_1234567890abcdefghijklmnop',
        'Account: 0123456789',
      ].join('\n'),
      'utf8',
    );
    fs.writeFileSync(path.join(memoryRoot, 'orphan.md'), '# Unlinked orphan\n', 'utf8');

    const audit = auditMemory({ memoryRoot });
    assert.equal(audit.ok, false);

    const types = new Set(audit.findings.map((f) => f.type));
    assert.equal(types.has('sandbox-or-broken-link'), true);
    assert.equal(types.has('orphan-note'), true);
    assert.equal(types.has('secret-or-pii'), true);

    const piiRules = new Set(audit.findings.filter((f) => f.type === 'secret-or-pii').map((f) => f.rule));
    assert.equal(piiRules.has('email-address'), true);
    assert.equal(piiRules.has('api-token'), true);
    assert.equal(piiRules.has('long-numeric-id'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
