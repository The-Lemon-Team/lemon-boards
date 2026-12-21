#!/usr/bin/env node
/**
 * Zero-dependency architectural & quality linter for Lemon Boards.
 * Enforces .agents/rules/* invariants plus strict TypeScript unused checks.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];
const warnings = [];

function walk(dir, matcher, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) continue;
      walk(full, matcher, out);
    } else if (matcher(full)) {
      out.push(full);
    }
  }
  return out;
}

const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const read = (p) => fs.readFileSync(p, 'utf8');

// Existing oversized files capped at their current baseline until decomposed (600AP backlog task).
const LEGACY_TS_CEILINGS = {
  'web/src/app/boards/board-desktop-view.component.ts': 815,
  'web/src/app/boards/board-canvas.component.ts': 715,
  'web/src/app/boards/board-desktop-widget.component.ts': 655,
};

const LEGACY_HTML_CEILINGS = {
  'web/src/app/boards/board-desktop-view.component.html': 480,
  'web/src/app/boards/board-canvas.component.html': 460,
  'web/src/app/boards/board-desktop-widget.component.html': 450,
  'web/src/app/boards/note-comments-modal.component.html': 440,
  'web/src/app/boards/board-workspace-modals.component.html': 395,
  'web/src/app/boards/board-topbar.component.html': 380,
};

// 1. Angular components checks (.agents/rules/component-architecture.md)
const webAppDir = path.join(ROOT, 'web/src/app');
for (const file of walk(webAppDir, (p) => p.endsWith('.component.ts'))) {
  const src = read(file);
  const r = rel(file);
  const lines = src.split('\n').length;
  const ceiling = LEGACY_TS_CEILINGS[r] ?? 350;

  if (!src.includes('ChangeDetectionStrategy.OnPush')) {
    errors.push(`[OnPush] ${r} is missing ChangeDetectionStrategy.OnPush`);
  }
  if (lines > ceiling) {
    errors.push(`[Size] ${r} has ${lines} lines (limit ${ceiling})`);
  }

  const inlineMatch = src.match(/template\s*:\s*`([\s\S]*?)`/);
  if (inlineMatch) {
    const tplLines = inlineMatch[1].trim().split('\n').length;
    if (tplLines > 20) {
      errors.push(`[ExternalTemplate] ${r} has inline template of ${tplLines} lines (> 20)`);
    }
  }
}

for (const file of walk(webAppDir, (p) => p.endsWith('.component.html'))) {
  const src = read(file);
  const r = rel(file);
  const lines = src.split('\n').length;
  const ceiling = LEGACY_HTML_CEILINGS[r] ?? 300;
  if (lines > ceiling) {
    errors.push(`[Size] ${r} has ${lines} lines (limit ${ceiling})`);
  }
}

// 2. No legacy Angular syntax in components/templates
for (const file of walk(webAppDir, (p) => p.endsWith('.ts') || p.endsWith('.html'))) {
  const src = read(file);
  const r = rel(file);
  const checks = [
    ['*ngIf', /\*ngIf\b/],
    ['*ngFor', /\*ngFor\b/],
    ['*ngSwitch', /\*ngSwitch\b/],
  ];
  if (r.endsWith('.component.ts')) {
    checks.push(['@Input()', /@Input\(/], ['@Output()', /@Output\(/]);
  }
  for (const [label, re] of checks) {
    if (re.test(src)) {
      errors.push(`[Angular18] ${r} uses legacy ${label}`);
    }
  }
}

// 3. No native <select> for character/actor selection (.agents/rules/actor-select.md)
for (const file of walk(webAppDir, (p) => p.endsWith('.html'))) {
  const src = read(file);
  const r = rel(file);
  for (const m of src.matchAll(/<select\b[^>]*>[\s\S]{0,400}?<\/select>/gi)) {
    if (/actor|персонаж|hero/i.test(m[0])) {
      errors.push(`[ActorSelect] ${r} uses native <select> for character selection (use <lemon-themed-select>)`);
    }
  }
}

// 4. Modal accessibility & backdrop guard (.agents/rules/modal-interaction.md)
for (const file of walk(webAppDir, (p) => p.endsWith('.html') && path.basename(p).includes('modal'))) {
  const r = rel(file);
  if (r.endsWith('board-workspace-modals.component.html')) continue;
  const src = read(file);
  const usesOverlay = src.includes('appModalOverlay');
  const usesNativeDialogGuard = src.includes('<dialog') && src.includes('(mousedown)=');
  if (!usesOverlay && !usesNativeDialogGuard) {
    errors.push(`[Modal] ${r} must use appModalOverlay or <dialog> with mousedown+click guard`);
  }
  if (!src.includes('role="dialog"')) {
    errors.push(`[Modal] ${r} is missing role="dialog"`);
  }
  if (!src.includes('aria-modal="true"')) {
    errors.push(`[Modal] ${r} is missing aria-modal="true"`);
  }
  if (!src.includes('aria-labelledby=') && !src.includes('aria-label=')) {
    errors.push(`[Modal] ${r} is missing aria-labelledby or aria-label`);
  }
}

// 5. CSS performance guards (.agents/rules/performance-and-telemetry.md)
const stylesPath = path.join(ROOT, 'web/src/styles.css');
if (fs.existsSync(stylesPath)) {
  const css = read(stylesPath);
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  if (/:has\(\s*\.modal-backdrop\s*\)/.test(stripped)) {
    errors.push('[CSSPerf] web/src/styles.css must not use :has(.modal-backdrop)');
  }
  for (const m of stripped.matchAll(/\.modal-backdrop\s*\{([^}]*)\}/g)) {
    if (/backdrop-filter\s*:\s*blur/i.test(m[1])) {
      errors.push('[CSSPerf] .modal-backdrop must not use backdrop-filter: blur(...)');
    }
  }
}

// 6. Server fetch() timeout guard
const serverSrcDir = path.join(ROOT, 'server/src');
for (const file of walk(serverSrcDir, (p) => p.endsWith('.ts'))) {
  const src = read(file);
  const r = rel(file);
  for (const m of src.matchAll(/\bfetch\s*\(/g)) {
    const windowSlice = src.slice(Math.max(0, m.index - 40), m.index + 1600);
    if (!/AbortSignal|signal\s*:|withTimeout/i.test(windowSlice)) {
      const line = src.slice(0, m.index).split('\n').length;
      errors.push(`[FetchTimeout] ${r}:${line} calls fetch() without AbortSignal timeout`);
    }
  }
}

// 7. TypeScript strict unused locals & parameters across all workspaces
const tscChecks = [
  ['sdk', 'npx --prefix packages/boards-sdk tsc -p packages/boards-sdk/tsconfig.build.json --noEmit --noUnusedLocals --noUnusedParameters'],
  ['server', 'npx --prefix server tsc -p server/tsconfig.json --noEmit --noUnusedLocals --noUnusedParameters'],
  ['web', 'npx --prefix web tsc -p web/tsconfig.app.json --noEmit --noUnusedLocals --noUnusedParameters'],
];

for (const [name, cmd] of tscChecks) {
  try {
    execSync(cmd, { cwd: ROOT, stdio: 'pipe', encoding: 'utf8' });
  } catch (err) {
    const out = `${err.stdout || ''}${err.stderr || ''}`.trim();
    errors.push(`[TypeScript:${name}] unused/type issues:\n${out}`);
  }
}

if (warnings.length) {
  console.warn(`Lint warnings (${warnings.length}):\n` + warnings.map((w) => `  - ${w}`).join('\n'));
}

if (errors.length) {
  console.error(`Lint failed with ${errors.length} issue(s):\n` + errors.map((e) => `  ✗ ${e}`).join('\n'));
  process.exit(1);
}

console.log('✓ Lemon Boards lint passed (architecture, modals, actor-select, CSS perf, fetch timeouts, tsc unused).');
