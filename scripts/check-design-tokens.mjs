#!/usr/bin/env node
/**
 * Design-system guard. Fails when component styles go around the tokens in src/styles/.
 *   npm run lint:design
 *
 * Checks (component .scss files and the `styles: [`...`]` blocks of components):
 *  - no hard-coded hex colors (use a --color-* / --text-* / --bg-* / --border-* / --status-* token)
 *  - no hard-coded rem/px font-size (use a --font-size-* token)
 *  - breakpoints only from the approved scale (see DESIGN_SYSTEM.md)
 * Print templates (the HTML written to the print window) are separate documents and are not checked.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = 'src/app';
const BREAKPOINTS = new Set(['600', '720', '959', '960', '1100']); // max-width values (min-width: 960 pairs with max-width: 959)
const problems = [];

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    statSync(p).isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}

function check(file, css, lineOffset = 0) {
  const lines = css.split('\n');
  lines.forEach((line, i) => {
    const at = `${file}:${i + 1 + lineOffset}`;
    const code = line.replace(/\/\*.*?\*\//g, '');
    for (const m of code.matchAll(/(?<![\w&-])#[0-9a-fA-F]{3,8}\b/g)) problems.push(`${at}  hard-coded color ${m[0]}`);
    for (const m of code.matchAll(/font-size:\s*[0-9.]+(rem|px|em)/g)) problems.push(`${at}  hard-coded ${m[0]} (use var(--font-size-*))`);
    for (const m of code.matchAll(/@media[^{]*max-width:\s*(\d+)px/g)) {
      if (!BREAKPOINTS.has(m[1])) problems.push(`${at}  off-scale breakpoint ${m[1]}px`);
    }
  });
}

for (const file of walk(ROOT)) {
  if (file.endsWith('.scss')) check(file, readFileSync(file, 'utf8'));
  else if (file.endsWith('.ts') && !file.endsWith('.spec.ts')) {
    const src = readFileSync(file, 'utf8');
    for (const m of src.matchAll(/styles:\s*\[\s*`([\s\S]*?)`\s*\]/g)) {
      const before = src.slice(0, m.index).split('\n').length - 1;
      check(file, m[1], before);
    }
  }
}

if (problems.length) {
  console.error(`Design-token check failed (${problems.length}):\n` + problems.map((p) => '  ' + p).join('\n'));
  process.exit(1);
}
console.log('Design-token check passed.');
