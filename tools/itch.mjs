// itch.io HTML5 paketi: dist/itch.zip (kökte index.html). Kullanım: npm run itch
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const OUT = 'dist/itch', THREE = 'node_modules/three/';
rmSync('dist', { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
// shortcut: three eklentileri elle listeli; src yeni bir addon import ederse buraya ekle
for (const path of ['index.html', 'logo.png', 'src', 'sounds', 'models', 'fonts',
  ...['LICENSE', 'build/three.module.js', 'build/three.core.js', 'examples/jsm/loaders/GLTFLoader.js',
    'examples/jsm/utils/BufferGeometryUtils.js', 'examples/jsm/utils/SkeletonUtils.js'].map((f) => THREE + f)])
  cpSync(path, `${OUT}/${path}`, { recursive: true, filter: (f) => !f.endsWith('.test.js') });
execFileSync('zip', ['-qr9', '../itch.zip', '.'], { cwd: OUT });
console.log('dist/itch.zip hazır');
