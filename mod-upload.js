import { upload } from "https://esm.sh/@vercel/blob@2.3.0/client";

function formatSize(bytes) {
  if (!Number.isFinite(bytes)) return "";
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + " KB";
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function bindDropzone(form) {
  const input = form.querySelector("#mod-file");
  const zone = form.querySelector("#mod-dropzone");
  const label = form.querySelector("#mod-file-selected");
  if (!input || !zone || !label || zone.dataset.bound === "1") return;
  zone.dataset.bound = "1";

  const showFile = file => {
    if (!file) { label.textContent = "Nenhum arquivo selecionado"; return; }
    label.textContent = file.name + " · " + formatSize(file.size);
  };
  input.addEventListener("change", () => showFile(input.files && input.files[0]));

  ["dragenter", "dragover"].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.add("is-dragover");
  }));
  ["dragleave", "dragend"].forEach(type => zone.addEventListener(type, event => {
    event.preventDefault();
    event.stopPropagation();
    if (!zone.contains(event.relatedTarget)) zone.classList.remove("is-dragover");
  }));
  zone.addEventListener("drop", event => {
    event.preventDefault();
    event.stopPropagation();
    zone.classList.remove("is-dragover");
    const files = event.dataTransfer && event.dataTransfer.files;
    if (!files || !files.length) return;
    const file = files[0];
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.files = transfer.files;
    showFile(file);
    if (files.length > 1) {
      const note = form.querySelector("#upload-status");
      if (note) note.textContent = "Por enquanto, envie um arquivo de mod por vez.";
    }
  });
}

document.addEventListener("dragover", event => {
  if (event.dataTransfer) event.preventDefault();
});
document.addEventListener("drop", event => {
  if (!event.target.closest || !event.target.closest("#mod-dropzone")) event.preventDefault();
});

document.addEventListener("submit", async event => {
  const form = event.target;
  if (!form || form.id !== "mod-form") return;
  event.preventDefault();
  bindDropzone(form);
  const fileInput = form.querySelector("#mod-file");
  const file = fileInput && fileInput.files && fileInput.files[0];
  const name = form.querySelector("#mod-name").value.trim();
  const detail = form.querySelector("#mod-detail").value.trim();
  const version = form.querySelector("#mod-version").value.trim() || "—";
  const kind = form.querySelector("#mod-kind").value;
  const button = form.querySelector('button[type="submit"]');
  const note = form.querySelector("#upload-status");
  if (!file || !name || !detail) { if(note) note.textContent = "Preencha os campos e selecione ou arraste o arquivo do mod."; return; }
  if (!/\.(dll|zip|json|7z)$/i.test(file.name)) { if(note) note.textContent = "Formato inválido. Envie DLL, ZIP, JSON ou 7Z."; return; }
  if (file.size > 250 * 1024 * 1024) { if(note) note.textContent = "O arquivo ultrapassa o limite de 250 MB."; return; }
  button.disabled = true;
  button.textContent = "Enviando arquivo…";
  if(note) note.textContent = "Preparando envio seguro…";
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const result = await upload("mods/files/" + Date.now() + "-" + safeName, file, {
      access: "private",
      handleUploadUrl: "/api/mod-upload",
      multipart: true,
      clientPayload: JSON.stringify({name,detail,version,kind,fileName:file.name}),
      onUploadProgress: ({percentage}) => { if(note) note.textContent = "Enviando: " + Math.round(percentage) + "%"; }
    });
    if(note) note.textContent = "Arquivo enviado! Registrando no catálogo…";
    const registered = await fetch("/api/mod-register", {
      method: "POST",
      credentials: "same-origin",
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify({pathname:result.pathname,name,detail,version,kind,fileName:file.name})
    });
    const registeredData = await registered.json();
    if (!registered.ok) throw new Error(registeredData.error || "O arquivo subiu, mas não foi possível registrá-lo no catálogo.");
    const verify = await fetch("/api/mods", {cache:"no-store"});
    if (!verify.ok) throw new Error("Arquivo enviado, mas não foi possível atualizar o catálogo.");
    const data = await verify.json();
    if (!Array.isArray(data.mods) || !data.mods.some(m => m.id === registeredData.mod.id)) {
      throw new Error("O arquivo foi enviado. Atualize a página para verificar a publicação.");
    }
    window.dispatchEvent(new CustomEvent("sundash:mods-updated", {detail:data.mods}));
    if(note) note.textContent = "Mod publicado com sucesso! Ele já aparece na área Mods.";
    form.reset();
    const selected = form.querySelector("#mod-file-selected");
    if (selected) selected.textContent = "Nenhum arquivo selecionado";
    button.textContent = "Publicado ✓";
  } catch(error) {
    if(note) note.textContent = error.message || "Não foi possível enviar o mod.";
    button.disabled = false;
    button.textContent = "Publicar mod";
  }
});

document.addEventListener("change", event => {
  if (event.target && event.target.id === "mod-file") {
    const form = event.target.closest("#mod-form");
    if (form) bindDropzone(form);
  }
});
document.addEventListener("click", event => {
  const form = event.target.closest && event.target.closest("#mod-form");
  if (form) bindDropzone(form);
});
