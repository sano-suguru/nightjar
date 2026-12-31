const { contextBridge, ipcRenderer: i } = require("electron");
contextBridge.exposeInMainWorld("desk", {
  save: (t) => i.send("save", t),
  load: () => i.sendSync("load"),
  achieve: (id) => i.send("achieve", id),
  quit: () => i.send("quit"),
  full: () => i.send("full"),
  isFull: () => i.sendSync("isfull"),
});
