import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The campus speaks good English. When somebody is meant to speak Pidgin, their lines get their own file and it is named here. */
const PIDGIN_ALLOWED: string[] = [];
const PIDGIN = /\b(dey|wetin|abeg|oya|wahala|una|sabi|comot|waka|pikin|jare|joor|shey|wey|sef|oga|ehn|haba|chai|omo|jambite|steeze|(?:e|i|you|we|dem) don|no be|na so|make i|make we)\b/i;

const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (e.name === '__tests__' ? [] : files(join(dir, e.name))) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []);
/** what stands between quotes, without comments; "don't" is made one word so that it is not taken for the other "don" */
const strings = (src: string) => (src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\\'/g, '').match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g) ?? []);

describe('the language of the game', () => {
  it('is good English in every line, sign and message', () => {
    const src = join(__dirname, '..'), found: string[] = [];
    for (const f of files(src)) {
      if (PIDGIN_ALLOWED.some((a) => f.endsWith(a))) continue;
      for (const s of strings(readFileSync(f, 'utf8'))) if (PIDGIN.test(s)) found.push(`${f.slice(src.length + 1)}: ${s.slice(0, 120)}`);
    }
    expect(found).toEqual([]);
  });
});
