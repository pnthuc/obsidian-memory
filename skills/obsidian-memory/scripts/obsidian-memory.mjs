#!/usr/bin/env node
// Zero-dependency CLI & library for Obsidian Vault long-term agent memory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const INDEX_LINE_LIMIT = 120;

const SECRET_PII_PATTERNS = [
  {
    rule: 'api-token',
    regex:
      /\b(?:ghp_[A-Za-z0-9]{20,}|gho_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}|AKIA[0-9A-Z]{16})\b/g,
  },
  {
    rule: 'bearer-or-jwt',
    regex:
      /\bBearer\s+[A-Za-z0-9._-]{20,}\b|\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}\b/g,
  },
  {
    rule: 'email-address',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
  },
  {
    rule: 'long-numeric-id',
    // Matches 10-16 digit standalone phone/bank account numbers while ignoring 8-digit IDs, ISO dates, and 40-char git SHAs.
    regex: /(?<![0-9A-Za-z._/-])\d{10,16}(?![0-9A-Za-z._/-])/g,
  },
];

export function defaultConfigPath() {
  if (process.env.OBSIDIAN_MEMORY_CONFIG) {
    return path.resolve(process.env.OBSIDIAN_MEMORY_CONFIG);
  }
  return path.join(os.homedir(), '.config', 'obsidian-memory', 'config.json');
}

export function getObsidianConfigCandidates(platform = process.platform, env = process.env, home = os.homedir()) {
  if (platform === 'win32') {
    const appData = env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return [path.join(appData, 'obsidian', 'obsidian.json')];
  }
  if (platform === 'darwin') {
    return [path.join(home, 'Library', 'Application Support', 'obsidian', 'obsidian.json')];
  }
  const xdg = env.XDG_CONFIG_HOME || path.join(home, '.config');
  return [
    path.join(xdg, 'obsidian', 'obsidian.json'),
    path.join(home, '.var', 'app', 'md.obsidian.Obsidian', 'config', 'obsidian', 'obsidian.json'),
  ];
}

export function detectVaults(options = {}) {
  const { obsidianConfigPath, allowMissing = false } = options;
  const candidates = obsidianConfigPath
    ? [path.resolve(obsidianConfigPath)]
    : getObsidianConfigCandidates();

  const vaults = [];
  let sourceConfig = null;

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8'));
      const entries = Object.entries(parsed?.vaults || {});
      sourceConfig = candidate;
      for (const [id, info] of entries) {
        if (!info || typeof info.path !== 'string' || !info.path.trim()) continue;
        const vaultPath = path.resolve(info.path);
        const exists = fs.existsSync(vaultPath) && fs.statSync(vaultPath).isDirectory();
        if (!exists && !allowMissing) continue;
        vaults.push({
          id,
          path: vaultPath,
          ts: typeof info.ts === 'number' ? info.ts : 0,
          open: Boolean(info.open),
          exists,
        });
      }
      if (vaults.length > 0) break;
    } catch {
      // Ignore malformed candidate and try next location.
    }
  }

  vaults.sort((a, b) => {
    if (a.open !== b.open) return a.open ? -1 : 1;
    return b.ts - a.ts;
  });

  return {
    sourceConfig,
    vaults,
    recommended: vaults[0] || null,
  };
}

