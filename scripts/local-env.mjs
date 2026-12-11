import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
const source = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
const replacements = new Map();
const local = source.replace(/replace_with_\w+/g, (key) => {
  if (!replacements.has(key))
    replacements.set(key, randomBytes(key.endsWith('access_key') ? 10 : 32).toString('hex'));
  return replacements.get(key);
});
writeFileSync(new URL('../.env', import.meta.url), local, { flag: 'wx', mode: 0o600 });
