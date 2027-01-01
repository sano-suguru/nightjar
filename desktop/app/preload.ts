import { contextBridge, ipcRenderer } from "electron";

import type { Desktop } from "../../src/platform/desktop";

let fullscreen = true;
ipcRenderer.on("fullscreen", (_event, full: boolean) => {
  fullscreen = full;
  document.dispatchEvent(new Event("fullscreenchange"));
});
contextBridge.exposeInMainWorld("desk", {
  async save(text, backup) {
    await ipcRenderer.invoke("save", text, backup);
  },
  load: () => {
    const files: ReturnType<Desktop["load"]> | null = ipcRenderer.sendSync("load");
    if (!files) throw new Error("Cannot load saves");
    return files;
  },
  achieve: (id) => ipcRenderer.send("achieve", id),
  quit: () => ipcRenderer.send("quit"),
  full: () => ipcRenderer.send("full"),
  isFull: () => fullscreen,
} satisfies Desktop);
