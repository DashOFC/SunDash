(() => {
  const $ = (s) => document.querySelector(s);
  const state = { area: "guest", tab: "Início", suggestions: [], mods: [] };
  const guestTabs = ["Início", "Mods", "Sugestões", "Perfil"];
  const hostTabs = ["Visão geral", "Publicar mod", "Sugestões", "Solicitações"];
  const icons = {"Início":"⌂","Mods":"✦","Sugestões":"✎","Perfil":"◉","Visão geral":"▦","Publicar mod":"＋","Solicitações":"↗"};
  const navigation = $("#navigation");
  const content = $("#content");
  const title = $("#page-title");
  const kicker = $("#page-kicker");
  const toast = $("#toast");
  let accountAcknowledged = sessionStorage.getItem("sundash-account-link-ack") === "1";
  let adminAuthenticated = false;
  function showAccountGate() {
    const gate = document.createElement("div");
    gate.id = "account-gate";
    gate.style.cssText = "position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:22px;background:rgba(5,10,22,.96);backdrop-filter:blur(12px)";
    gate.innerHTML = `<section style="width:min(100%,480px);padding:30px;border:1px solid #31516e;border-radius:18px;background:linear-gradient(145deg,#142b48,#0e192a);box-shadow:0 25px 80px #0009;text-align:center;color:#edf4ff;font-family:inherit"><div style="font-size:42px">☀</div><p style="font-size:10px;letter-spacing:2px;color:#66dff3;font-weight:800">SUNDASH · FEITO POR DASH</p><h1 style="font-size:27px;margin:10px 0">Conecte sua conta Among Us</h1><p style="font-size:13px;line-height:1.7;color:#a9bad2">Você será direcionado ao site oficial da Innersloth para vincular suas contas. Faça o login somente no domínio oficial <b>accounts.innersloth.com</b>.</p><a href="https://accounts.innersloth.com/" style="display:block;margin-top:22px;padding:13px;border-radius:9px;background:linear-gradient(110deg,#52def1,#45a9e9);color:#06121f;text-decoration:none;font-weight:800;font-size:13px">Conectar conta oficial ↗</a><button id="account-done" style="width:100%;margin-top:10px;padding:12px;border-radius:9px;border:1px solid #34516e;background:#172b43;color:#d8eaff;font-weight:700">Já concluí a conexão</button><p style="font-size:10px;color:#8193ad;line-height:1.5;margin:14px 0 0">O SunDash não recebe sua senha. Esta confirmação é manual; não verifica sua identidade nem o estado da conta.</p></section>`;
    document.body.appendChild(gate);
    gate.querySelector("#account-done").addEventListener("click", () => {
      accountAcknowledged = true;
      sessionStorage.setItem("sundash-account-link-ack", "1");
      gate.remove();
      render();
    });
  }
  let toastTimer;
  function notify(message) {
    toast.textContent = message; toast.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }
  function tabs() { return state.area === "guest" ? guestTabs : hostTabs; }
  function setTab(tab) { state.tab = tab; render(); }
  function renderNav() {
    navigation.innerHTML = tabs().map(tab => `<button class="nav-button ${state.tab === tab ? "active" : ""}" data-tab="${tab}"><span class="nav-icon">${icons[tab] || "•"}</span>${tab}</button>`).join("");
    navigation.querySelectorAll("[data-tab]").forEach(btn => btn.addEventListener("click", () => setTab(btn.dataset.tab)));
  }
  function home() {
    return `<section class="hero"><p class="eyebrow">SUA COMUNIDADE, SEU ESPAÇO</p><h2>Bem-vindo ao <span class="cyan">SunDash</span> ☀</h2><p>Um espaço para descobrir novidades, acompanhar mods e compartilhar ideias com a comunidade. O projeto está começando — fique por perto!</p><div class="hero-actions"><button class="button-primary" data-go="Mods">Explorar mods <span aria-hidden="true">→</span></button><button class="button-secondary" data-go="Sugestões">Enviar sugestão</button><a class="button-secondary" href="https://github.com/DashOFC/SunDash/releases/download/latest-apk/app-debug.apk" style="text-decoration:none">⬇ Baixar APK</a></div></section>
    <div class="section-heading"><div><h2>Seu painel</h2><p>Um resumo rápido da comunidade SunDash.</p></div></div>
    <div class="grid"><article class="stat-card"><span class="stat-icon">✦</span><strong>${state.mods.length}</strong><span>Mods publicados</span></article><article class="stat-card"><span class="stat-icon">✎</span><strong>${state.suggestions.length}</strong><span>Sugestões enviadas nesta sessão</span></article><article class="stat-card"><span class="stat-icon">☀</span><strong>1.0</strong><span>Versão do SunDash</span></article></div>
    <section class="panel"><h3>Novidades</h3><p>Estamos preparando o espaço para receber os primeiros mods e ideias da comunidade. Use a aba <b>Mods</b> para acompanhar as publicações e <b>Sugestões</b> para mandar sua ideia.</p></section>`;
  }
  function mods() {
    if (!state.mods.length) return `<div class="empty-state"><div class="empty-icon">✦</div><h3>Nenhum mod publicado ainda</h3><p>Assim que o Host publicar os primeiros mods, eles vão aparecer aqui. Volte em breve para conferir as novidades!</p></div>`;
    return `<div class="grid">${state.mods.map(m => `<article class="mod-card"><span class="tag">VERSÃO ${escapeHtml(m.version || "—")}</span><h3 style="margin-top:12px">${escapeHtml(m.name)}</h3><p>${escapeHtml(m.detail)}</p></article>`).join("")}</div>`;
  }
  function suggestions() {
    const items = state.suggestions.length ? `<div class="list">${state.suggestions.map(s => `<article class="list-item"><strong>Sugestão enviada</strong><p>${escapeHtml(s.text)}</p></article>`).join("")}</div>` : `<div class="empty-state"><div class="empty-icon">✎</div><h3>Sua ideia pode aparecer aqui</h3><p>Conte o que você gostaria de ver no SunDash. As sugestões ficam visíveis nesta sessão.</p></div>`;
    return `<section class="panel"><h3>Compartilhe sua ideia</h3><p>Tem uma sugestão para melhorar a comunidade? Escreva abaixo.</p><form id="suggestion-form" class="form-grid" style="margin-top:18px"><div class="field"><label for="suggestion">Sua sugestão</label><textarea id="suggestion" maxlength="600" required placeholder="Queria que o SunDash tivesse..."></textarea></div><button class="button-primary" type="submit">Enviar sugestão</button><span class="form-note">Máximo de 600 caracteres. O envio é demonstrativo e fica salvo nesta sessão.</span></form></section><div class="section-heading"><div><h2>Ideias enviadas</h2><p>Suas contribuições nesta sessão.</p></div></div>${items}`;
  }
  function profile() {
    return `<section class="panel"><h3>Perfil de convidado</h3><p>Você está navegando como convidado. Não é necessário criar uma conta para explorar o SunDash.</p><div class="list-item" style="margin-top:16px"><span class="tag">CONVIDADO</span><p>Seu perfil completo e sincronização de dados poderão ser adicionados em uma próxima atualização.</p></div></section>`;
  }
  function hostOverview() {
    return `<section class="hero"><p class="eyebrow">PAINEL DO HOST</p><h2>Olá, Host <span class="cyan">☀</span></h2><p>Gerencie as publicações e acompanhe as ideias enviadas pela comunidade SunDash.</p><div class="hero-actions"><button class="button-primary" data-go="Publicar mod">＋ Publicar um mod</button><button class="button-secondary" data-go="Sugestões">Ver sugestões</button></div></section><div class="grid"><article class="stat-card"><span class="stat-icon">✦</span><strong>${state.mods.length}</strong><span>Mods cadastrados nesta sessão</span></article><article class="stat-card"><span class="stat-icon">✎</span><strong>${state.suggestions.length}</strong><span>Sugestões recebidas nesta sessão</span></article><article class="stat-card"><span class="stat-icon">↗</span><strong>0</strong><span>Solicitações pendentes</span></article></div><section class="panel"><h3>Área de gerenciamento</h3><p>Use o menu para cadastrar um mod ou revisar as sugestões da comunidade. Nesta versão, os dados são demonstrativos e não são enviados para um servidor.</p></section>`;
  }
  function publish() {
    return `<section class="panel"><h3>Publicar novo mod</h3><p>Adicione as informações do mod para exibi-lo na área de convidados.</p><form id="mod-form" class="form-grid" style="margin-top:18px"><div class="field"><label for="mod-name">Nome do mod</label><input id="mod-name" maxlength="70" required placeholder="Ex.: Among Us — Modo especial"></div><div class="field"><label for="mod-version">Versão</label><input id="mod-version" maxlength="20" placeholder="Ex.: 1.0.0"></div><div class="field"><label for="mod-detail">Descrição</label><textarea id="mod-detail" maxlength="400" required placeholder="Descreva o que esse mod oferece..."></textarea></div><button class="button-primary" type="submit">Publicar mod</button><span class="form-note">Publicação demonstrativa: o mod aparece no painel enquanto esta sessão estiver aberta.</span></form></section>`;
  }
  function hostSuggestions() {
    return state.suggestions.length ? `<div class="list">${state.suggestions.map(s => `<article class="list-item"><span class="tag">NOVA IDEIA</span><p>${escapeHtml(s.text)}</p></article>`).join("")}</div>` : `<div class="empty-state"><div class="empty-icon">✎</div><h3>Nenhuma sugestão por enquanto</h3><p>Quando os convidados enviarem ideias nesta sessão, elas aparecerão aqui.</p></div>`;
  }
  function requests() {
    return `<div class="empty-state"><div class="empty-icon">↗</div><h3>Nenhuma solicitação pendente</h3><p>As solicitações da comunidade aparecerão aqui quando esse recurso estiver conectado a um sistema de contas.</p></div>`;
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function render() {
    if (!accountAcknowledged) { content.innerHTML = ""; navigation.innerHTML = ""; showAccountGate(); return; }
    renderNav(); title.textContent = state.tab; kicker.textContent = state.area === "guest" ? "BEM-VINDO AO SUNDASH" : "GERENCIAMENTO DA COMUNIDADE";
    const views = state.area === "guest" ? {"Início":home,"Mods":mods,"Sugestões":suggestions,"Perfil":profile} : {"Visão geral":hostOverview,"Publicar mod":publish,"Sugestões":hostSuggestions,"Solicitações":requests};
    content.innerHTML = (views[state.tab] || home)();
    content.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => setTab(btn.dataset.go)));
    const sf = $("#suggestion-form");
    if (sf) sf.addEventListener("submit", e => { e.preventDefault(); const value=$("#suggestion").value.trim(); if(!value)return; state.suggestions.unshift({text:value}); render(); notify("Sugestão adicionada!"); });
    const mf = $("#mod-form");
    if (mf) mf.addEventListener("submit", e => { e.preventDefault(); const name=$("#mod-name").value.trim(), detail=$("#mod-detail").value.trim(), version=$("#mod-version").value.trim() || "—"; if(!name||!detail)return; state.mods.unshift({name,detail,version}); setTab("Visão geral"); notify("Mod adicionado ao painel!"); });
  }
  document.querySelectorAll("[data-area]").forEach(btn => btn.addEventListener("click", () => { if(btn.dataset.area==="host" && !adminAuthenticated) return; state.area=btn.dataset.area; state.tab=state.area==="guest"?"Início":"Visão geral"; document.querySelectorAll("[data-area]").forEach(b=>b.classList.toggle("active",b===btn)); render(); }));
  const adminButton=$("#admin-login");
  adminButton.addEventListener("click", async () => {
    if(adminAuthenticated) {
      await fetch("/api/admin-login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({logout:true})});
      adminAuthenticated=false; state.area="guest"; state.tab="Início"; adminButton.textContent="Painel admin"; render(); notify("Sessão administrativa encerrada."); return;
    }
    const password=prompt("Digite a senha do painel administrativo:");
    if(password===null) return;
    try {
      const response=await fetch("/api/admin-login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
      if(!response.ok) throw new Error("Senha incorreta");
      adminAuthenticated=true; state.area="host"; state.tab="Visão geral"; adminButton.textContent="Sair do admin"; render(); notify("Acesso administrativo autorizado.");
    } catch(e) { notify("Acesso negado. Verifique a senha."); }
  });
  $("#profile-shortcut").addEventListener("click", () => { if(state.area==="guest") setTab("Perfil"); else notify("Você está na área do Host."); });
  if (!accountAcknowledged) showAccountGate(); else render();
})();