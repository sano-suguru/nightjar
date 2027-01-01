import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  app,
  BrowserWindow,
  Menu,
  net,
  protocol,
  session,
  type IpcMainEvent,
  type IpcMainInvokeEvent,
} from "electron";

import { saveFiles } from "./saves";

const root = app.getAppPath();
const demo = fs.existsSync(path.join(root, "demo"));
const name = demo ? "NightjarDemo" : "Nightjar";
const data = app.commandLine.getSwitchValue("user-data-dir") || app.getPath("appData");
const profile = path.resolve(data, name);
const settings = path.join(profile, "window.json");
const entry = "game://app/index.html";
const policy = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

app.setName(name);
app.setPath("userData", profile);
app.commandLine.appendSwitch("disable-component-update");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("force_high_performance_gpu");
protocol.registerSchemesAsPrivileged([
  {
    scheme: "game",
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true },
  },
]);

function serveGame() {
  const web = path.join(root, "web");
  const assets = new Map<string, string>();
  for (const item of fs.readdirSync(web, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const file = path.join(item.parentPath, item.name);
    const key = path.relative(web, file).split(path.sep).map(encodeURIComponent).join("/");
    assets.set(`game://app/${key}`, pathToFileURL(file).href);
  }

  protocol.handle("game", async ({ url, method }) => {
    const file = assets.get(url);
    if (method !== "GET" || !file) return new Response(null, { status: 404 });
    const response = await net.fetch(file);
    if (url !== entry) return response;
    const headers = new Headers(response.headers);
    headers.set("Content-Security-Policy", policy);
    return new Response(response.body, { status: response.status, headers });
  });
}

async function connectSteam() {
  const file = path.join(root, "steam_appid.txt");
  if (!fs.existsSync(file)) return null;
  try {
    const id = Number(fs.readFileSync(file, "utf8").trim());
    if (Number.isSafeInteger(id) && id > 0) {
      const steam = await import("steamworks.js");
      return steam.init(id);
    }
  } catch (error) {
    console.error("Steam に接続できません", error);
  }
  return null;
}

function initialFullscreen() {
  try {
    const saved: unknown = JSON.parse(fs.readFileSync(settings, "utf8"));
    return !(saved && typeof saved === "object" && "full" in saved && saved.full === false);
  } catch {
    return true;
  }
}

async function bindWindow(win: BrowserWindow) {
  const files = saveFiles(data, demo);
  const steam = await connectSteam();
  const { webContents } = win;
  const { ipc } = webContents;
  const trusted = ({ senderFrame }: IpcMainEvent | IpcMainInvokeEvent) =>
    senderFrame === webContents.mainFrame && senderFrame?.url === entry;

  ipc.handle("save", (event, text: unknown, backup: unknown) => {
    if (!trusted(event)) throw new Error("保存元を確認できません");
    return files.save(text, backup);
  });
  ipc.on("load", (event) => {
    try {
      event.returnValue = trusted(event) ? files.load() : null;
    } catch (error) {
      console.error("読み込めません", error);
      event.returnValue = null;
    }
  });
  ipc.on("achieve", (event, id: unknown) => {
    if (!trusted(event) || typeof id !== "string" || !/^NJ_[A-Z]{1,16}$/.test(id)) return;
    try {
      steam?.achievement.activate(id);
    } catch (error) {
      console.error("実績を送れません", error);
    }
  });
  ipc.on("quit", (event) => {
    if (trusted(event)) app.quit();
  });
  webContents.on("did-finish-load", () => webContents.send("fullscreen", win.isFullScreen()));
  ipc.on("full", (event) => {
    if (trusted(event)) win.setFullScreen(!win.isFullScreen());
  });
  function remember(full: boolean) {
    try {
      fs.mkdirSync(profile, { recursive: true });
      fs.writeFileSync(settings, JSON.stringify({ full }));
    } catch (error) {
      console.error("ウィンドウ設定を保存できません", error);
    }
    if (!webContents.isDestroyed()) webContents.send("fullscreen", full);
  }
  win.on("enter-full-screen", () => remember(true));
  win.on("leave-full-screen", () => remember(false));
  webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && (input.key === "F11" || (input.alt && input.key === "Enter"))) {
      event.preventDefault();
      if (!input.isAutoRepeat) win.setFullScreen(!win.isFullScreen());
    }
  });
  webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  webContents.on("will-navigate", (event) => event.preventDefault());
  webContents.on("page-title-updated", (event) => event.preventDefault());
  app.on("second-instance", () => {
    if (win.isMinimized()) win.restore();
    win.focus();
  });
}

async function start() {
  serveGame();
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, respond) =>
    respond(false),
  );
  Menu.setApplicationMenu(null);
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 800,
    minHeight: 500,
    fullscreen: initialFullscreen(),
    backgroundColor: "#131417",
    title: "ナイトジャー",
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });
  await bindWindow(win);
  await win.loadURL(entry);
}
if (app.requestSingleInstanceLock()) {
  app.on("window-all-closed", () => app.quit());
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      console.error("ゲームの起動に失敗しました", error);
      app.exit(1);
    });
} else app.quit();