function validateRelativeSubfolder(folder) {
  if (typeof folder !== 'string' || !folder.trim()) {
    throw new Error('Memory folder must be a non-empty subfolder inside the vault (default: "Memory").');
  }
  const normalized = folder.trim().replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized === '.' || normalized === '..') {
    throw new Error('Memory folder cannot target the vault root; choose a dedicated subfolder such as "Memory".');
  }
  const parts = normalized.split('/');
  if (parts.some((segment) => !segment || segment === '.' || segment === '..')) {
    throw new Error(`Invalid memory subfolder "${folder}": path traversal is forbidden.`);
  }
  if (path.isAbsolute(folder) || /^[A-Za-z]:/.test(folder)) {
    throw new Error(`Invalid memory subfolder "${folder}": must be relative to the vault.`);
  }
  return parts.join('/');
}

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export function initMemory(options = {}) {
  const {
    vaultPath: explicitVault,
    folder = 'Memory',
    configPath = defaultConfigPath(),
    obsidianConfigPath,
  } = options;

  let vaultPath = explicitVault ? path.resolve(explicitVault) : null;
  if (!vaultPath) {
    const detected = detectVaults({ obsidianConfigPath });
    if (!detected.recommended) {
      throw new Error(
        'No Obsidian vault detected automatically. Pass --vault <path> pointing to your Obsidian Vault directory.',
      );
    }
    vaultPath = detected.recommended.path;
  }

  if (!fs.existsSync(vaultPath) || !fs.statSync(vaultPath).isDirectory()) {
    throw new Error(`Vault directory does not exist: ${vaultPath}`);
  }

  const safeFolder = validateRelativeSubfolder(folder);
  const memoryRoot = path.resolve(vaultPath, safeFolder);
  const relCheck = path.relative(vaultPath, memoryRoot);
  if (!relCheck || relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
    throw new Error('Resolved memoryRoot escaped vault boundary.');
  }

  const projectsDir = path.join(memoryRoot, 'projects');
  fs.mkdirSync(projectsDir, { recursive: true });

  const date = todayIso();
  const createdFiles = [];

  const indexPath = path.join(memoryRoot, 'INDEX.md');
  if (!fs.existsSync(indexPath)) {
    fs.writeFileSync(
      indexPath,
      [
        '---',
        'tags:',
        '  - agent-memory',
        '  - moc',
        `updated: ${date}`,
        '---',
        '',
        '# Agent Long-Term Memory (MOC)',
        '',
        `Central entry point inside \`${safeFolder}/\`. Only read notes relevant to the current task.`,
        '',
        '## Profile & Working Rules',
        `- [[${safeFolder}/user-profile|User Profile & Preferences]] — Durable communication style, local OS/shell quirks, and workflow rules.`,
        '',
        '## Active Projects',
        '- *(Add `projects/<slug>.md` as you onboard projects.)*',
        '',
      ].join('\n'),
      'utf8',
    );
    createdFiles.push(indexPath);
  }

  const profilePath = path.join(memoryRoot, 'user-profile.md');
  if (!fs.existsSync(profilePath)) {
    fs.writeFileSync(
      profilePath,
      [
        '---',
        'tags:',
        '  - agent-memory',
        '  - profile',
        `updated: ${date}`,
        '---',
        '',
        '# User Profile & Preferences',
        '',
        '- **Communication style:** *(Add preferred language and tone.)*',
        '- **Local environment:** *(Add OS, shell, and toolchain quirks here.)*',
        '- **Coding workflow:** *(Add durable conventions and review habits.)*',
        '',
      ].join('\n'),
      'utf8',
    );
    createdFiles.push(profilePath);
  }

  const configData = {
    vaultPath,
    folder: safeFolder,
    memoryRoot,
    updatedAt: new Date().toISOString(),
  };
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, `${JSON.stringify(configData, null, 2)}\n`, 'utf8');

  return {
    ...configData,
    configPath,
    createdFiles,
  };
}

export function resolveMemoryRoot(options = {}) {
  if (options.memoryRoot) {
    return {
      memoryRoot: path.resolve(options.memoryRoot),
      folder: path.basename(path.resolve(options.memoryRoot)),
      source: 'flag',
    };
  }
  if (process.env.OBSIDIAN_MEMORY_ROOT) {
    const resolved = path.resolve(process.env.OBSIDIAN_MEMORY_ROOT);
    return {
      memoryRoot: resolved,
      folder: path.basename(resolved),
      source: 'env',
    };
  }
  const configPath = options.configPath || defaultConfigPath();
  if (fs.existsSync(configPath)) {
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (parsed?.memoryRoot) {
      return {
        memoryRoot: path.resolve(parsed.memoryRoot),
        folder: parsed.folder || path.basename(path.resolve(parsed.memoryRoot)),
        source: configPath,
      };
    }
  }
  throw new Error(
    `Obsidian Memory is not configured. Run "node obsidian-memory.mjs init" or pass --memory-root <path>.`,
  );
}

function walkFiles(rootDir) {
  const results = [];
  function visit(currentDir) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        visit(fullPath);
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  }
  if (fs.existsSync(rootDir)) visit(rootDir);
  return results;
}

function toPosixRelative(rootDir, filePath) {
  return path.relative(rootDir, filePath).split(path.sep).join('/');
}

