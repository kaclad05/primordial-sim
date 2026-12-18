import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = process.cwd();
const outDir = join(root, 'dist', 'ui');
mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: [join(root, 'src', 'ui', 'server.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  outfile: join(outDir, 'server.mjs'),
  banner: {
    js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);",
  },
});

cpSync(join(root, 'src', 'ui', 'public'), join(outDir, 'public'), { recursive: true });
console.log('Desktop bundle built in dist/ui/');
