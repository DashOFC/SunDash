const { contextBridge, ipcRenderer } = require("electron");

try {
  document.documentElement.classList.add("desktop-app");
} catch (_) {}

contextBridge.exposeInMainWorld("SunDashDesktop", {
  checkForUpdates: () => ipcRenderer.invoke("sundash:check-for-updates"),
  openAmongUs: () => ipcRenderer.invoke("sundash:open-among-us"),
  onUpdateStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("sundash:update-status", listener);
    return () => ipcRenderer.removeListener("sundash:update-status", listener);
  }
});
