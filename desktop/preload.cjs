const { contextBridge, ipcRenderer } = require("electron");

try {
  document.documentElement.classList.add("desktop-app");
} catch (_) {}

contextBridge.exposeInMainWorld("SunDashDesktop", {
  checkForUpdates: () => ipcRenderer.invoke("sundash:check-for-updates"),
  getGameInstallInfo: () => ipcRenderer.invoke("sundash:get-game-install-info"),
  getPreferredGame: () => ipcRenderer.invoke("sundash:get-preferred-game"),
  setPreferredGame: (source) => ipcRenderer.invoke("sundash:set-preferred-game", source),
  getLoaderStatus: () => ipcRenderer.invoke("sundash:get-loader-status"),
  getBepInExDownloadStatus: () => ipcRenderer.invoke("sundash:get-bepinex-download-status"),
  onBepInExDownloadStatus: (callback) => { if (typeof callback !== "function") return () => {}; const listener = (_event, payload) => callback(payload); ipcRenderer.on("sundash:bepinex-download-status", listener); return () => ipcRenderer.removeListener("sundash:bepinex-download-status", listener); },
  installBepInEx: () => ipcRenderer.invoke("sundash:install-bepinex"),
  openAmongUs: (selectedModsJson = "[]") => ipcRenderer.invoke("sundash:open-among-us", selectedModsJson),
  stopAmongUs: () => ipcRenderer.invoke("sundash:stop-among-us"),
  exportDiagnostics: () => ipcRenderer.invoke("sundash:export-diagnostics"),
  openInnerslothAccounts: () => ipcRenderer.invoke("sundash:open-innersloth-accounts"),
  onUpdateStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("sundash:update-status", listener);
    return () => ipcRenderer.removeListener("sundash:update-status", listener);
  }
});
