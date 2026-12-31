import { execFileSync as run } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import * as R from "resedit";
const D = import.meta.dirname;
function copyApp(target) {
  const app = path.join(D, "app");
  fs.mkdirSync(target);
  for (const name of ["main.js", "preload.js", "saves.cjs", "package.json", "web"]) {
    fs.cpSync(path.join(app, name), path.join(target, name), { recursive: true });
  }
  const appId = path.join(app, "steam_appid.txt");
  if (fs.existsSync(appId)) {
    fs.copyFileSync(appId, path.join(target, "steam_appid.txt"));
    fs.cpSync(
      path.join(app, "node_modules/steamworks.js"),
      path.join(target, "node_modules/steamworks.js"),
      {
        recursive: true,
        dereference: true,
      },
    );
  }
}
for (const file of ["app/web/index.html", "e-win32-x64.zip", "e-linux-x64.zip"]) {
  fs.accessSync(path.join(D, file));
}
for (const demo of [false, true])
  for (const [p, exe] of [
    ["win32-x64", "electron.exe"],
    ["linux-x64", "electron"],
  ]) {
    const o = path.join(
      D,
      "out",
      (demo ? "NightjarDemo" : "Nightjar") + (p === "win32-x64" ? "-Windows" : "-Linux"),
    );
    fs.rmSync(o, { recursive: true, force: true });
    fs.mkdirSync(o, { recursive: true });
    run("unzip", ["-q", path.join(D, `e-${p}.zip`), "-d", o]);
    fs.rmSync(o + "/resources/default_app.asar", { force: true });
    for (const f of fs.readdirSync(o + "/locales"))
      if (!/^(ja|en-US|zh-CN|zh-TW)\.pak$/.test(f)) fs.rmSync(`${o}/locales/${f}`);
    copyApp(path.join(o, "resources/app"));
    if (demo) {
      const h = o + "/resources/app/web/index.html";
      fs.writeFileSync(o + "/resources/app/demo", "1");
      fs.writeFileSync(
        h,
        fs.readFileSync(h, "utf8").replace(/<html([^>]*)>/, "<html$1 data-demo>"),
      );
    }
    const to = o + "/" + (p === "win32-x64" ? "Nightjar.exe" : "nightjar");
    fs.renameSync(o + "/" + exe, to);
    if (p === "win32-x64") {
      const x = R.NtExecutable.from(fs.readFileSync(to), { ignoreCert: true }),
        r = R.NtExecutableResource.from(x),
        ic = R.Data.IconFile.from(fs.readFileSync(D + "/icon.ico"));
      R.Resource.IconGroupEntry.replaceIconsForResource(
        r.entries,
        1,
        1033,
        ic.icons.map((i) => i.data),
      );
      const v = R.Resource.VersionInfo.fromEntries(r.entries)[0];
      const l = v.getAllLanguagesForStringValues()[0];
      v.setStringValues(l, {
        ProductName: "Nightjar",
        FileDescription: "Nightjar",
        CompanyName: "",
        LegalCopyright: "",
        OriginalFilename: "Nightjar.exe",
        InternalName: "Nightjar",
      });
      v.setFileVersion(0, 9, 0, 0);
      v.setProductVersion(0, 9, 0, 0);
      v.outputToResourceEntries(r.entries);
      r.outputResource(x);
      fs.writeFileSync(to, Buffer.from(x.generate()));
    }
  }
