import { describe, expect, it } from 'vitest';

/** The campus speaks good English. When somebody is meant to speak Pidgin, their lines get their own file and it is named here. */
const PIDGIN_ALLOWED: string[] = [];
const PIDGIN = /\b(dey|wetin|abeg|oya|wahala|una|sabi|comot|waka|pikin|jare|joor|shey|wey|sef|oga|ehn|haba|chai|omo|jambite|steeze|(?:e|i|you|we|dem) don|no be|na so|make i|make we)\b/i;

const FILES = import.meta.glob('../**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
/** what stands between quotes, without comments; "don't" is made one word so that it is not taken for the other "don" */
const strings = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\\'/g, '').match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g) ?? [];

describe('the language of the game', () => {
  it('is good English in every line, sign and message', () => {
    const names = Object.keys(FILES).filter((f) => !f.includes('.test.') && !PIDGIN_ALLOWED.some((a) => f.endsWith(a)));
    expect(names.length).toBeGreaterThan(80);
    expect(names.flatMap((f) => strings(FILES[f]).filter((s) => PIDGIN.test(s)).map((s) => `${f}: ${s.slice(0, 120)}`))).toEqual([]);
  });
});
