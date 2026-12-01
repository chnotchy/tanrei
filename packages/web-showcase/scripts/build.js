// Writes dist/: every shipped system but the default, on the web — the systems a product of the default system never
// installs (@tanrei/web holds the default's). It runs after @tanrei/web's build (a dependency: turbo's `^build`), whose
// package it reads by name and whose scripts it shares (packages/web/scripts/):
//
//   dist/systems/<id>.css                  the system's tokens, scoped to [data-tanrei-system="<id>"] (src/generated/,
//                                          which `pnpm generate` writes; the root, `core`, among them, to compare)
//   dist/systems/<id>.<sheet>.css          a conditioned stylesheet written again for a system that moves a width its
//                                          condition is written from (none where the default's conditions hold)
//   dist/systems/<id>.components.json      the system's components manifest (tokens/generated/<id>/components.json)
//   dist/systems/<id>.theme-color.json     the surface of each scheme, for `themeColorMeta()`
//   dist/<id>.js, .d.ts                    `@tanrei/web-showcase/<id>`: registers what the system ships
//   dist/custom-elements/<id>.json         custom-elements.json without the modules of what the system does not ship
//
// It runs after scripts/clean.js has emptied dist/ (`pnpm build`), so nothing it writes clears an earlier build's.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { themeColors } from '@tanrei/tokens-build/emit/resolved';
import { declarations, resolved, tokensIn, writeConditions } from '../../web/scripts/conditions.js';
import { DEFAULT_SYSTEM, readManifests, showcaseEntryFiles, systemElements } from '../../web/scripts/entries.js';
import { resolvedDocuments } from '../../web/scripts/resolved-documents.js';

const PACKAGE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(PACKAGE, '../..');
const require = createRequire(import.meta.url);
const web = JSON.parse(fs.readFileSync(path.join(PACKAGE, '../web/package.json'), 'utf8')).name;
/** A file of the installed @tanrei/web, by the path its package exports. */
const fromWeb = (subpath) => fs.readFileSync(require.resolve(`${web}/${subpath}`), 'utf8');
const dist = (...parts) => path.join(PACKAGE, 'dist', ...parts);

const shipped = readManifests(REPO);
const presets = [...shipped.manifests.keys()].filter((id) => id !== DEFAULT_SYSTEM);
const sheets = path.join(PACKAGE, 'src/generated/systems');
fs.mkdirSync(dist('systems'), { recursive: true });

// The systems' tokens, as generated.
fs.cpSync(sheets, dist('systems'), { recursive: true });
// A system that moves a width a condition is written from gets that stylesheet written for it: the sources of the
// conditioned stylesheets are what @tanrei/web's build leaves in its build/conditioned/, and each one's widths are
// resolved over the default system's tokens, then the system's.
const conditioned = path.join(PACKAGE, '../web/build/conditioned');
if (!fs.existsSync(conditioned)) throw new Error(`${path.relative(REPO, conditioned)} does not exist: build ${web} first`);
const defaultTokens = declarations(fromWeb('tokens.css'));
const written = [];
for (const system of fs.readdirSync(sheets).filter((file) => file.endsWith('.css')).sort()) {
  const values = declarations(fs.readFileSync(path.join(sheets, system), 'utf8'), defaultTokens);
  for (const file of fs.readdirSync(conditioned).filter((each) => each.endsWith('.css')).sort()) {
    const source = fs.readFileSync(path.join(conditioned, file), 'utf8');
    if (tokensIn(source).every((id) => resolved(id, values) === resolved(id, defaultTokens))) continue;
    const name = `${system.replace(/\.css$/, '')}.${file}`;
    fs.writeFileSync(dist('systems', name), writeConditions(source, values));
    written.push(`dist/systems/${name}`);
  }
}
// Each preset's components manifest and theme colors (from design/tokens/<id>/, the resolved DTCG of design tools).
for (const id of presets) {
  fs.copyFileSync(path.join(REPO, 'tokens/generated', id, 'components.json'), dist('systems', `${id}.components.json`));
  fs.writeFileSync(dist('systems', `${id}.theme-color.json`), `${JSON.stringify(themeColors(resolvedDocuments(path.join(REPO, 'design/tokens', id), id)), null, 2)}\n`);
}
// Each preset's entry, and its elements' manifest.
for (const [file, text] of Object.entries(showcaseEntryFiles(shipped))) fs.writeFileSync(dist(file), text);
fs.mkdirSync(dist('custom-elements'), { recursive: true });
const elements = JSON.parse(fromWeb('custom-elements.json'));
for (const id of presets) fs.writeFileSync(dist('custom-elements', `${id}.json`), JSON.stringify(systemElements(elements, shipped.manifests.get(id), shipped.catalog)));

console.log(`✔ web-showcase: ${presets.map((id) => `dist/${id}.js`).join(', ')}, dist/systems/*.css, dist/systems/<id>.components.json, dist/systems/<id>.theme-color.json, dist/custom-elements/<id>.json${written.map((file) => `, ${file}`).join('')}`);