function stripCodeForLinks(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]+`/g, '');
}

function extractWikilinks(markdown) {
  const cleaned = stripCodeForLinks(markdown);
  const links = [];
  const regex = /!?\[\[([^\]]+)\]\]/g;
  let match;
  while ((match = regex.exec(cleaned)) !== null) {
    const raw = match[1].trim();
    if (!raw) continue;
    const withoutAlias = raw.split('|')[0].trim();
    const target = withoutAlias.split('#')[0].trim();
    if (target) {
      links.push({ raw, target });
    }
  }
  return links;
}

function buildFileIndex(memoryRoot, folderName) {
  const allFiles = walkFiles(memoryRoot);
  const relSet = new Set();
  const relLowerMap = new Map();
  const basenameCounts = new Map();
  const basenameMap = new Map();

  for (const abs of allFiles) {
    const rel = toPosixRelative(memoryRoot, abs);
    relSet.add(rel);
    relLowerMap.set(rel.toLowerCase(), rel);
    const base = path.posix.basename(rel).toLowerCase();
    const stem = base.endsWith('.md') ? base.slice(0, -3) : base;
    for (const key of new Set([base, stem])) {
      basenameCounts.set(key, (basenameCounts.get(key) || 0) + 1);
      basenameMap.set(key, rel);
    }
  }

  const folderPrefix = `${folderName.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').toLowerCase()}/`;

  function resolveTarget(target) {
    const normalized = target.replace(/\\/g, '/').trim();
    if (!normalized) return null;
    if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) return null;
    const segments = normalized.split('/');
    if (segments.some((s) => s === '..')) return null;

    const candidates = [normalized];
    if (normalized.toLowerCase().startsWith(folderPrefix)) {
      candidates.push(normalized.slice(folderPrefix.length));
    }

    for (const cand of candidates) {
      const lower = cand.toLowerCase();
      if (relLowerMap.has(lower)) return relLowerMap.get(lower);
      if (relLowerMap.has(`${lower}.md`)) return relLowerMap.get(`${lower}.md`);
    }

    // Unique basename match inside memoryRoot only (never searches parent vault).
    if (!normalized.includes('/')) {
      const key = normalized.toLowerCase();
      if (basenameCounts.get(key) === 1) {
        return basenameMap.get(key);
      }
    }

    return null;
  }

  return { allFiles, relSet, resolveTarget };
}

export function getStatus(options = {}) {
  const { memoryRoot, folder, source } = resolveMemoryRoot(options);
  const exists = fs.existsSync(memoryRoot) && fs.statSync(memoryRoot).isDirectory();
  if (!exists) {
    return { memoryRoot, folder, source, exists: false, noteCount: 0, indexLines: 0, healthy: false };
  }
  const files = walkFiles(memoryRoot);
  const mdFiles = files.filter((f) => f.toLowerCase().endsWith('.md'));
  const indexPath = path.join(memoryRoot, 'INDEX.md');
  const indexLines = fs.existsSync(indexPath)
    ? fs.readFileSync(indexPath, 'utf8').split(/\r?\n/).length
    : 0;

  return {
    memoryRoot,
    folder,
    source,
    exists: true,
    noteCount: mdFiles.length,
    assetCount: files.length - mdFiles.length,
    indexLines,
    indexBudget: INDEX_LINE_LIMIT,
    healthy: indexLines > 0 && indexLines <= INDEX_LINE_LIMIT,
  };
}

export function auditMemory(options = {}) {
  const { memoryRoot, folder } = resolveMemoryRoot(options);
  if (!fs.existsSync(memoryRoot) || !fs.statSync(memoryRoot).isDirectory()) {
    throw new Error(`Memory root does not exist: ${memoryRoot}`);
  }

  const { allFiles, resolveTarget } = buildFileIndex(memoryRoot, folder);
  const mdRelFiles = allFiles
    .filter((f) => f.toLowerCase().endsWith('.md'))
    .map((f) => toPosixRelative(memoryRoot, f))
    .sort();

  const findings = [];
  const outgoing = new Map();

  const indexRel = mdRelFiles.find((f) => f.toLowerCase() === 'index.md');
  if (!indexRel) {
    findings.push({
      type: 'missing-index',
      file: 'INDEX.md',
      message: 'INDEX.md is missing from memoryRoot.',
    });
  }

  for (const rel of mdRelFiles) {
    const abs = path.join(memoryRoot, rel);
    const content = fs.readFileSync(abs, 'utf8');
    const lines = content.split(/\r?\n/);

    if (rel.toLowerCase() === 'index.md' && lines.length > INDEX_LINE_LIMIT) {
      findings.push({
        type: 'index-budget-exceeded',
        file: rel,
        lines: lines.length,
        limit: INDEX_LINE_LIMIT,
        message: `INDEX.md has ${lines.length} lines (limit: ${INDEX_LINE_LIMIT}).`,
      });
    }

    const targets = new Set();
    for (const { raw, target } of extractWikilinks(content)) {
      const resolved = resolveTarget(target);
      if (!resolved) {
        findings.push({
          type: 'sandbox-or-broken-link',
          file: rel,
          link: raw,
          message: `Wikilink "[[${raw}]]" does not resolve inside ${folder}/ (broken or escapes memory sandbox).`,
        });
      } else {
        targets.add(resolved);
      }
    }
    outgoing.set(rel, targets);

    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      for (const { rule, regex } of SECRET_PII_PATTERNS) {
        regex.lastIndex = 0;
        let match;
        while ((match = regex.exec(line)) !== null) {
          findings.push({
            type: 'secret-or-pii',
            rule,
            file: rel,
            line: i + 1,
            message: `Potential ${rule} detected on line ${i + 1} of ${rel}.`,
          });
        }
      }
    }
  }

  // Reachability from INDEX.md to detect orphan notes inside memoryRoot.
  if (indexRel) {
    const reachable = new Set([indexRel]);
    const queue = [indexRel];
    while (queue.length > 0) {
      const current = queue.shift();
      const nextTargets = outgoing.get(current);
      if (!nextTargets) continue;
      for (const target of nextTargets) {
        if (!reachable.has(target)) {
          reachable.add(target);
          if (target.toLowerCase().endsWith('.md')) {
            queue.push(target);
          }
        }
      }
    }

    for (const rel of mdRelFiles) {
      if (!reachable.has(rel)) {
        findings.push({
          type: 'orphan-note',
          file: rel,
          message: `Note "${rel}" is not reachable from INDEX.md.`,
        });
      }
    }
  }

  return {
    ok: findings.length === 0,
    memoryRoot,
    folder,
    checkedFiles: mdRelFiles.length,
    findings,
  };
}

