// PC版の枠。中身は web/ のゲームそのもの。通信はしない
const { session, app, BrowserWindow, protocol, net, ipcMain, Menu } = require("electron"),
  path = require("path"),
  fs = require("fs"),
  { pathToFileURL } = require("url");
const demo = fs.existsSync(path.join(__dirname, "demo")),
  home = demo ? "NightjarDemo" : "Nightjar";
app.setName(home);
app.setPath("userData", path.join(app.getPath("appData"), home));
if (!app.requestSingleInstanceLock()) app.quit();
protocol.registerSchemesAsPrivileged([
  {
    scheme: "game",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);
app.commandLine.appendSwitch("disable-component-update");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("force_high_performance_gpu");
const root = path.join(__dirname, "web"),
  dir = path.join(app.getPath("userData"), "save"),
  file = path.join(dir, "save.json"),
  view = path.join(app.getPath("userData"), "window.json");
// 書きかけで電源が落ちても壊れないよう、別名で書いてから置き換える。一つ前も残す
ipcMain.on("save", (_e, text) => {
  try {
    if (typeof text !== "string" || text.length > 1e6) return;
    JSON.parse(text);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file + ".tmp", text);
    if (fs.existsSync(file)) fs.copyFileSync(file, file + ".bak");
    fs.renameSync(file + ".tmp", file);
  } catch (e) {
    console.error("保存できません", e.message);
  }
});
ipcMain.on("load", (e) => {
  e.returnValue = null;
  for (const f of [
    file,
    file + ".bak",
    ...(demo ? [] : [path.join(app.getPath("appData"), "NightjarDemo", "save", "save.json")]),
  ])
    try {
      const t = fs.readFileSync(f, "utf8");
      JSON.parse(t);
      e.returnValue = t;
      return;
    } catch {
      /* 次の控えへ */
    }
});
// Steam の実績。steam_appid.txt と steamworks.js が入っている時だけ動く。無ければ何もしない
let steam = null;
try {
  const id = Number(fs.readFileSync(path.join(__dirname, "steam_appid.txt"), "utf8").trim());
  if (id > 0) steam = require("steamworks.js").init(id);
} catch {
  steam = null;
}
ipcMain.on("achieve", (_e, id) => {
  try {
    if (/^NJ_[A-Z]{1,16}$/.test(id)) steam?.achievement.activate(id);
  } catch (e) {
    console.error("実績を送れません", e.message);
  }
});
ipcMain.on("quit", () => app.quit());
app
  .whenReady()
  .then(async () => {
    protocol.handle("game", (q) => {
      const p = path.normalize(path.join(root, decodeURIComponent(new URL(q.url).pathname)));
      if (!p.startsWith(root + path.sep)) return new Response("", { status: 404 });
      return net.fetch(pathToFileURL(p).toString());
    });
    {
      const s = session.defaultSession;
      s.setSpellCheckerEnabled(false);
      s.setSpellCheckerLanguages([]);
    }
    Menu.setApplicationMenu(null);
    let v = { full: true };
    try {
      v = { ...v, ...JSON.parse(fs.readFileSync(view, "utf8")) };
    } catch {
      /* 初回 */
    }
    const w = new BrowserWindow({
      width: 1280,
      height: 720,
      minWidth: 800,
      minHeight: 500,
      fullscreen: v.full,
      backgroundColor: "#131417",
      title: "ナイトジャー",
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "preload.js"),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        backgroundThrottling: true,
        spellcheck: false,
      },
    });
    const keep = (full) => {
      try {
        fs.mkdirSync(path.dirname(view), { recursive: true });
        fs.writeFileSync(view, JSON.stringify({ full }));
      } catch {
        /* 覚えられなくても遊べる */
      }
    };
    ipcMain.on("full", () => {
      const f = !w.isFullScreen();
      w.setFullScreen(f);
      keep(f);
    });
    ipcMain.on("isfull", (e) => {
      e.returnValue = w.isFullScreen();
    });
    w.webContents.on("before-input-event", (e, i) => {
      if (i.type === "keyDown" && (i.key === "F11" || (i.alt && i.key === "Enter"))) {
        e.preventDefault();
        const f = !w.isFullScreen();
        w.setFullScreen(f);
        keep(f);
      }
    });
    w.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    w.webContents.on("will-navigate", (e) => e.preventDefault());
    w.webContents.on("page-title-updated", (e) => e.preventDefault());
    app.on("second-instance", () => {
      if (w.isMinimized()) w.restore();
      w.focus();
    });
    await w.loadURL("game://app/index.html");
  })
  .catch((error) => {
    console.error("ゲームの起動に失敗しました", error);
    app.exit(1);
  });
app.on("window-all-closed", () => app.quit());
