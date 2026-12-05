(() => {
  const $ = (s) => document.querySelector(s);
  const state = { area: "guest", tab: "Início", suggestions: [], suggestionsLoaded: false, mods: [], modsLoaded: false, modsLoading: false, activeMods: JSON.parse(localStorage.getItem("sundash-active-mods") || "[]") };
  const guestTabs = ["Início", "Mods", "Jogar", "Sugestões", "Perfil", "Configurações"];
  const hostTabs = ["Visão geral", "Gerenciar mods", "Publicar mod", "Sugestões", "Solicitações"];
  const icons = {"Início":"⌂","Mods":"✦","Jogar":"▶","Sugestões":"✎","Perfil":"◉","Configurações":"⚙","Visão geral":"▦","Publicar mod":"＋","Solicitações":"↗","Gerenciar mods":"✦"};
  const navigation = $("#navigation");
  const content = $("#content");
  const title = $("#page-title");
  const kicker = $("#page-kicker");
  const toast = $("#toast");
  let adminAuthenticated = false;
  let pendingSharedUrl = "";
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
    <div class="grid"><article class="stat-card"><span class="stat-icon">✦</span><strong>${state.mods.length}</strong><span>Mods publicados</span></article><article class="stat-card"><span class="stat-icon">✎</span><strong>${state.suggestions.length}</strong><span>Sugestões enviadas nesta sessão</span></article><article class="stat-card"><span class="stat-icon">☀</span><strong>1.1.0</strong><span>Versão do SunDash</span></article></div>
    <section class="panel"><h3>Novidades</h3><p>Estamos preparando o espaço para receber os primeiros mods e ideias da comunidade. Use a aba <b>Mods</b> para acompanhar as publicações e <b>Sugestões</b> para mandar sua ideia.</p></section>`;
  }
  function isModActive(id) { return state.activeMods.includes(id); }
  function toggleMod(id) {
    state.activeMods = isModActive(id) ? state.activeMods.filter(value => value !== id) : [...state.activeMods, id];
    localStorage.setItem("sundash-active-mods", JSON.stringify(state.activeMods));
    render();
  }
  function mods() {
    if (!state.mods.length) return `<div class="empty-state"><div class="empty-icon">✦</div><h3>Nenhum mod publicado ainda</h3><p>Quando o Host publicar mods, eles aparecerão aqui para você ativar ou desativar.</p></div>`;
    return `<div class="section-heading"><div><h2>Biblioteca de mods</h2><p>Ative os mods que deseja selecionar para sua próxima partida.</p></div><button class="button-secondary" id="refresh-mods" type="button">Atualizar</button></div><div class="grid">${state.mods.map(m => { const active=isModActive(m.id); return `<article class="mod-card"><span class="tag">${escapeHtml(m.kind || "MOD")} · VERSÃO ${escapeHtml(m.version || "—")}</span><h3 style="margin-top:12px">${escapeHtml(m.name)}</h3><p>${escapeHtml(m.detail)}</p><small class="mod-file-name">${escapeHtml(m.fileName || "Pacote do mod")}</small><button class="${active ? "button-secondary" : "button-primary"} mod-toggle" type="button" data-mod-toggle="${escapeHtml(m.id)}">${active ? "✓ Ativado · Desativar" : "Ativar mod"}</button><small class="form-note mod-state-note">${active ? "Selecionado na aba Jogar" : "Ainda não selecionado"}</small></article>`; }).join("")}</div><p class="form-note" style="margin-top:16px">A seleção fica salva neste dispositivo. O carregamento do mod dentro do jogo ainda depende da integração nativa compatível.</p>`;
  }
  function play() {
    const active=state.mods.filter(m=>isModActive(m.id)), inactive=state.mods.filter(m=>!isModActive(m.id));
    const list=(items,enabled)=>items.length ? `<div class="list">${items.map(m=>`<article class="list-item play-mod-row"><div><strong>${escapeHtml(m.name)}</strong><p>${escapeHtml(m.detail)}</p></div><span class="tag">${enabled?"ATIVADO":"DESATIVADO"}</span></article>`).join("")}</div>` : `<p class="form-note">${enabled?"Nenhum mod ativado.":"Nenhum mod desativado."}</p>`;
    return `<section class="hero play-hero"><p class="eyebrow">CENTRAL DE JOGO</p><h2>Pronto para jogar?</h2><p>Confira os mods selecionados e abra o Among Us instalado neste dispositivo.</p><div class="hero-actions"><button class="button-primary" id="launch-among-us" type="button">▶ Abrir Among Us</button><button class="button-secondary" data-go="Mods" type="button">Gerenciar mods</button></div><p id="launch-status" class="form-note" style="margin-top:14px">Status do loader: em teste. O site gerencia a biblioteca; a inicialização do FusionCore acontece no APK Android. A seleção de mods ainda não garante que os plugins foram carregados.</p><p class="form-note">Se o jogo voltar para o launcher ou para a tela de login, isso indica que a inicialização nativa não terminou. Anote a última mensagem exibida no FusionCore.</p></section><section class="panel"><h3>Mods ativados · ${active.length}</h3>${list(active,true)}</section><section class="panel"><h3>Mods desativados</h3>${list(inactive,false)}</section>`;
  }
  async function loadMods() {
    if (state.modsLoading || state.modsLoaded) return;
    state.modsLoading = true;
    try {
      const response = await fetch("/api/mods",{cache:"no-store"});
      if (!response.ok) throw new Error("Falha ao carregar mods");
      const data = await response.json();
      state.mods = Array.isArray(data.mods) ? data.mods : [];
      state.modsLoaded = true;
      render();
    } catch(error) { state.modsLoaded = false; notify("Não foi possível carregar os mods publicados."); }
    finally { state.modsLoading = false; }
  }
  function suggestions() {
    const items = publicSuggestionsList("Sugestões da comunidade");
    return `<section class="panel"><h3>Compartilhe sua ideia</h3><p>Tem uma sugestão para melhorar a comunidade? Escreva abaixo.</p><form id="suggestion-form" class="form-grid" style="margin-top:18px"><div class="field"><label for="suggestion-name">Seu nome</label><input id="suggestion-name" minlength="2" maxlength="32" pattern=".*\\S.*" required autocomplete="nickname" placeholder="Digite seu nome (2 a 32 caracteres)"></div><div class="field"><label for="suggestion">Descrição da sugestão</label><textarea id="suggestion" maxlength="600" required placeholder="Descreva sua ideia para o SunDash..."></textarea></div><button class="button-primary" type="submit">Enviar sugestão</button><span id="suggestion-status" class="form-note" role="status">Nome obrigatório (2 a 32 caracteres) e descrição obrigatória.</span></form></section>${items}`;
  }
  function settings() {
    return `<section class="panel settings-panel"><p class="eyebrow">PREFERÊNCIAS</p><h3>Conta Among Us</h3><p>O SunDash não precisa receber sua senha nem um link com token. A autenticação da conta acontece no próprio Among Us, usando a conta da plataforma conectada ao aparelho (Google Play no Android).</p><div class="settings-row"><div><strong>Entrar no Among Us</strong><small>Abra o jogo pelo SunDash. Se o Google Play estiver conectado, o Among Us tentará entrar automaticamente. O estado real da conta aparece dentro do jogo.</small></div><button class="button-primary" id="settings-open-game" type="button">Abrir Among Us</button></div><div class="settings-row"><div><strong>Vincular plataformas</strong><small>Use o site oficial da Innersloth para unir contas e progresso entre plataformas. Essa operação é feita diretamente no site da Innersloth, não no SunDash.</small></div><a class="button-secondary" href="https://accounts.innersloth.com/account-management" target="_blank" rel="noopener noreferrer" style="text-decoration:none">Account Management ↗</a></div><p class="form-note">Importante: o SunDash não oferece login próprio da Innersloth e não pode confirmar sua identidade. Nunca cole tokens, senhas ou links privados aqui.</p></section>`;
  }
  function profile() {
    return `<section class="panel"><h3>Perfil de convidado</h3><p>Você está navegando como convidado. Não é necessário criar uma conta para explorar o SunDash.</p><div class="list-item" style="margin-top:16px"><span class="tag">CONVIDADO</span><p>Seu perfil completo e sincronização de dados poderão ser adicionados em uma próxima atualização.</p></div></section>`;
  }
  function hostOverview() {
    return `<section class="hero"><p class="eyebrow">PAINEL DO HOST</p><h2>Olá, Host <span class="cyan">☀</span></h2><p>Gerencie as publicações e acompanhe as ideias enviadas pela comunidade SunDash.</p><div class="hero-actions"><button class="button-primary" data-go="Publicar mod">＋ Publicar um mod</button><button class="button-secondary" data-go="Gerenciar mods">Gerenciar mods</button><button class="button-secondary" data-go="Sugestões">Ver sugestões</button></div></section><div class="grid"><article class="stat-card"><span class="stat-icon">✦</span><strong>${state.mods.length}</strong><span>Mods publicados</span></article><article class="stat-card"><span class="stat-icon">✎</span><strong>${state.suggestions.length}</strong><span>Sugestões recebidas nesta sessão</span></article><article class="stat-card"><span class="stat-icon">↗</span><strong>0</strong><span>Solicitações pendentes</span></article></div><section class="panel"><h3>Área de gerenciamento</h3><p>Use o menu para publicar, remover mods ou revisar as sugestões da comunidade.</p></section>`;
  }
  function publish() {
    return `<section class="panel"><h3>Publicar novo mod</h3><p>Escolha o arquivo diretamente do celular ou computador. Somente o Host pode publicar.</p><form id="mod-form" class="form-grid" style="margin-top:18px"><div class="field"><label for="mod-name">Nome do mod</label><input id="mod-name" maxlength="70" required placeholder="Ex.: EHR — Mod de funções"></div><div class="field"><label for="mod-kind">Tipo de mod</label><select id="mod-kind" required><option value="Mod de funções (EHR)">Mod de funções (EHR)</option><option value="DLL / Plugin">DLL / Plugin</option><option value="Pacote de funções">Pacote de funções</option><option value="Configuração">Configuração</option></select></div><div class="field"><label for="mod-version">Versão</label><input id="mod-version" maxlength="20" placeholder="Ex.: 1.0.0"></div><div class="field"><label for="mod-detail">Descrição</label><textarea id="mod-detail" maxlength="400" required placeholder="Descreva as funções e compatibilidade do mod..."></textarea></div><div class="field"><label for="mod-file">Arquivo do mod</label><input id="mod-file" type="file" accept=".dll,.zip,.json,.7z,application/zip,application/json,application/octet-stream" required><small>Formatos aceitos: DLL, ZIP, JSON e 7Z · Até 250 MB</small></div><button class="button-primary" type="submit">Escolher e publicar mod</button><span id="upload-status" class="form-note">O seletor abrirá os arquivos deste dispositivo. O envio será feito para o armazenamento do SunDash.</span><p class="form-note">Arquivos enviados ficam disponíveis para download; o site não executa DLLs nem injeta mods no Among Us.</p></form></section>`;
  }
  function hostMods() {
    if (!state.mods.length) return `<div class="empty-state"><div class="empty-icon">✦</div><h3>Nenhum mod publicado</h3><p>Quando você publicar um mod, poderá removê-lo por aqui.</p><button class="button-primary" data-go="Publicar mod">＋ Publicar mod</button></div>`;
    return `<div class="section-heading"><div><h2>Mods publicados</h2><p>Somente o Host pode remover publicações do catálogo.</p></div><button class="button-secondary" id="refresh-mods" type="button">Atualizar</button></div><div class="grid">${state.mods.map(m => `<article class="mod-card"><span class="tag">${escapeHtml(m.kind || "MOD")} · VERSÃO ${escapeHtml(m.version || "—")}</span><h3 style="margin-top:12px">${escapeHtml(m.name)}</h3><p>${escapeHtml(m.detail)}</p><small class="mod-file-name">${escapeHtml(m.fileName || "Pacote do mod")}</small><button class="button-secondary mod-delete" type="button" data-delete-mod="${escapeHtml(m.id)}">Remover publicação</button></article>`).join("")}</div>`;
  }
  function hostSuggestions() {
    return publicSuggestionsList("Sugestões da comunidade", true);
  }
  function publicSuggestionsList(heading, allowDelete = false) {
    const items = state.suggestions.length ? `<div class="list">${state.suggestions.map(s => `<article class="list-item"><span class="tag">SUGESTÃO DA COMUNIDADE</span><strong>${escapeHtml(s.name || "Visitante")}</strong><p>${escapeHtml(s.text)}</p><small>${s.createdAt ? new Date(s.createdAt).toLocaleString("pt-BR") : ""}</small>${allowDelete ? `<button class="button-secondary suggestion-delete" type="button" data-delete-suggestion="${escapeHtml(s.id)}">Apagar mensagem</button>` : ""}</article>`).join("")}</div>` : `<div class="empty-state"><div class="empty-icon">✎</div><h3>Nenhuma sugestão ainda</h3><p>Quando alguém enviar uma ideia, ela aparecerá aqui para todos.</p></div>`;
    return `<div class="section-heading"><div><h2>${heading}</h2><p>Todos podem ver as ideias enviadas pela comunidade.</p></div><button class="button-secondary" id="refresh-suggestions" type="button">Atualizar</button></div>${items}`;
  }
  async function loadAdminSuggestions() {
    try {
      const response = await fetch("/api/suggestions", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível carregar");
      const data = await response.json();
      state.suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
      state.suggestionsLoaded = true;
      if (state.tab === "Sugestões") render();
    } catch (error) { notify("Não foi possível atualizar as sugestões."); }
  }
  function requests() {
    return `<div class="empty-state"><div class="empty-icon">↗</div><h3>Nenhuma solicitação pendente</h3><p>As solicitações da comunidade aparecerão aqui quando esse recurso estiver conectado a um sistema de contas.</p></div>`;
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function render() {
    renderNav(); title.textContent = state.tab; kicker.textContent = state.area === "guest" ? "BEM-VINDO AO SUNDASH" : "GERENCIAMENTO DA COMUNIDADE";
    const views = state.area === "guest" ? {"Início":home,"Mods":mods,"Jogar":play,"Sugestões":suggestions,"Perfil":profile,"Configurações":settings} : {"Visão geral":hostOverview,"Gerenciar mods":hostMods,"Publicar mod":publish,"Sugestões":hostSuggestions,"Solicitações":requests};
    content.innerHTML = (views[state.tab] || home)();
    content.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => setTab(btn.dataset.go)));
    const settingsOpenGame = $("#settings-open-game");
    if (settingsOpenGame) settingsOpenGame.addEventListener("click", () => {
      const launchButton = document.querySelector("#launch-among-us");
      if (launchButton) launchButton.click();
      else { setTab("Jogar"); setTimeout(() => document.querySelector("#launch-among-us")?.click(), 0); }
    });
    if (state.tab === "Sugestões" && !state.suggestionsLoaded) loadAdminSuggestions();
    const refreshSuggestions = $("#refresh-suggestions");
    if (refreshSuggestions) refreshSuggestions.addEventListener("click", () => { state.suggestionsLoaded=false; loadAdminSuggestions(); });
    content.querySelectorAll("[data-delete-suggestion]").forEach(button => button.addEventListener("click", async () => {
      const id = button.dataset.deleteSuggestion;
      if (!id || !window.confirm("Apagar esta sugestão permanentemente?")) return;
      button.disabled = true;
      button.textContent = "Apagando…";
      try {
        const response = await fetch("/api/suggestions", {method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Não foi possível apagar.");
        state.suggestions = state.suggestions.filter(item => item.id !== id);
        render();
        notify("Sugestão apagada.");
      } catch(error) { button.disabled = false; button.textContent = "Apagar mensagem"; notify(error.message || "Falha ao apagar sugestão."); }
    }));
    const sf = $("#suggestion-form");
    if (sf) sf.addEventListener("submit", async e => { e.preventDefault(); const value=$("#suggestion").value.trim(); const author=$("#suggestion-name").value.trim(); const status=$("#suggestion-status"); if(author.length<2||author.length>32){if(status)status.textContent="Digite um nome válido com pelo menos 2 caracteres."; $("#suggestion-name").focus(); return;} if(value.length<3||value.length>600){if(status)status.textContent="A descrição deve ter entre 3 e 600 caracteres."; $("#suggestion").focus(); return;} const submit=sf.querySelector("button[type=submit]"); if(status)status.textContent="Enviando sua sugestão…"; submit.disabled=true; submit.textContent="Enviando..."; try { const response=await fetch("/api/suggestions",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:author,text:value})}); const data=await response.json(); if(!response.ok) throw new Error(data.error || "Falha no envio"); state.suggestions.unshift(data.suggestion); state.suggestionsLoaded=true; render(); notify("Sugestão publicada para toda a comunidade!"); } catch(error) { submit.disabled=false; submit.textContent="Enviar sugestão"; notify(error.message || "Não foi possível enviar a sugestão."); } });
    if ((state.tab === "Mods" || state.tab === "Jogar") && !state.modsLoaded) loadMods();
    if (state.area === "host" && !state.modsLoaded) loadMods();
    window.addEventListener("sundash:mods-updated", event => { state.mods = event.detail || []; state.modsLoaded = true; notify("Mod publicado no catálogo!"); });
    
  }
  document.addEventListener("click", async event => {
    const deleteMod=event.target.closest("[data-delete-mod]");
    if(deleteMod){
      if(!adminAuthenticated || state.area!=="host"){notify("Apenas o Host pode remover mods.");return;}
      const id=deleteMod.getAttribute("data-delete-mod");
      if(!id || !confirm("Remover este mod do catálogo? O arquivo também será apagado do armazenamento.")) return;
      deleteMod.disabled=true; deleteMod.textContent="Removendo…";
      try{
        const response=await fetch("/api/mod-delete",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
        const data=await response.json(); if(!response.ok) throw new Error(data.error || "Não foi possível remover o mod.");
        state.mods=state.mods.filter(item=>item.id!==id); state.activeMods=state.activeMods.filter(value=>value!==id); localStorage.setItem("sundash-active-mods",JSON.stringify(state.activeMods)); state.modsLoaded=true; render(); notify("Mod removido do catálogo.");
      }catch(error){deleteMod.disabled=false;deleteMod.textContent="Remover publicação";notify(error.message || "Falha ao remover mod.");}
      return;
    }
    const toggle=event.target.closest("[data-mod-toggle]");
    if(toggle){toggleMod(toggle.getAttribute("data-mod-toggle"));return;}
    const launch=event.target.closest("#launch-among-us");
    if(launch){
      const status=document.querySelector("#launch-status");
      launch.disabled=true;launch.textContent="Abrindo Among Us…";
      try{
        if(window.SunDashNative && typeof window.SunDashNative.openAmongUs==="function"){
          const result=window.SunDashNative.openAmongUs();
          if (result === "loader_opened") {
            if (status) status.textContent = "FusionCore foi iniciado. Isso confirma a abertura do bootstrap, mas ainda não garante que o Among Us terminou de carregar.";
            notify("Iniciando Among Us pelo FusionCore…");
          } else if (result === "opened") {
            if (status) status.textContent = "Among Us foi aberto diretamente. Esta rota não inicia o FusionCore nem carrega DLLs.";
            notify("Abrindo Among Us…");
          } else if (result === "launch_failed") {
            if (status) status.textContent = "O Android não conseguiu iniciar o FusionCore. Verifique a instalação do SunDash.";
            notify("Falha ao iniciar o FusionCore.");
          } else {
            if (status) status.textContent = "Among Us não foi encontrado. Instale o jogo pela Google Play e tente novamente.";
            notify("Among Us não está instalado neste dispositivo.");
          }
        }else{
          if(status)status.textContent="A abertura direta está disponível no APK Android. No PC, abra Among Us normalmente; integração de mods para Windows ainda não está pronta.";
          notify("Use o APK SunDash no Android para abrir o jogo pelo launcher.");
        }
      }catch(error){if(status)status.textContent="Não foi possível abrir o jogo neste dispositivo.";notify("Falha ao abrir Among Us.");}
      finally{launch.disabled=false;launch.textContent="▶ Abrir Among Us";}
    }

    const refreshMods = event.target.closest("#refresh-mods");
    if (refreshMods) { refreshMods.disabled = true; refreshMods.textContent = "Atualizando…"; state.modsLoaded = false; await loadMods(); return; }
    const refreshSuggestions = event.target.closest("#refresh-suggestions");
    if (refreshSuggestions) { refreshSuggestions.disabled = true; refreshSuggestions.textContent = "Atualizando…"; await loadAdminSuggestions(); return; }
    const deleteButton = event.target.closest("[data-delete-suggestion]");
    if (deleteButton) {
      if (!adminAuthenticated || state.area !== "host") { notify("Apenas o Host pode apagar mensagens."); return; }
      const id = deleteButton.getAttribute("data-delete-suggestion");
      if (!id || !confirm("Tem certeza de que deseja apagar esta sugestão?")) return;
      deleteButton.disabled = true; deleteButton.textContent = "Apagando…";
      try {
        const response = await fetch("/api/suggestions", {method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Não foi possível apagar.");
        state.suggestions = state.suggestions.filter(item => item.id !== id);
        render();
        notify("Mensagem apagada.");
      } catch(error) {
        deleteButton.disabled = false; deleteButton.textContent = "Apagar mensagem";
        notify(error.message || "Falha ao apagar mensagem.");
      }
    }
  });
  document.querySelectorAll("[data-area]").forEach(btn => btn.addEventListener("click", () => { if(btn.dataset.area==="host" && !adminAuthenticated) return; state.area=btn.dataset.area; state.tab=state.area==="guest"?"Início":"Visão geral"; document.querySelectorAll("[data-area]").forEach(b=>b.classList.toggle("active",b===btn)); render(); }));
  function showAdminLogin() {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "admin-login-overlay";
      overlay.innerHTML = `<section class="admin-login-card" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
        <button class="admin-login-close" type="button" aria-label="Fechar">×</button>
        <div class="admin-login-emblem">☀</div>
        <p class="admin-login-kicker">SUNDASH · ÁREA RESTRITA</p>
        <h2 id="admin-login-title">Bem-vindo, Host</h2>
        <p class="admin-login-description">Entre com sua senha para acessar o painel de administração.</p>
        <label for="admin-password-field">Senha de administrador</label>
        <div class="admin-password-wrap"><input id="admin-password-field" type="password" autocomplete="current-password" placeholder="Digite sua senha"><button type="button" class="admin-password-toggle">Mostrar</button></div>
        <button type="button" class="admin-login-submit">Entrar no painel <span>→</span></button>
        <p class="admin-login-footnote">Acesso exclusivo ao responsável pelo SunDash.</p>
      </section>`;
      document.body.appendChild(overlay);
      const input=overlay.querySelector("#admin-password-field");
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;overlay.classList.add("closing");setTimeout(()=>overlay.remove(),150);resolve(value);};
      overlay.querySelector(".admin-login-close").addEventListener("click",()=>finish(null));
      overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null);});
      overlay.querySelector(".admin-password-toggle").addEventListener("click",e=>{const visible=input.type==="password";input.type=visible?"text":"password";e.currentTarget.textContent=visible?"Ocultar":"Mostrar";});
      const submit=()=>{if(!input.value){input.focus();input.classList.add("invalid");return;}finish(input.value);};
      overlay.querySelector(".admin-login-submit").addEventListener("click",submit);
      input.addEventListener("keydown",e=>{if(e.key==="Enter")submit();if(e.key==="Escape")finish(null);});
      input.addEventListener("input",()=>input.classList.remove("invalid"));
      requestAnimationFrame(()=>input.focus());
    });
  }
  const adminButton=$("#admin-login");
  adminButton.addEventListener("click", async () => {
    if(adminAuthenticated) {
      await fetch("/api/admin-login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({logout:true})});
      adminAuthenticated=false; state.area="guest"; state.tab="Início"; adminButton.textContent="Painel admin"; render(); notify("Sessão administrativa encerrada."); return;
    }
    const password = await showAdminLogin();
    if (password === null) return;
    try {
      const response=await fetch("/api/admin-login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
      if(!response.ok) throw new Error("Senha incorreta");
      adminAuthenticated=true; state.area="host"; state.tab="Visão geral"; state.suggestionsLoaded=false; adminButton.textContent="Sair do admin"; render(); loadAdminSuggestions(); notify("Acesso administrativo autorizado.");
    } catch(e) { notify("Acesso negado. Verifique a senha."); }
  });
  $("#profile-shortcut").addEventListener("click", () => { if(state.area==="guest") setTab("Perfil"); else notify("Você está na área do Host."); });
  render();
  loadMods();
})();