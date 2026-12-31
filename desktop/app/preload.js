const { contextBridge, ipcRenderer: i } = require("electron");
let fullscreen = true;
i.on("fullscreen", (_event, full) => {
  fullscreen = full;
  document.dispatchEvent(new Event("fullscreenchange"));
});
contextBridge.exposeInMainWorld("desk", {
  save: (text, backup) => i.invoke("save", text, backup),
  load: () => {
    const files = i.sendSync("load");
    if (!files) throw new Error("Cannot load saves");
    return files;
  },
  achieve: (id) => i.send("achieve", id),
  quit: () => i.send("quit"),
  full: () => i.send("full"),
  isFull: () => fullscreen,
});
