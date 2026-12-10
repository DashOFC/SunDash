const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const { spawn, spawnSync } = require("node:child_process");
const { pipeline } = require("node:stream/promises");
const { Readable, Transform } = require("node:stream");
const extract = require("extract-zip");

const GAME_APP_ID = "945360";
const MOD_DOWNLOAD = "https://sundash.vercel.app/api/mod-download?id=";
const BEPINEX_PACKAGE_URL = "https://builds.bepinex.dev/projects/bepinex_be/793/BepInEx-Unity.IL2CPP-win-x64-6.0.0-be.793+dbc82f0.zip";
const MAX_MOD_BYTES = 100 * 1024 * 1024;
const MAX_LOADER_BYTES = 350 * 1024 * 1024;
const BUILTIN_CREDIT_PLUGINS = [
  { fileName: "SunDashFixedCredits.dll", url: "https://github.com/DashOFC/SunDash/releases/download/sundash-pc-credits/SunDashFixedCredits.dll" }
];

function safeJson(text, fallback) { try { return JSON.parse(text); } catch (_) { return fallback; } }
function exists(file) { try { return fs.statSync(file).isFile(); } catch (_) { return false; } }
function readText(file) { try { return fs.readFileSync(file, "utf8"); } catch (_) { return ""; } }
function findGameExe(root, hint) {
  if (!root) return null;
  const base = path.resolve(root);
  const candidates = [
    hint ? path.resolve(base, hint) : null,
    path.join(base, "Among Us.exe"),
    path.join(base, "AmongUs.exe"),
    path.join(base, "Content", "Among Us.exe"),
    path.join(base, "Content", "AmongUs.exe"),
    path.join(base, "Game", "Among Us.exe"),
    path.join(base, "Game", "AmongUs.exe")
  ].filter(Boolean);
  return candidates.find(file => {
    const relative = path.relative(base, path.resolve(file));
    return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative) && exists(file);
  }) || null;
}
function parseSteamLibraries(root) {
  const result = new Set([root]);
  const vdf = readText(path.join(root, "steamapps", "libraryfolders.vdf"));
  for (const match of vdf.matchAll(/"path"\s+"([^"]+)"/g)) result.add(match[1].replace(/\\\\/g, "\\"));
  return [...result];
}
function detectSteam() {
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const programFilesX86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";
  const roots = [path.join(programFilesX86, "Steam"), path.join(programFiles, "Steam"), path.join(process.env.LOCALAPPDATA || "", "Programs", "Steam")].filter(root => fs.existsSync(root));
  const libraries = new Set();
  for (const root of roots) for (const library of parseSteamLibraries(root)) libraries.add(library);
  const results = [];
  for (const library of libraries) {
    const manifest = readText(path.join(library, "steamapps", "appmanifest_" + GAME_APP_ID + ".acf"));
    if (!manifest) continue;
    const installDir = (manifest.match(/"installdir"\s+"([^"]+)"/i) || [])[1] || "Among Us";
    const root = path.join(library, "steamapps", "common", installDir);
    const exe = findGameExe(root);
    if (!exe) continue;
    const steamExe = roots.map(item => path.join(item, "steam.exe")).find(exists) || null;
    results.push({ source: "steam", label: "Steam", root, exe, steamExe, appId: GAME_APP_ID, canInstallMods: isWritable(root) });
  }
  return results;
}
function detectEpic() {
  const manifests = path.join(process.env.ProgramData || "C:\\ProgramData", "Epic", "EpicGamesLauncher", "Data", "Manifests");
  let files = [];
  try { files = fs.readdirSync(manifests).filter(file => file.toLowerCase().endsWith(".item")); } catch (_) {}
  const results = [];
  for (const file of files) {
    const item = safeJson(readText(path.join(manifests, file)), null);
    if (!item) continue;
    const text = [item.DisplayName, item.AppName, item.LaunchExecutable, item.InstallLocation].join(" ").toLowerCase();
    if (!/among.?us|innersloth/.test(text)) continue;
    const root = item.InstallLocation;
    const exe = findGameExe(root, item.LaunchExecutable);
    if (!root || !exe) continue;
    results.push({ source: "epic", label: "Epic Games", root, exe, appName: String(item.AppName || ""), canInstallMods: isWritable(root) });
  }
  return results;
}
function runPowerShell(script, env = {}) {
  const result = spawnSync("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script], {
    encoding: "utf8", timeout: 18000, windowsHide: true, env: { ...process.env, ...env }
  });
  if (result.error || result.status !== 0) return "";
  return String(result.stdout || "").trim();
}
function detectXboxAndStore() {
  const results = [];
  // Appx identity names vary between Store/Xbox package revisions. Inspect each
  // package manifest and emit every launchable Application entry, not just the first.
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    "$items = @(foreach ($pkg in @(Get-AppxPackage)) {",
    "  $manifest = Get-AppxPackageManifest -Package $pkg.PackageFullName",
    "  if (!$manifest) { continue }",
    "  $identity = [string]$manifest.Package.Identity.Name",
    "  $display = [string]$manifest.Package.Properties.DisplayName",
    "  $packageText = @($pkg.Name,$pkg.PackageFullName,$pkg.PackageFamilyName,$identity,$display) -join ' '",
    "  if ($packageText -notmatch '(?i)Among.?Us|Innersloth|945360') { continue }",
    "  foreach ($app in @($manifest.Package.Applications.Application)) {",
    "    if (!$app) { continue }",
    "    [pscustomobject]@{ name=[string]$pkg.Name; version=[string]$pkg.Version; installLocation=[string]$pkg.InstallLocation; packageFamilyName=[string]$pkg.PackageFamilyName; appId=([string]$pkg.PackageFamilyName + '!' + [string]$app.Id); executable=[string]$app.Executable; displayName=$display }",
    "  }",
    "})",
    "ConvertTo-Json -InputObject $items -Compress -Depth 5"
  ].join("\n");
  const appxRaw = runPowerShell(script);
  let packages = safeJson(appxRaw, []);
  if (!Array.isArray(packages)) packages = packages ? [packages] : [];
  for (const pkg of packages) {
    const root = pkg.installLocation || "";
    const exe = findGameExe(root, pkg.executable);
    // Keep package detection even when WindowsApps blocks direct file access:
    // the AppsFolder AppID can still launch the game, but mods remain disabled.
    results.push({ source: "xbox", label: "Xbox / Microsoft Store", root, exe, version: pkg.version || "", appId: pkg.appId || "", packageFamilyName: pkg.packageFamilyName || "", canInstallMods: Boolean(exe && isWritable(root)), protectedPackage: /WindowsApps/i.test(root) });
  }
  const programFiles = process.env.ProgramFiles || "C:\\Program Files";
  const roots = [path.join(programFiles, "XboxGames", "Among Us"), path.join(programFiles, "XboxGames", "AmongUs"), path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "XboxGames", "Among Us")];
  const volumes = runPowerShell("(Get-PSDrive -PSProvider FileSystem | ForEach-Object { $_.Root }) -join [Environment]::NewLine");
  for (const volume of volumes.split(/\r?\n/).filter(Boolean)) {
    roots.push(path.join(volume, "XboxGames", "Among Us"), path.join(volume, "XboxGames", "AmongUs"));
  }
  // Xbox app libraries may live on a non-system drive or use a variant folder name.
  const xboxFolders = runPowerShell("$roots = @(Get-PSDrive -PSProvider FileSystem | ForEach-Object { Join-Path $_.Root 'XboxGames' }); foreach ($r in $roots) { if (Test-Path -LiteralPath $r) { Get-ChildItem -LiteralPath $r -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)Among.?Us' } | ForEach-Object { $_.FullName } } }");
  for (const folder of xboxFolders.split(/\r?\n/).filter(Boolean)) roots.push(folder);
  for (const root of new Set(roots)) {
    const exe = findGameExe(root, "Content\\Among Us.exe");
    if (exe) results.push({ source: "xbox", label: "Xbox app", root, exe, appId: "", canInstallMods: isWritable(root), protectedPackage: /WindowsApps/i.test(root) });
  }
  return results;
}
function isWritable(dir) { try { fs.accessSync(dir, fs.constants.W_OK); return true; } catch (_) { return false; } }
function chooseGameInstallation(installed, preferredSource) {
  const entries = Array.isArray(installed) ? installed : [];
  const preferredEntries = preferredSource ? entries.filter(item => item.source === preferredSource) : [];
  const candidates = preferredEntries.length ? preferredEntries : entries;
  // Microsoft Store can expose both a protected AppX package and a writable
  // XboxGames copy. Prefer the writable game directory so BepInEx/plugins are
  // installed into the copy that the launcher will actually start.
  return [...candidates].sort((a, b) =>
    Number(Boolean(b.canInstallMods)) - Number(Boolean(a.canInstallMods)) ||
    Number(Boolean(b.exe)) - Number(Boolean(a.exe)) ||
    Number(Boolean(b.appId)) - Number(Boolean(a.appId))
  )[0] || null;
}
function readPeVersion(exe) {
  if (!exe) return "";
  return runPowerShell("try { [System.Diagnostics.FileVersionInfo]::GetVersionInfo($env:SUNDASH_GAME_EXE).ProductVersion } catch { '' }", { SUNDASH_GAME_EXE: exe }).split(/\r?\n/)[0].trim();
}
function getManagedAssemblyInfo(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 256 || buffer.toString("ascii", 0, 2) !== "MZ") throw new Error("O arquivo baixado não é uma DLL PE válida.");
  const pe = buffer.readUInt32LE(0x3c);
  if (pe < 64 || pe + 24 > buffer.length || buffer.toString("ascii", pe, pe + 4) !== "PE\u0000\u0000") throw new Error("A DLL não contém um cabeçalho PE válido.");
  const machine = buffer.readUInt16LE(pe + 4);
  if (![0x14c, 0x8664].includes(machine)) throw new Error("A DLL não é compatível com Windows x64.");
  const optionalSize = buffer.readUInt16LE(pe + 20), optional = pe + 24, magic = buffer.readUInt16LE(optional);
  const directories = optional + (magic === 0x10b ? 96 : magic === 0x20b ? 112 : 0);
  if (!directories || directories + 14 * 8 + 8 > buffer.length) throw new Error("O formato PE da DLL não é reconhecido.");
  const sectionTable = optional + optionalSize, cliRva = buffer.readUInt32LE(directories + 14 * 8), cliSize = buffer.readUInt32LE(directories + 14 * 8 + 4);
  if (!cliRva || cliSize < 0x48) throw new Error("O arquivo não é um Assembly .NET gerenciado para BepInEx.");
  let cliOffset = -1;
  const sectionCount = buffer.readUInt16LE(pe + 6);
  for (let i = 0; i < sectionCount; i++) {
    const at = sectionTable + i * 40;
    if (at + 40 > buffer.length) break;
    const virtualSize = buffer.readUInt32LE(at + 8), virtualAddress = buffer.readUInt32LE(at + 12), rawSize = buffer.readUInt32LE(at + 16), rawPointer = buffer.readUInt32LE(at + 20);
    if (cliRva >= virtualAddress && cliRva < virtualAddress + Math.max(virtualSize, rawSize)) { cliOffset = rawPointer + cliRva - virtualAddress; break; }
  }
  if (cliOffset < 0 || cliOffset + 20 > buffer.length) throw new Error("Não foi possível validar o cabeçalho CLR da DLL.");
  const flags = buffer.readUInt32LE(cliOffset + 16), ilOnly = (flags & 1) !== 0, requires32Bit = (flags & 2) !== 0;
  if (!ilOnly || requires32Bit) throw new Error("A DLL exige código nativo ou 32 bits e não é compatível com o BepInEx x64.");
  return { machine: machine === 0x8664 ? "x64" : "AnyCPU", ilOnly: true };
}
async function walkFiles(root) {
  const result = [];
  async function visit(dir, rel) {
    for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
      const relative = path.join(rel, entry.name), absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) await visit(absolute, relative);
      else if (entry.isFile()) result.push({ absolute, relative });
    }
  }
  await visit(root, "");
  return result;
}

