// @ts-ignore no @types/node in this project
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
// @ts-ignore no @types/node in this project
import { dirname } from 'node:path';
import type { Event } from '../../src/lib/events';

/** Writes `<file>.tmp` then renames it over `file`, so a crash never leaves a half-written file. Strings are written as-is. */
export function writeJsonAtomic(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
  renameSync(tmp, file);
}

/** Reads a JSON file, or returns `fallback` when it does not exist. */
export function readJson<T>(file: string, fallback: T): T {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : fallback;
}

/**
 * Writes the events file in the one-event-per-line layout, keeping any other top-level keys.
 * `updated` moves to `today` only when the written text differs from what is on disk. Returns true if written.
 */
export function saveEvents(file: string, doc: Record<string, unknown>, events: Event[], today: string): boolean {
  const { _note, events: _old, ...rest } = doc;
  const body = events.map((e) => `    ${JSON.stringify(e)}`).join(',\n');
  const render = (r: Record<string, unknown>) => {
    const lines = [`  "_note": ${JSON.stringify(_note)}`, ...Object.entries(r).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`)];
    return `{\n${lines.join(',\n')},\n  "events": [\n${body}\n  ]\n}\n`;
  };
  const current = readFileSync(file, 'utf8');
  let out = render(rest);
  if (out === current) return false;
  out = render({ ...rest, updated: today });
  if (out === current) return false;
  writeJsonAtomic(file, out);
  return true;
}
