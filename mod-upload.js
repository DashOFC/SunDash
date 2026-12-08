import { upload } from "https://esm.sh/@vercel/blob@2.3.0/client";

async function readDroppedEntry(entry, prefix = "", omitDirectoryName = false) {
  const relativePath = prefix
    ? prefix + "/" + entry.name
    : (omitDirectoryName ? "" : entry.name);
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    return [{ file, path: relativePath }];
  }
  if (!entry.isDirectory) return [];
  const reader = entry.createReader();
  const children = [];
  while (true) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    children.push(...batch);
  }
  const nested = await Promise.all(children.map(child => readDroppedEntry(child, relativePath, false)));
  return nested.flat();
}

async function collectDroppedItems(dataTransfer) {
  const items = Array.from(dataTransfer.items || []);
  const collected = [];
  let folderName = "";
  for (const item of items) {
    const entry = typeof item.webkitGetAsEntry === "function" ? item.webkitGetAsEntry() : null;
    if (entry) {
      if (entry.isDirectory && !folderName) folderName = entry.name;
      collected.push(...await readDroppedEntry(entry, "", entry.isDirectory));
    } else {
      const file = item.getAsFile && item.getAsFile();
      if (file) collected.push({ file, path: file.name });
    }
  }
  if (!collected.length) {
    for (const file of Array.from(dataTransfer.files || [])) collected.push({ file, path: file.name });
  }
  return { files: collected, folderName };
}

async function createZipFromFiles(files, folderName, note) {
  const list = Array.from(files || []);
  if (!list.length) throw new Error("A pasta selecionada está vazia.");
  const { default: JSZip } = await import("https://esm.sh/jszip@3.10.1");
  const zip = new JSZip();
  let totalBytes = 0;
  const paths = list.map(file => {
    const parts = (file.webkitRelativePath || file.name).split("/").filter(Boolean);
    if (parts.length > 1) parts.shift();
    return { file, path: parts.join("/") || file.name };
  });
  for (const item of paths) {
    totalBytes += item.file.size;
    if (totalBytes > 500 * 1024 * 1024) throw new Error("A pasta ultrapassa 500 MB descompactada.");
    zip.file(item.path, item.file);
  }
  if (!paths.some(item => item.path.toLowerCase().endsWith(".dll"))) throw new Error("A pasta não contém nenhuma DLL. Selecione a pasta completa do plugin do EHR, já extraída pelo WinRAR.");
  if (note) note.textContent = "Compactando " + paths.length + " arquivo(s) da pasta…";
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 3 } });
  const baseName = String(folderName || "SunDash-Mod").replace(/[^a-zA-Z0-9._-]/g, "_");
  return new File([blob], baseName + ".zip", { type: "application/zip" });
}
function assignSelectedFile(input, file) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

const dropZone = document.getElementById("mod-drop-zone");
if (dropZone) {
  const input = document.getElementById("mod-file");
  const folderInput = document.getElementById("mod-folder");
  const folderButton = document.getElementById("mod-select-folder");
  const note = document.getElementById("upload-status");
  if (folderButton && folderInput) folderButton.addEventListener("click", () => folderInput.click());
  if (folderInput && input) folderInput.addEventListener("change", async () => {
    try {
      const files = Array.from(folderInput.files || []);
      if (!files.length) return;
      if (note) note.textContent = "Lendo a pasta selecionada…";
      const folderName = (files[0].webkitRelativePath || files[0].name).split("/")[0] || "SunDash-Mod";
      const selected = await createZipFromFiles(files, folderName, note);
      if (selected.size > 100 * 1024 * 1024) throw new Error("O pacote ficou maior que 100 MB depois de compactado.");
      assignSelectedFile(input, selected);
      if (note) note.textContent = "Pasta preparada: " + selected.name + " (" + Math.ceil(selected.size / 1024 / 1024) + " MB). Preencha os dados e publique.";
    } catch (error) {
      if (note) note.textContent = error && error.message ? error.message : "Não foi possível preparar a pasta selecionada.";
    } finally { folderInput.value = ""; }
  });
  const setDropState = (active) => dropZone.classList.toggle("drag-active", active);
  dropZone.addEventListener("click", () => input && input.click());
  dropZone.addEventListener("keydown", event => {
    if ((event.key === "Enter" || event.key === " ") && input) {
      event.preventDefault();
      input.click();
    }
  });
  ["dragenter", "dragover"].forEach(type => dropZone.addEventListener(type, event => {
    event.preventDefault();
    event.stopPropagation();
    setDropState(true);
  }));
  ["dragleave", "dragend"].forEach(type => dropZone.addEventListener(type, event => {
    event.preventDefault();
    event.stopPropagation();
    if (!dropZone.contains(event.relatedTarget)) setDropState(false);
  }));
  dropZone.addEventListener("drop", async event => {
    event.preventDefault();
    event.stopPropagation();
    setDropState(false);
    if (!input) return;
    try {
      if (note) note.textContent = "Lendo a pasta e preparando o pacote…";
      const dropped = await collectDroppedItems(event.dataTransfer);
      if (!dropped.files.length) throw new Error("Não encontrei arquivos dentro do item arrastado.");
      let selected;
      const isSingleFile = dropped.files.length === 1 && !dropped.folderName;
      if (isSingleFile && /\.(dll|zip)$/i.test(dropped.files[0].file.name)) {
        selected = dropped.files[0].file;
      } else {
        const folderFiles = dropped.files.map(item => {
          Object.defineProperty(item.file, "webkitRelativePath", { configurable: true, value: item.path });
          return item.file;
        });
        selected = await createZipFromFiles(folderFiles, dropped.folderName || "SunDash-Mod", note);
      }
      if (selected.size > 100 * 1024 * 1024) throw new Error("O pacote ficou maior que o limite de 100 MB. Reduza os arquivos e tente novamente.");
      assignSelectedFile(input, selected);
      if (note) note.textContent = "Pacote pronto: " + selected.name + " (" + Math.ceil(selected.size / 1024 / 1024) + " MB). Preencha os dados e publique.";
    } catch (error) {
      if (note) note.textContent = error && error.message ? error.message : "Não foi possível preparar a pasta arrastada.";
    }
  });
}

