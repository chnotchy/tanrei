// A system's resolved DTCG documents, one per scheme, as `pnpm generate` writes them for design tools
// (design/tokens/ for the default system, design/tokens/<id>/ for another): scheme → document. The web build reads
// the default system's for its theme colors, and the showcase package's build each other system's.
import fs from 'node:fs';
import path from 'node:path';
import { CONFIG } from '@tanrei/tokens-build/config';

/** The documents in `dir`, by scheme. */
export function resolvedDocuments(dir, system) {
  const prefix = `${CONFIG.namespace}.`;
  const documents = Object.fromEntries(
    fs
      .readdirSync(dir)
      .filter((file) => file.startsWith(prefix) && file.endsWith('.tokens.json'))
      .sort()
      .map((file) => [file.slice(prefix.length, -'.tokens.json'.length), JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'))]),
  );
  if (!Object.keys(documents).length) throw new Error(`${dir}: no resolved ${prefix}<scheme>.tokens.json for system "${system}" — run pnpm generate`);
  return documents;
}
