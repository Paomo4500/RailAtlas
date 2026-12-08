import { readFile, mkdir, writeFile, copyFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { zipSync } from 'fflate';
import { NATIVE_VERSION } from '../mobile/update-policy.mjs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = name => readFile(path.join(root, name), 'utf8');
const app = await read('app.js');
const inputs = ['dist/index.html', 'package-lock.json', ...((await readdir(path.join(root, 'mobile'))).filter(n => /\.(js|mjs|css)$/.test(n)).sort().map(n => 'mobile/' + n))];
const digest = createHash('sha256');
for (const input of inputs) digest.update(input).update(await read(input));
const version = digest.digest('hex');
let html = await read('dist/index.html');
const script = `<script>\n${app}\n</script>`;
if (html.split(script).length !== 2) throw new Error('Web bundle differs from app.js; rebuild before preparing iOS.');
html = html.replace(script, '<script src="native.js"></script>');
html = html.replace('width=device-width, initial-scale=1', 'width=device-width, initial-scale=1, viewport-fit=cover');
html = html.replace('</head>', `<style>${await read('mobile/native.css')}</style></head>`);
const output = path.join(root, 'mobile/www');
await mkdir(output, { recursive: true });
// Only the native compilation uses the storage adapter. Web artifacts stay unchanged.
await build({
  entryPoints: [path.join(root, 'mobile/main.js')], bundle: true, format: 'iife', target: 'safari15',
  outfile: path.join(output, 'native.js'), define: { localStorage: 'window.RAStorage', __RA_RELEASE__: JSON.stringify(version) },
  plugins: [{ name: 'native-copy', setup(builder) {
    builder.onLoad({ filter: /[/\\]app\.js$/ }, () => ({
      contents: app.replace('保存在当前浏览器中。', '已保存在此设备。'), loader: 'js',
    }));
  } }],
});
await writeFile(path.join(output, 'index.html'), html);
for (const name of ['data.json', 'manifest.json']) await copyFile(path.join(root, 'dist', name), path.join(output, name));
const files = {};
for (const name of ['index.html', 'native.js', 'data.json', 'manifest.json']) {
  files[name] = [new Uint8Array(await readFile(path.join(output, name))), { mtime: new Date('2020-01-01T00:00:00Z') }];
}
const zip = zipSync(files, { level: 6 });
const sha256 = createHash('sha256').update(zip).digest('hex');
const updates = path.join(root, 'dist/updates');
await mkdir(updates, { recursive: true });
await writeFile(path.join(updates, sha256 + '.zip'), zip);
const release = { schemaVersion: 1, nativeVersion: NATIVE_VERSION, version, sha256, bytes: zip.length, url: `/updates/${sha256}.zip` };
await writeFile(path.join(updates, 'latest.json'), JSON.stringify(release, null, 2) + '\n');
console.log('iOS assets ready: shared database + native storage + local Web UI');
