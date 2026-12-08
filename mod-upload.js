import { upload } from "https://esm.sh/@vercel/blob@2.3.0/client";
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
  const platformChoice = form.querySelector("#mod-platforms")?.value || "android";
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
