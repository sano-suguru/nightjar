const { contextBridge, ipcRenderer: i } = require("electron");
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
  isFull: () => i.sendSync("isfull"),
});
