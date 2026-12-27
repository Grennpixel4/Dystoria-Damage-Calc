// Puts the original site (built by `node build` in the repo root) under /original.
import fs from 'node:fs';
import path from 'node:path';

const from = path.resolve(import.meta.dirname, '../../dist');
const to = path.resolve(import.meta.dirname, '../public/original');
if (!fs.existsSync(path.join(from, 'index.html'))) {
  throw new Error('The original site is not built yet: run `node build` in the repo root first.');
}
fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, {
  recursive: true,
  filter: (file) => !/\.(map|d\.ts)$/.test(file) && file !== path.join(from, 'calc', 'test'),
});
