import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { extract } from "@electron-internal/extract-zip";
import { downloadArtifact } from "@electron/get";
import checksums from "electron/checksums.json" with { type: "json" };
import electron from "electron/package.json" with { type: "json" };
import { Data, NtExecutable, NtExecutableResource, Resource } from "resedit";

import game from "./app/package.json" with { type: "json" };
import { archive } from "./archive.ts";

const app = path.join(import.meta.dirname, "app");
const web = path.join(app, "web");
const out = path.join(import.meta.dirname, "out");
const { version } = game;
type Platform = "linux" | "win32";
const copy = (source: string, target: string) =>
  fs.cpSync(source, target, { recursive: true, mode: fs.constants.COPYFILE_FICLONE });

function windowsResources(file: string) {
  const exe = NtExecutable.from(fs.readFileSync(file), { ignoreCert: true });
  const resources = NtExecutableResource.from(exe);
  const icons = Data.IconFile.from(fs.readFileSync(new URL("./icon.ico", import.meta.url)));
  Resource.IconGroupEntry.replaceIconsForResource(
    resources.entries,
    1,
    1033,
    icons.icons.map((icon) => icon.data),
  );
  const [info] = Resource.VersionInfo.fromEntries(resources.entries);
  assert(info, "Windows のバージョン情報がありません");
  const [lang] = info.getAllLanguagesForStringValues();
  assert(lang, "Windows の言語情報がありません");
  info.setStringValues(lang, {
    ProductName: "Nightjar",
    FileDescription: "Nightjar",
    CompanyName: "",
    LegalCopyright: "",
    OriginalFilename: "Nightjar.exe",
    InternalName: "Nightjar",
  });
  info.setFileVersion(version);
  info.setProductVersion(version);
  info.outputToResourceEntries(resources.entries);
  resources.outputResource(exe);
  fs.writeFileSync(file, Buffer.from(exe.generate()));
}

function copySteam(target: string, platform: Platform) {
  const id = path.join(app, "steam_appid.txt");
  if (!fs.existsSync(id)) return;
  assert.match(fs.readFileSync(id, "utf8").trim(), /^[1-9]\d*$/, "Steam App ID を確認してください");
  fs.copyFileSync(id, path.join(target, "steam_appid.txt"));
  const steam = "node_modules/steamworks.js";
  const source = fs.realpathSync(path.join(app, steam));
  const dir = platform === "linux" ? "dist/linux64" : "dist/win64";
  for (const name of ["index.js", "package.json", "LICENSE", dir]) {
    copy(path.join(source, name), path.join(target, steam, name));
  }
}

async function prepare(target: string, platform: Platform) {
  const zip = await downloadArtifact({
    version: electron.version,
    artifactName: "electron",
    arch: "x64",
    platform,
    checksums,
  });
  await extract(zip, { dir: target });
  fs.unlinkSync(path.join(target, "resources/default_app.asar"));
  for (const file of fs.readdirSync(path.join(target, "locales"))) {
    if (!/^(ja|en-US|zh-CN|zh-TW)\.pak$/.test(file))
      fs.unlinkSync(path.join(target, "locales", file));
  }
  if (platform === "win32") {
    const file = path.join(target, "Nightjar.exe");
    fs.renameSync(path.join(target, "electron.exe"), file);
    windowsResources(file);
  } else {
    fs.renameSync(path.join(target, "electron"), path.join(target, "nightjar"));
  }

  const resources = path.join(target, "resources/app");
  for (const file of ["dist", "package.json", "web"])
    copy(path.join(app, file), path.join(resources, file));
  copySteam(resources, platform);
}

function markDemo(directory: string) {
  const file = path.join(directory, "index.html");
  const html = fs.readFileSync(file, "utf8");
  const demo = html.replace(/<html(?=[\s>])/, "<html data-demo");
  assert.notEqual(demo, html, "体験版の HTML を確認してください");
  fs.writeFileSync(file, demo);
}

assert.match(version, /^\d+\.\d+\.\d+$/);
fs.accessSync(path.join(web, "index.html"));
fs.mkdirSync(out, { recursive: true });
using staging = fs.mkdtempDisposableSync(path.join(out, ".build-"));
const release = path.join(staging.path, "release");
fs.mkdirSync(release);
const demoWeb = path.join(staging.path, "demo");
copy(web, demoWeb);
markDemo(demoWeb);

const packages: [directory: string, file: string, prefix?: string][] = [
  [web, `Nightjar-${version}-Web.zip`],
  [demoWeb, `NightjarDemo-${version}-Web.zip`],
];
const outputs: string[] = [];
for (const [os, platform] of [
  ["Linux", "linux"],
  ["Windows", "win32"],
] as const) {
  const full = path.join(staging.path, `Nightjar-${os}`);
  await prepare(full, platform);
  const demo = path.join(staging.path, `NightjarDemo-${os}`);
  copy(full, demo);
  fs.writeFileSync(path.join(demo, "resources/app/demo"), "1");
  fs.copyFileSync(
    path.join(demoWeb, "index.html"),
    path.join(demo, "resources/app/web/index.html"),
  );
  for (const [name, directory] of [
    ["Nightjar", full],
    ["NightjarDemo", demo],
  ] as const) {
    packages.push([directory, `${name}-${version}-${os}-x64.zip`, `${name}-${os}/`]);
    outputs.push(directory);
  }
}
const sums = await Promise.all(
  packages.map(([directory, file, prefix]) => {
    console.log(file);
    return archive(directory, path.join(release, file), prefix);
  }),
);
fs.writeFileSync(path.join(release, "SHA256SUMS"), sums.join(""));
for (const directory of [...outputs, release]) {
  const dest = path.join(out, path.basename(directory));
  fs.rmSync(dest, { recursive: true, force: true });
  fs.renameSync(directory, dest);
}