class GameManager {
  constructor({ app, shell, dialog, onLoaderDownloadStatus }) { this.app = app; this.shell = shell; this.dialog = dialog; this.onLoaderDownloadStatus = typeof onLoaderDownloadStatus === "function" ? onLoaderDownloadStatus : () => {}; this.loaderDownloadPromise = null; this.launchCancellationRequested = false; this.bepInExConsoleProcess = null; this.loaderDownloadState = { status: "waiting", percent: 0, message: "O download do BepInEx será iniciado." }; }
  async getPreferences() {
    return safeJson(await fsp.readFile(path.join(this.app.getPath("userData"), "game-preferences.json"), "utf8").catch(() => "{}"), {});
  }
  async getPreferredGame() {
    const prefs = await this.getPreferences();
    return ["steam", "epic", "xbox"].includes(prefs.preferredSource) ? prefs.preferredSource : "";
  }
  async setPreferredGame(source) {
    if (!["", "steam", "epic", "xbox"].includes(source)) throw new Error("Plataforma inválida.");
    const prefs = await this.getPreferences();
    if (source) prefs.preferredSource = source;
    else delete prefs.preferredSource;
    await fsp.mkdir(this.app.getPath("userData"), { recursive: true });
    await fsp.writeFile(path.join(this.app.getPath("userData"), "game-preferences.json"), JSON.stringify(prefs, null, 2));
    return { ok: true, preferredSource: source || "" };
  }
  async detectInstallations() {
    const all = [...detectSteam(), ...detectEpic(), ...detectXboxAndStore()], seen = new Set();
    const unique = all.filter(item => {
      const key = path.resolve(item.exe || item.root || item.packageFamilyName || item.source).toLowerCase();
      if (seen.has(key)) return false; seen.add(key); return true;
    });
    for (const item of unique) {
      item.version = item.version || readPeVersion(item.exe);
      item.detected = Boolean(item.exe || item.appId);
      item.canInstallMods = Boolean(item.exe && item.canInstallMods && !item.protectedPackage);
      item.loader = item.exe ? this.getLoaderStatusFor(item) : { ready: false, components: [] };
    }
    const prefs = await this.getPreferences();
    const preferred = chooseGameInstallation(unique, prefs.preferredSource) || null;
    return { installed: unique, selected: preferred ? preferred.source : null, selectedLabel: preferred ? preferred.label : "Não encontrado", gameFound: Boolean(preferred), version: preferred ? preferred.version : "", canInstallMods: Boolean(preferred && preferred.canInstallMods), message: preferred ? (preferred.canInstallMods ? "Among Us detectado e a pasta permite instalação do loader." : "Among Us detectado, mas a pasta protegida/sem permissão não permite instalar mods automaticamente.") : "Among Us não foi encontrado nas bibliotecas Steam, Epic Games ou Xbox/Microsoft Store." };
  }
  async setDoorstopEnabled(game, enabled) {
    if (!game || !game.root) return false;
    const configPath = path.join(game.root, "doorstop_config.ini");
    const config = await fsp.readFile(configPath, "utf8").catch(() => "");
    if (!config) return false;
    const lines = config.split(/\r?\n/);
    const sectionStart = lines.findIndex(line => /^\s*\[UnityDoorstop\]\s*$/i.test(line));
    if (sectionStart < 0) return false;
    let sectionEnd = lines.findIndex((line, index) => index > sectionStart && /^\s*\[[^\]]+\]\s*$/.test(line));
    if (sectionEnd < 0) sectionEnd = lines.length;
    const enabledLine = lines.findIndex((line, index) => index > sectionStart && index < sectionEnd && /^\s*enabled\s*=/i.test(line));
    if (enabledLine >= 0) lines[enabledLine] = lines[enabledLine].replace(/^(\s*enabled\s*=\s*).*/i, "$1" + (enabled ? "true" : "false"));
    else lines.splice(sectionStart + 1, 0, "enabled = " + (enabled ? "true" : "false"));
    await fsp.writeFile(configPath, lines.join("\n"), "utf8");
    return true;
  }
  async disableDoorstopForAllInstallations() {
    const info = await this.detectInstallations();
    const results = [];
    for (const game of info.installed) {
      if (!game.root) continue;
      const changed = await this.setDoorstopEnabled(game, false).catch(() => false);
      results.push({ source: game.source, disabled: changed });
    }
    return results;
  }
  getLoaderStatusFor(game) {
    const root = game.root || (game.exe ? path.dirname(game.exe) : ""), core = path.join(root, "BepInEx", "core");
    const components = [
      { name: "BepInEx IL2CPP x64", ok: exists(path.join(core, "BepInEx.Unity.IL2CPP.dll")) },
      { name: "BepInEx Core", ok: exists(path.join(core, "BepInEx.Core.dll")) },
      { name: "Unity Doorstop (proxy)", ok: exists(path.join(root, "winhttp.dll")) || exists(path.join(root, "version.dll")) },
      { name: "doorstop_config.ini", ok: exists(path.join(root, "doorstop_config.ini")) },
      { name: "Pasta BepInEx/plugins", ok: fs.existsSync(path.join(root, "BepInEx", "plugins")) }
    ];
    return { ready: components.slice(0, 4).every(item => item.ok), components, root };
  }
  async getLoaderStatus() {
    const info = await this.detectInstallations(), game = chooseGameInstallation(info.installed, info.selected);
    if (!game) return { ready: false, components: [{ name: "Among Us detectado", ok: false }], message: info.message, game: info };
    return { ...this.getLoaderStatusFor(game), game: { source: game.source, label: game.label, root: game.root, canInstallMods: game.canInstallMods } };
  }
  setLoaderDownloadState(status, percent, message) {
    this.loaderDownloadState = { status, percent: Math.max(0, Math.min(100, Number(percent) || 0)), message };
    try { this.onLoaderDownloadStatus(this.loaderDownloadState); } catch (_) {}
    return this.loaderDownloadState;
  }
  getBepInExDownloadStatus() { return this.loaderDownloadState; }
  async preloadBepInEx() {
    if (this.loaderDownloadPromise) return this.loaderDownloadPromise;
    this.loaderDownloadPromise = (async () => {
      const cacheDir = path.join(this.app.getPath("userData"), "runtime-cache");
      const zipFile = path.join(cacheDir, "BepInEx-Unity.IL2CPP-win-x64-6.0.0-be.793.zip");
      const work = path.join(cacheDir, "verify-" + Date.now());
      await fsp.mkdir(cacheDir, { recursive: true });
      try {
        const cached = await fsp.stat(zipFile).catch(() => null);
        if (cached && cached.size > 1024 * 1024 && cached.size <= MAX_LOADER_BYTES) {
          await fsp.mkdir(work, { recursive: true });
          await extract(zipFile, { dir: work });
          const core = path.join(work, "BepInEx", "core");
          if (exists(path.join(core, "BepInEx.Unity.IL2CPP.dll")) && exists(path.join(core, "BepInEx.Core.dll")) && (exists(path.join(work, "winhttp.dll")) || exists(path.join(work, "version.dll")))) {
            this.setLoaderDownloadState("ready", 100, "BepInEx IL2CPP x64 já está baixado e pronto para instalar.");
            return { status: "ready", file: zipFile };
          }
          await fsp.rm(zipFile, { force: true });
        }
        this.setLoaderDownloadState("downloading", 0, "Baixando BepInEx IL2CPP x64 em segundo plano…");
        const response = await fetch(BEPINEX_PACKAGE_URL, { signal: AbortSignal.timeout(180000), redirect: "follow" });
        if (!response.ok || !response.body) throw new Error("O servidor oficial do BepInEx não disponibilizou o pacote (HTTP " + response.status + ").");
        const total = Number(response.headers.get("content-length") || 0);
        if (total > MAX_LOADER_BYTES) throw new Error("O pacote BepInEx excede o limite de segurança.");
        const tempZip = zipFile + ".download";
        let received = 0;
        const progress = new Transform({ transform: (chunk, _encoding, callback) => {
          received += chunk.length;
          if (received > MAX_LOADER_BYTES) return callback(new Error("O pacote BepInEx excedeu o limite de segurança."));
          const percent = total ? Math.floor(received / total * 100) : 0;
          this.setLoaderDownloadState("downloading", percent, "Baixando BepInEx IL2CPP x64… " + (total ? percent + "%" : Math.round(received / 1024 / 1024) + " MB"));
          callback(null, chunk);
        }});
        await pipeline(Readable.fromWeb(response.body), progress, fs.createWriteStream(tempZip));
        if (received < 1024 * 1024) throw new Error("O pacote BepInEx baixado está vazio ou incompleto.");
        await fsp.mkdir(work, { recursive: true });
        await extract(tempZip, { dir: work });
        const core = path.join(work, "BepInEx", "core");
        if (!exists(path.join(core, "BepInEx.Unity.IL2CPP.dll")) || !exists(path.join(core, "BepInEx.Core.dll")) || !(exists(path.join(work, "winhttp.dll")) || exists(path.join(work, "version.dll")))) {
          throw new Error("O ZIP baixado não contém o BepInEx IL2CPP e Unity Doorstop esperados. Nenhum arquivo do jogo foi alterado.");
        }
        await fsp.rename(tempZip, zipFile);
        this.setLoaderDownloadState("ready", 100, "BepInEx IL2CPP x64 baixado e validado. Será instalado na pasta do Among Us quando necessário.");
        return { status: "ready", file: zipFile };
      } catch (error) {
        this.setLoaderDownloadState("error", 0, "Falha ao baixar BepInEx: " + (error && error.message ? error.message : "erro desconhecido"));
        throw error;
      } finally {
        await fsp.rm(work, { recursive: true, force: true }).catch(() => {});
        await fsp.rm(zipFile + ".download", { force: true }).catch(() => {});
        this.loaderDownloadPromise = null;
      }
    })();
    return this.loaderDownloadPromise;
  }
  async installBepInEx(gameOverride = null) {
    const info = gameOverride ? null : await this.detectInstallations();
    const prefs = gameOverride ? null : await this.getPreferences();
    const game = gameOverride || chooseGameInstallation(info.installed, prefs.preferredSource || info.selected);
    if (!game || !game.exe) throw new Error("Instale o Among Us para PC antes de instalar o BepInEx.");
    if (!game.canInstallMods) throw new Error("A instalação detectada está em uma pasta protegida ou sem permissão de escrita. Para mods, use uma instalação Steam/Epic ou XboxGames em pasta gravável.");
    const current = this.getLoaderStatusFor(game);
    if (current.ready) return { status: "already-installed", message: "BepInEx IL2CPP já está instalado nesta cópia do Among Us.", components: current.components };
    const cached = await this.preloadBepInEx();
    if (cached.status !== "ready") throw new Error("O pacote BepInEx ainda não está pronto para instalação.");
    const work = path.join(this.app.getPath("userData"), "runtime-install"), stage = path.join(work, "extracted");
    await fsp.rm(work, { recursive: true, force: true }); await fsp.mkdir(stage, { recursive: true });
    try {
      await extract(cached.file, { dir: stage });
      const files = await walkFiles(stage);
      let copied = 0, preserved = 0;
      for (const file of files) {
        const target = path.join(game.root, file.relative);
        await fsp.mkdir(path.dirname(target), { recursive: true });
        if (fs.existsSync(target)) {
          // Preserve arquivos que já existem (incluindo configurações e plugins).
          // Isso permite completar uma instalação parcial sem apagar mods do usuário.
          preserved++;
          continue;
        }
        try {
          await fsp.copyFile(file.absolute, target, fs.constants.COPYFILE_EXCL);
          copied++;
        } catch (error) {
          if (error && error.code === "EEXIST") preserved++;
          else throw error;
        }
      }
      // Keep Doorstop disabled outside the short launcher-controlled startup window.
      await this.setDoorstopEnabled(game, false);
      const verified = this.getLoaderStatusFor(game);
      if (!verified.ready) throw new Error("Não foi possível completar o BepInEx nesta instalação. Alguns arquivos existentes podem estar incompletos; confira o diagnóstico do jogo.");
      return { status: "installed", message: "BepInEx IL2CPP x64 verificado. " + copied + " arquivo(s) instalado(s) e " + preserved + " arquivo(s) existente(s) preservado(s). O primeiro início pode demorar enquanto o loader prepara os arquivos.", components: verified.components };
    } finally { await fsp.rm(work, { recursive: true, force: true }).catch(() => {}); }
  }
  async installSelectedMods(game, payload) {
    const selected = safeJson(payload || "[]", null);
    if (!Array.isArray(selected) || selected.length > 100) throw new Error("A seleção de mods é inválida.");
    const normalized = [], ids = new Set(), names = new Set();
    for (const mod of selected) {
      const id = String(mod && mod.id || "");
      const rawFileName = String(mod && mod.fileName || "").replace(/\\/g, "/");
      const fileName = path.basename(rawFileName);
      if (!/^[a-f0-9-]{36}$/i.test(id)) throw new Error("Um mod selecionado tem identificador inválido.");
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,115}\.(dll|zip)$/i.test(fileName) || fileName.includes("..")) {
        throw new Error("O arquivo do mod selecionado tem nome inválido: " + (fileName || "(vazio)") + ". Atualize a lista de mods e tente novamente.");
      }
      if (ids.has(id)) continue;
      const isZip = /\.zip$/i.test(fileName);
      const installName = isZip ? fileName.replace(/\.zip$/i, "") : fileName;
      if (names.has(installName.toLowerCase())) throw new Error("Dois mods usam o mesmo nome de instalação.");
      ids.add(id); names.add(installName.toLowerCase()); normalized.push({ id, fileName, isZip, installName });
    }
    const pluginRoot = path.join(game.root, "BepInEx", "plugins");
    await fsp.mkdir(pluginRoot, { recursive: true });
    const stateFile = path.join(this.app.getPath("userData"), "managed-windows-mods.json");
    const oldState = safeJson(await fsp.readFile(stateFile, "utf8").catch(() => "[]"), []);
    const oldNames = new Set(Array.isArray(oldState) ? oldState : []);
    const stage = path.join(this.app.getPath("userData"), "mod-stage-" + Date.now());
    await fsp.mkdir(stage, { recursive: true });
    try {
      for (const mod of normalized) {
        const response = await fetch(MOD_DOWNLOAD + encodeURIComponent(mod.id), { signal: AbortSignal.timeout(90000) });
        if (!response.ok) throw new Error("Não foi possível baixar o mod " + mod.fileName + " (HTTP " + response.status + ").");
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length || bytes.length > MAX_MOD_BYTES) throw new Error("O mod " + mod.fileName + " está vazio ou excede 100 MB.");
        if (!mod.isZip) {
          getManagedAssemblyInfo(bytes);
          await fsp.writeFile(path.join(stage, mod.fileName), bytes, { flag: "wx" });
          continue;
        }
        const archive = path.join(stage, mod.fileName);
        const extracted = path.join(stage, mod.installName);
        await fsp.writeFile(archive, bytes, { flag: "wx" });
        await fsp.mkdir(extracted, { recursive: true });
        await extract(archive, { dir: extracted });
        const files = await walkFiles(extracted);
        if (!files.length || files.length > 2000) throw new Error("O ZIP " + mod.fileName + " está vazio ou contém arquivos demais.");
        let totalBytes = 0, dllCount = 0;
        for (const file of files) {
          totalBytes += (await fsp.stat(file.absolute)).size;
          if (totalBytes > 500 * 1024 * 1024) throw new Error("O conteúdo extraído de " + mod.fileName + " excede 500 MB.");
          if (/\.dll$/i.test(file.relative)) {
            const dll = await fsp.readFile(file.absolute);
            getManagedAssemblyInfo(dll);
            dllCount++;
          }
        }
        if (!dllCount) throw new Error("O ZIP " + mod.fileName + " não contém nenhuma DLL .NET compatível com BepInEx IL2CPP x64.");
      }
      for (const mod of normalized) {
        const target = path.join(pluginRoot, mod.installName);
        if (fs.existsSync(target) && !oldNames.has(mod.installName) && !oldNames.has(mod.fileName)) {
          throw new Error("Já existe " + mod.installName + " em BepInEx/plugins e ele não foi instalado pelo SunDash. Renomeie ou mova essa pasta antes de continuar.");
        }
      }
      for (const oldName of oldNames) {
        if (names.has(String(oldName).replace(/\.zip$/i, "").toLowerCase())) continue;
        if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,115}(?:\.dll)?$/i.test(oldName)) continue;
        await fsp.rm(path.join(pluginRoot, oldName), { recursive: true, force: true });
      }
      for (const mod of normalized) {
        const target = path.join(pluginRoot, mod.installName);
        await fsp.rm(target, { recursive: true, force: true });
        if (mod.isZip) await fsp.cp(path.join(stage, mod.installName), target, { recursive: true, errorOnExist: true });
        else await fsp.copyFile(path.join(stage, mod.fileName), target, fs.constants.COPYFILE_EXCL);
      }
      await fsp.writeFile(stateFile, JSON.stringify(normalized.map(item => item.installName), null, 2));
      return { count: normalized.length, pluginDirectory: pluginRoot, message: normalized.length ? normalized.length + " mod(s) Windows instalados em BepInEx/plugins (DLLs e pacotes ZIP extraídos)." : "Os mods gerenciados pelo SunDash foram removidos." };
    } finally { await fsp.rm(stage, { recursive: true, force: true }).catch(() => {}); }
  }
  async installBuiltinCreditPlugins(game) {
    const pluginRoot = path.join(game.root, "BepInEx", "plugins");
    const stateFile = path.join(this.app.getPath("userData"), "sundash-builtin-credits.json");
    const previous = safeJson(await fsp.readFile(stateFile, "utf8").catch(() => "[]"), []);
    const managed = new Set(Array.isArray(previous) ? previous : []);
    const stage = path.join(this.app.getPath("userData"), "builtin-credit-stage-" + Date.now());
    await fsp.mkdir(stage, { recursive: true });
    try {
      for (const plugin of BUILTIN_CREDIT_PLUGINS) {
        const response = await fetch(plugin.url, { signal: AbortSignal.timeout(90000), redirect: "follow" });
        if (!response.ok) throw new Error("Não foi possível baixar os créditos fixos do SunDash (HTTP " + response.status + ").");
        const bytes = Buffer.from(await response.arrayBuffer());
        if (!bytes.length || bytes.length > 30 * 1024 * 1024) throw new Error("O plugin fixo do SunDash está vazio ou excede o limite permitido.");
        getManagedAssemblyInfo(bytes);
        await fsp.writeFile(path.join(stage, plugin.fileName), bytes, { flag: "wx" });
        const target = path.join(pluginRoot, plugin.fileName);
        if (fs.existsSync(target) && !managed.has(plugin.fileName)) throw new Error("Já existe um arquivo " + plugin.fileName + " que não foi instalado pelo SunDash. Não sobrescrevi esse arquivo.");
      }
      await fsp.mkdir(pluginRoot, { recursive: true });
      for (const plugin of BUILTIN_CREDIT_PLUGINS) {
        const target = path.join(pluginRoot, plugin.fileName);
        const tempTarget = target + ".sundash-new";
        await fsp.rm(tempTarget, { force: true });
        await fsp.copyFile(path.join(stage, plugin.fileName), tempTarget);
        await fsp.rm(target, { force: true });
        await fsp.rename(tempTarget, target);
      }
      await fsp.writeFile(stateFile, JSON.stringify(BUILTIN_CREDIT_PLUGINS.map(item => item.fileName), null, 2));
      return { count: BUILTIN_CREDIT_PLUGINS.length, message: "Créditos fixos do SunDash instalados em BepInEx/plugins." };
    } finally { await fsp.rm(stage, { recursive: true, force: true }).catch(() => {}); }
  }

  async openAmongUs(payload) {
    this.launchCancellationRequested = false;
    const cancelled = () => this.launchCancellationRequested ? { status: "cancelled", message: "Inicialização interrompida. O Among Us não foi aberto." } : null;
    const info = await this.detectInstallations();
    if (cancelled()) return cancelled();
    const prefs = await this.getPreferences();
    const game = chooseGameInstallation(info.installed, prefs.preferredSource || info.selected);
    if (!game) return { status: "not-installed", message: info.message };
    const selected = safeJson(payload || "[]", []);
    if (!Array.isArray(selected) || selected.length > 100) return { status: "invalid-mod-selection", message: "A seleção de mods é inválida." };
    if (game.canInstallMods) {
      if (!this.getLoaderStatusFor(game).ready) {
        try { await this.installBepInEx(game); }
        catch (error) { return { status: "loader-install-failed", source: game.source, message: error.message || "Não foi possível instalar o BepInEx nesta instalação." }; }
      }
      if (cancelled()) return cancelled();
      // Do not leave the loader enabled after prior sessions or an interrupted launch.
      await this.setDoorstopEnabled(game, false);
      let credits;
      try {
        credits = await this.installBuiltinCreditPlugins(game);
      } catch (error) {
        return {
          status: "builtin-credits-required",
          source: game.source,
          message: "Os créditos obrigatórios do SunDash não puderam ser instalados. O Among Us não será iniciado sem o plugin fixo de créditos. " + (error && error.message ? error.message : "Tente novamente quando a conexão estiver disponível.")
        };
      }
      if (cancelled()) return cancelled();
      let launchMessage = credits.message;
      if (selected.length) {
        const modResult = await this.installSelectedMods(game, JSON.stringify(selected));
        if (cancelled()) return cancelled();
        launchMessage += " " + modResult.message;
      } else launchMessage += " Iniciando Among Us sem mods opcionais.";
      return this.launchDetectedGame(game, launchMessage, true);
    }
    return {
      status: "builtin-credits-required",
      source: game.source,
      message: "Esta instalação do Among Us está em uma pasta protegida ou sem permissão de escrita. O SunDash exige a instalação dos créditos fixos e não iniciará o jogo sem eles. Use uma instalação gravável ou conceda as permissões necessárias."
    };
  }
  async openBepInExConsole(game) {
    if (process.platform !== "win32" || !game || !game.root) return;
    const logPath = path.join(game.root, "BepInEx", "LogOutput.log");
    const scriptPath = path.join(this.app.getPath("userData"), "sundash-bepinex-console.ps1");
    const script = [
      "param([string]$LogPath)",
      "$Host.UI.RawUI.WindowTitle = 'SunDash - BepInEx'",
      "Write-Host 'SunDash | BepInEx IL2CPP x64' -ForegroundColor Cyan",
      "Write-Host 'Aguardando os registros reais do BepInEx...' -ForegroundColor Gray",
      "$deadline = (Get-Date).AddSeconds(90)",
      "while (!(Test-Path -LiteralPath $LogPath) -and (Get-Date) -lt $deadline) { Start-Sleep -Milliseconds 250 }",
      "if (Test-Path -LiteralPath $LogPath) {",
      "  Write-Host 'LogOutput.log conectado. Exibindo os registros do loader:' -ForegroundColor Green",
      "  Get-Content -LiteralPath $LogPath -Tail 80 -Wait",
      "} else { Write-Host 'O BepInEx não criou LogOutput.log dentro de 90 segundos.' -ForegroundColor Yellow; Read-Host 'Pressione Enter para fechar' }"
    ].join("\r\n");
    await fsp.mkdir(path.dirname(scriptPath), { recursive: true });
    await fsp.writeFile(scriptPath, script, "utf8");
    const command = 'title SunDash - BepInEx && powershell.exe -NoProfile -ExecutionPolicy Bypass -File "' + scriptPath + '" -LogPath "' + logPath + '"';
    const consoleProcess = spawn("cmd.exe", ["/d", "/s", "/k", command], {
      detached: true, stdio: "ignore", windowsHide: false
    });
    consoleProcess.on("error", () => {});
    this.bepInExConsoleProcess = consoleProcess;
    this.bepInExConsoleProcess.unref();
  }
  async waitForBepInExLog(game, timeoutMs = 35000, knownInitialMtime = null) {
    const logPath = path.join(game.root || "", "BepInEx", "LogOutput.log");
    let initialMtime = Number.isFinite(knownInitialMtime) ? knownInitialMtime : 0;
    if (knownInitialMtime === null) {
      try { initialMtime = fs.statSync(logPath).mtimeMs; } catch (_) {}
    }
    const startedAt = Date.now();
    while (Date.now() - startedAt < timeoutMs) {
      if (this.launchCancellationRequested) return { status: "cancelled", message: "Inicialização interrompida." };
      try {
        const stat = fs.statSync(logPath);
        if (stat.isFile() && stat.mtimeMs > initialMtime) return { status: "loader-log-detected" };
      } catch (_) {}
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    return { status: "startup-timeout" };
  }
  async stopAmongUs() {
    this.launchCancellationRequested = true;
    if (process.platform === "win32" && this.bepInExConsoleProcess && this.bepInExConsoleProcess.pid) {
      spawnSync("taskkill", ["/F", "/PID", String(this.bepInExConsoleProcess.pid), "/T"], { encoding: "utf8", timeout: 8000, windowsHide: true });
      this.bepInExConsoleProcess = null;
    }
    if (process.platform !== "win32") return { status: "unsupported", message: "Parar o processo do jogo está disponível no Windows." };
    const names = ["Among Us.exe", "AmongUs.exe"];
    let stopped = false;
    for (const name of names) {
      const result = spawnSync("taskkill", ["/F", "/IM", name, "/T"], {
        encoding: "utf8", timeout: 12000, windowsHide: true
      });
      if (result.status === 0) stopped = true;
    }
    return stopped
      ? { status: "stopped", message: "O processo do Among Us foi encerrado." }
      : { status: "not-running", message: "O processo do Among Us não foi encontrado em execução." };
  }
  async launchDetectedGame(game, message, showBepInExConsole = false) {
    let initialLogMtime = 0;
    const doorstopActivated = await this.setDoorstopEnabled(game, true);
    if (!doorstopActivated) return { status: "loader-config-error", message: "Não consegui ativar o carregador de mods temporariamente. A configuração doorstop_config.ini não foi alterada." };
    if (showBepInExConsole) {
      try { initialLogMtime = fs.statSync(path.join(game.root || "", "BepInEx", "LogOutput.log")).mtimeMs; } catch (_) {}
      await this.openBepInExConsole(game);
    }
    let launchResult = null;
    if (game.source === "steam" && game.steamExe && exists(game.steamExe)) {
      const child = spawn(game.steamExe, ["-applaunch", GAME_APP_ID], { detached: true, stdio: "ignore", cwd: path.dirname(game.steamExe), windowsHide: false });
      child.unref(); launchResult = { status: "opened", source: game.source, message: message + " Iniciando pela Steam." };
    } else if (game.source === "epic" && game.appName) {
      try { await this.shell.openExternal("com.epicgames.launcher://apps/" + encodeURIComponent(game.appName) + "?action=launch&silent=true"); launchResult = { status: "opened", source: game.source, message: message + " Solicitando abertura pela Epic Games." }; } catch (_) {}
    } else if (game.source === "xbox" && game.appId) {
      const child = spawn("explorer.exe", ["shell:AppsFolder\\" + game.appId], { detached: true, stdio: "ignore", windowsHide: false });
      child.unref(); launchResult = { status: "opened", source: game.source, message: message + " Iniciando pela Xbox / Microsoft Store." };
    } else if (game.exe && exists(game.exe)) {
      const child = spawn(game.exe, [], { detached: true, stdio: "ignore", cwd: game.root, windowsHide: false });
      child.unref(); launchResult = { status: "opened", source: game.source, message: message + " Abrindo o executável detectado." };
    }
    if (!launchResult) {
      await this.setDoorstopEnabled(game, false).catch(() => {});
      return { status: "not-launchable", source: game.source, message: "A instalação foi detectada, mas não encontrei um comando de inicialização válido para esta cópia." };
    }
    if (showBepInExConsole) {
      const startup = await this.waitForBepInExLog(game, 35000, initialLogMtime);
      if (startup.status === "cancelled") {
        await this.setDoorstopEnabled(game, false).catch(() => {});
        return startup;
      }
      // BepInEx is already loaded in this game process. Disable Doorstop again so
      // any later Steam launch starts vanilla, even while SunDash remains open.
      await this.setDoorstopEnabled(game, false).catch(() => {});
      launchResult.message += startup.status === "loader-log-detected"
        ? " O BepInEx carregou nesta sessão; o carregador foi desativado para as próximas aberturas pela Steam."
        : " O jogo foi solicitado, mas o log do BepInEx não apareceu. O carregador foi desativado para evitar afetar a próxima abertura pela Steam.";
    } else {
      await this.setDoorstopEnabled(game, false).catch(() => {});
    }
    return launchResult;
  }
  async exportDiagnostics(parentWindow) {
    const info = await this.detectInstallations(), loader = await this.getLoaderStatus();
    const game = info.installed.find(item => item.source === info.selected) || info.installed[0], logs = [];
    if (game && game.root) {
      for (const file of [path.join(game.root, "BepInEx", "LogOutput.log"), path.join(process.env.USERPROFILE || os.homedir(), "AppData", "LocalLow", "Innersloth", "Among Us", "Player.log")]) {
        const content = readText(file); if (content) logs.push("\n===== " + file + " =====\n" + content.slice(-1024 * 1024));
      }
    }
    const report = ["SunDash Desktop diagnostics", "Generated: " + new Date().toISOString(), "SunDash version: " + this.app.getVersion(), "Platform: " + process.platform + " " + process.arch, "Installations: " + JSON.stringify(info.installed, null, 2), "Selected store: " + info.selected, "Loader: " + JSON.stringify(loader, null, 2), ...logs].join("\n\n");
    const target = await this.dialog.showSaveDialog(parentWindow, { title: "Exportar diagnóstico do SunDash", defaultPath: path.join(os.homedir(), "Desktop", "SunDash-PC-Diagnostico.txt"), filters: [{ name: "Relatório de texto", extensions: ["txt"] }] });
    if (target.canceled || !target.filePath) return { status: "cancelled" };
    await fsp.writeFile(target.filePath, report, "utf8");
    return { status: "saved", filePath: target.filePath };
  }
}
module.exports = GameManager;
