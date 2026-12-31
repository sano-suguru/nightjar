// PC版の組み立て: node build.mjs
import fs from 'fs'; import path from 'path'; import { execFileSync as run } from 'child_process'; import * as R from 'resedit'; import { fileURLToPath } from 'url';
const D = path.dirname(fileURLToPath(import.meta.url)), K = path.join(D, '../kai'), web = path.join(D, 'app/web'), cp = (a, b) => fs.cpSync(a, b, { recursive: true });
fs.rmSync(web, { recursive: true, force: true }); fs.mkdirSync(web + '/fonts', { recursive: true }); cp(K + '/js', web + '/js'); cp(K + '/snd', web + '/snd'); cp(K + '/CREDITS.txt', web + '/CREDITS.txt');
let css = ''; for (const [n, ws] of [['dela-gothic-one', [400]], ['zen-kaku-gothic-new', [500, 700]], ['saira-condensed', [500, 600]], ['noto-serif-tc', [900]]]) {
  const b = path.join(D, 'node_modules/@fontsource', n); cp(b + '/LICENSE', `${web}/fonts/${n}-LICENSE.txt`);
  for (const w of ws) css += fs.readFileSync(`${b}/${w}.css`, 'utf8').replace(/,\s*url\([^)]*\.woff\)\s*format\('woff'\)/g, '').replace(/url\(\.\/files\/([^)]+)\)/g, (_, f) => { fs.copyFileSync(`${b}/files/${f}`, `${web}/fonts/${f}`); return `url(./${f})`; });
}
fs.writeFileSync(web + '/fonts/fonts.css', css);
const html = fs.readFileSync(K + '/index.html', 'utf8').replace(/<link rel="stylesheet" href="https:\/\/fonts[^>]*>/, '<link rel="stylesheet" href="./fonts/fonts.css">'); if (/https?:\/\/(?!www\.w3)/.test(html)) console.warn('外への参照が残っています'); fs.writeFileSync(web + '/index.html', html);
for (const demo of [false, true]) for (const [p, exe] of [['win32-x64', 'electron.exe'], ['linux-x64', 'electron']]) {
  const o = path.join(D, 'out', (demo ? 'NightjarDemo' : 'Nightjar') + (p === 'win32-x64' ? '-Windows' : '-Linux')); fs.rmSync(o, { recursive: true, force: true }); fs.mkdirSync(o, { recursive: true }); run('unzip', ['-q', path.join(D, `e-${p}.zip`), '-d', o]); fs.rmSync(o + '/resources/default_app.asar', { force: true });
  for (const f of fs.readdirSync(o + '/locales')) if (!/^(ja|en-US|zh-CN|zh-TW)\.pak$/.test(f)) fs.rmSync(`${o}/locales/${f}`);
  cp(D + '/app', o + '/resources/app'); if (demo) { const h = o + '/resources/app/web/index.html'; fs.writeFileSync(o + '/resources/app/demo', '1'); fs.writeFileSync(h, fs.readFileSync(h, 'utf8').replace(/<html([^>]*)>/, '<html$1 data-demo>')); } const to = o + '/' + (p === 'win32-x64' ? 'Nightjar.exe' : 'nightjar'); fs.renameSync(o + '/' + exe, to);
  if (p === 'win32-x64') { const x = R.NtExecutable.from(fs.readFileSync(to), { ignoreCert: true }), r = R.NtExecutableResource.from(x), ic = R.Data.IconFile.from(fs.readFileSync(D + '/icon.ico')); R.Resource.IconGroupEntry.replaceIconsForResource(r.entries, 1, 1033, ic.icons.map(i => i.data)); const v = R.Resource.VersionInfo.fromEntries(r.entries)[0]; const l = v.getAllLanguagesForStringValues()[0]; v.setStringValues(l, { ProductName: 'Nightjar', FileDescription: 'Nightjar', CompanyName: '', LegalCopyright: '', OriginalFilename: 'Nightjar.exe', InternalName: 'Nightjar' }); v.setFileVersion(0, 9, 0, 0); v.setProductVersion(0, 9, 0, 0); v.outputToResourceEntries(r.entries); r.outputResource(x); fs.writeFileSync(to, Buffer.from(x.generate())); }
}