document.addEventListener("submit", async (event) => {
  const form = event.target;
  if (!form || form.id !== "mod-form") return;
  event.preventDefault();
  const fileInput = form.querySelector("#mod-file");
  const file = fileInput && fileInput.files && fileInput.files[0];
  const name = form.querySelector("#mod-name").value.trim();
  const detail = form.querySelector("#mod-detail").value.trim();
  const version = form.querySelector("#mod-version").value.trim() || "—";
  const kind = form.querySelector("#mod-kind").value;
  const platformChoice = form.querySelector("#mod-platforms")?.value || "both";
  const platforms = platformChoice === "both" ? ["android","windows"] : [platformChoice];
  const required = form.querySelector("#mod-required")?.checked === true;
  const button = form.querySelector('button[type="submit"]');
  const note = form.querySelector("#upload-status");
  if (!file || !name || !detail || !platforms.length) { if(note) note.textContent = "Preencha os campos, escolha o arquivo e selecione ao menos uma plataforma."; return; }
  const allowed = /\.(dll|zip)$/i;
  if (!allowed.test(file.name)) { if(note) note.textContent = "Formato inválido. Envie uma DLL de plugin ou um pacote ZIP."; return; }
  if (file.size > 100 * 1024 * 1024) { if(note) note.textContent = "O arquivo ultrapassa o limite de 100 MB."; return; }
  button.disabled = true;
  button.textContent = "Enviando arquivo…";
  if(note) note.textContent = "Preparando envio seguro…";
  try {
    const result = await upload("mods/files/" + Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g,"_"), file, {
      access:"private",
      handleUploadUrl:"/api/mod-upload",
      multipart:true,
      clientPayload:JSON.stringify({name,detail,version,kind,fileName:file.name,platforms,required}),
      onUploadProgress:({percentage})=>{ if(note) note.textContent = "Enviando: " + Math.round(percentage) + "%"; }
    });
    if(note) note.textContent = "Arquivo enviado! Registrando no catálogo…";
    const registered = await fetch("/api/mod-register", {
      method:"POST",
      credentials:"same-origin",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({pathname:result.pathname,name,detail,version,kind,fileName:file.name,platforms,required})
    });
    const registeredText = await registered.text();
    let registeredData;
    try {
      registeredData = JSON.parse(registeredText);
    } catch (_) {
      const detail = registered.status >= 500
        ? "O servidor SunDash falhou ao registrar o mod (HTTP " + registered.status + ")."
        : "O servidor retornou uma resposta inválida ao registrar o mod (HTTP " + registered.status + ").";
      throw new Error(detail + " O arquivo pode ter sido enviado, mas não entrou no catálogo.");
    }
    if (!registered.ok) throw new Error(registeredData.error || "O arquivo subiu, mas não foi possível registrá-lo no catálogo.");
    const verify = await fetch("/api/mods",{cache:"no-store"});
    if (!verify.ok) throw new Error("Arquivo enviado, mas não foi possível atualizar o catálogo.");
    const verifyText = await verify.text();
    let data;
    try {
      data = JSON.parse(verifyText);
    } catch (_) {
      throw new Error("O mod foi registrado, mas o catálogo retornou uma resposta inválida. Atualize a página e confira a aba Mods.");
    }
    if (!Array.isArray(data.mods) || !data.mods.some(m=>m.id===registeredData.mod.id)) {
      throw new Error("O arquivo foi enviado. Aguarde alguns segundos e atualize a página para aparecer no catálogo.");
    }
    window.dispatchEvent(new CustomEvent("sundash:mods-updated",{detail:data.mods}));
    if(note) note.textContent = "Mod publicado com sucesso! Ele já aparece na área Mods.";
    form.reset();
    button.textContent = "Publicado ✓";
  } catch(error) {
    if(note) note.textContent = error.message || "Não foi possível enviar o mod.";
    button.disabled = false;
    button.textContent = "Publicar mod";
  }
});