function parseArgs(argv) {
  const command = argv[0] || 'help';
  const flags = {};
  for (let i = 1; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    }
  }
  return { command, flags };
}

function runCli(argv) {
  const { command, flags } = parseArgs(argv);
  const asJson = Boolean(flags.json);

  try {
    if (command === 'detect') {
      const result = detectVaults({
        obsidianConfigPath: flags['obsidian-config'],
        allowMissing: Boolean(flags['allow-missing']),
      });
      if (asJson) {
        console.log(JSON.stringify(result, null, 2));
      } else if (result.recommended) {
        console.log(`Recommended vault: ${result.recommended.path} (open=${result.recommended.open})`);
      } else {
        console.log('No Obsidian vaults detected.');
      }
      return 0;
    }

    if (command === 'init') {
      const result = initMemory({
        vaultPath: flags.vault,
        folder: flags.folder || 'Memory',
        configPath: flags.config || defaultConfigPath(),
        obsidianConfigPath: flags['obsidian-config'],
      });
      if (asJson) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(`Initialized Obsidian Memory at ${result.memoryRoot}`);
        console.log(`Config saved to ${result.configPath}`);
      }
      return 0;
    }

    if (command === 'status') {
      const result = getStatus({
        memoryRoot: flags['memory-root'],
        configPath: flags.config || defaultConfigPath(),
      });
      if (asJson) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.log(
          `Memory root: ${result.memoryRoot} (${result.noteCount} notes, INDEX.md ${result.indexLines}/${result.indexBudget} lines)`,
        );
      }
      return result.healthy ? 0 : 1;
    }

    if (command === 'audit') {
      const result = auditMemory({
        memoryRoot: flags['memory-root'],
        configPath: flags.config || defaultConfigPath(),
      });
      if (asJson) {
        console.log(JSON.stringify(result, null, 2));
      } else if (result.ok) {
        console.log(`Audit passed (${result.checkedFiles} notes checked, 0 findings).`);
      } else {
        console.error(`Audit failed (${result.findings.length} finding(s)):`);
        for (const f of result.findings) {
          console.error(`- [${f.type}] ${f.file}: ${f.message}`);
        }
      }
      return result.ok ? 0 : 1;
    }

    console.log(
      [
        'Usage: node obsidian-memory.mjs <command> [options]',
        '',
        'Commands:',
        '  detect [--obsidian-config <path>] [--json]',
        '  init   [--vault <path>] [--folder Memory] [--config <path>] [--json]',
        '  status [--memory-root <path>] [--config <path>] [--json]',
        '  audit  [--memory-root <path>] [--config <path>] [--json]',
      ].join('\n'),
    );
    return command === 'help' || command === '--help' || command === '-h' || flags.help ? 0 : 1;
  } catch (error) {
    if (asJson) {
      console.error(JSON.stringify({ ok: false, error: error.message }, null, 2));
    } else {
      console.error(`Error: ${error.message}`);
    }
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = runCli(process.argv.slice(2));
}
