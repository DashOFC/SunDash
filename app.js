(() => {
  const $ = (s) => document.querySelector(s);
  const state = { area: "guest", tab: "Início", suggestionMode: null, updateRequired: null, updateOverlayOpen: false, suggestions: [], suggestionsLoaded: false, diagnostics: [], diagnosticsLoaded: false, diagnosticsLoading: false, mods: [], modsLoaded: false, modsLoading: false, modsError: "", modsWarning: 0, desktopDetectedSource: (() => { try { return JSON.parse(localStorage.getItem("sundash-desktop-detected-source") || "null"); } catch (_) { return null; } })(), desktopDetectedInstallations: [], desktopDetectionLoading: false, desktopProfileMessage: "A detecção ainda não foi executada neste computador.", desktopPreferredSource: "", desktopPreferredLoading: false, activeMods: JSON.parse(localStorage.getItem("sundash-active-mods") || "[]") };
  if (window.SunDashDesktop) {
    document.documentElement.classList.add("desktop-app");
    const desktopVersionLabel = document.querySelector("#sundash-version-label");
    if (desktopVersionLabel) desktopVersionLabel.textContent = "v1.0.11 · Feito por Dash";
  }
  const isLauncherEnvironment = Boolean(window.SunDashNative || window.SunDashDesktop);
  const notificationBell = $("#notification-bell");
  if (notificationBell) notificationBell.hidden = !isLauncherEnvironment;
  const guestTabs = window.SunDashNative || window.SunDashDesktop ? ["Início", "Mods", "Jogar", "Sugestões", "Perfil", "Configurações"] : ["Início", "Download", "Mods", "Jogar", "Sugestões", "Perfil", "Configurações"];
  const hostTabs = ["Visão geral", "Gerenciar mods", "Publicar mod", "Notificações", "Sugestões", "Solicitações", "Diagnósticos"];
  const icons = {"Início":"⌂","Download":"⬇","Mods":"✦","Jogar":"▶","Sugestões":"✎","Perfil":"◉","Configurações":"⚙","Visão geral":"▦","Publicar mod":"＋","Solicitações":"↗","Gerenciar mods":"✦","Diagnósticos":"⌕"};
  const navigation = $("#navigation");
  const content = $("#content");
  const title = $("#page-title");
  const kicker = $("#page-kicker");
  const toast = $("#toast");
  let accountAcknowledged = localStorage.getItem("sundash-account-link-ack-v2") === "1" || sessionStorage.getItem("sundash-account-deferred") === "1";
  const accountLinkStore = localStorage.getItem("sundash-account-link-store") || "";
  const accountLinkReceivedAt = localStorage.getItem("sundash-account-link-received-at") || "";
  // A escolha antiga de ignorar era persistente; migra para ignorar somente nesta sessão.
  if (localStorage.getItem("sundash-account-deferred") === "1") localStorage.removeItem("sundash-account-deferred");
  let adminAuthenticated = false;
  let userRole = "guest";
  let adminIdentity = null;
  let pendingSharedUrl = "";
  let desktopUpdateStatus = "O SunDash verifica atualizações automaticamente ao abrir.";
  function showDashKoreLaunching() {
    if (document.getElementById("dashkore-launching")) return;
    const overlay = document.createElement("div");
    overlay.id = "dashkore-launching";
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = '<div class="dashkore-launch-card"><img src="/icon.svg" alt="Ícone DashKore" class="dashkore-launch-icon"><div class="dashkore-launch-name">SunDash</div><div class="dashkore-launch-kicker">PREPARANDO O AMONG US</div><div class="dashkore-launch-spinner"></div><div class="dashkore-launching-label">CARREGANDO</div><div class="dashkore-launch-caption">O jogo já vai abrir. Aguarde enquanto o SunDash inicia o Among Us…</div><button id="dashkore-launch-cancel" type="button" style="margin-top:24px;min-width:150px;padding:12px 22px;border:1px solid rgba(255,125,135,.65);border-radius:11px;background:linear-gradient(110deg,#e66a73,#b83f53);color:#fff;font:800 13px inherit;cursor:pointer">■ Parar</button></div>';
    document.body.appendChild(overlay);
    const cancelButton = overlay.querySelector("#dashkore-launch-cancel");
    if (!window.SunDashDesktop && cancelButton) cancelButton.remove();
    if (cancelButton) cancelButton.addEventListener("click", async () => {
      const cancel = overlay.querySelector("#dashkore-launch-cancel");
      cancel.disabled = true;
      cancel.textContent = "Parando…";
      try { await window.SunDashDesktop.stopAmongUs(); } catch (_) {}
      hideDashKoreLaunching();
      state.tab = "Início";
      render();
      notify("Inicialização interrompida. Voltando ao menu do SunDash.");
    });
    requestAnimationFrame(() => overlay.classList.add("visible"));
  }
  function hideDashKoreLaunching() {
    const overlay = document.getElementById("dashkore-launching");
    if (!overlay) return;
    overlay.classList.remove("visible");
    setTimeout(() => overlay.remove(), 280);
  }

  function compareVersions(a, b) {
    const aa = String(a || "").match(/\d+/g);
    const bb = String(b || "").match(/\d+/g);
    if (!aa || !bb) return null;
    for (let i = 0; i < Math.max(aa.length, bb.length); i++) {
      const x = Number(aa[i] || 0), y = Number(bb[i] || 0);
      if (x !== y) return x - y;
    }
    return 0;
  }

  function showUpdateRequired() {
    if (!state.updateRequired || document.getElementById("required-update-overlay")) return;
    state.updateOverlayOpen = true;
    const update = state.updateRequired;
    const desktopLauncher = update.kind === "desktop-launcher";
    const launcher = update.kind === "launcher" || desktopLauncher;
    const heading = launcher ? "Atualize o SunDash" : "Atualize o Among Us";
    let detail = desktopLauncher
      ? "A versão instalada (" + escapeHtml(update.installed || "atual") + ") está desatualizada. A versão " + escapeHtml(update.required || "mais recente") + " está sendo baixada automaticamente. " + (update.downloaded ? "Reinicie o SunDash para concluir a instalação." : "Aguarde o download e reinicie o launcher quando a atualização estiver pronta.")
      : launcher
        ? "Esta versão do SunDash (" + escapeHtml(update.installed || "desconhecida") + ") está desatualizada. Instale a versão " + escapeHtml(update.required || "mais recente") + " para liberar o jogo."
      : update.kind === "unsupported"
        ? "O Among Us está na versão " + escapeHtml(update.installed || "mais recente") + ", mas o SunDash ainda não oferece suporte. Aguarde uma versão compatível do launcher."
        : "O Among Us está na versão " + escapeHtml(update.installed || "desconhecida") + ". Atualize para " + escapeHtml(update.required || "a versão mais recente") + " para continuar.";
    const overlay = document.createElement("div");
    overlay.id = "required-update-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:10050;display:grid;place-items:center;padding:20px;background:rgba(3,7,17,.94);backdrop-filter:blur(14px)";
    overlay.innerHTML = `<section role="dialog" aria-modal="true" aria-labelledby="required-update-title" style="position:relative;width:min(100%,440px);box-sizing:border-box;padding:30px 24px;border:1px solid rgba(93,213,239,.38);border-radius:22px;background:linear-gradient(155deg,#142b45,#0b1425);color:#edf7ff;text-align:center;box-shadow:0 24px 90px #000b">
      <button id="required-update-explore" type="button" aria-label="Fechar e explorar mods" title="Fechar e explorar mods" style="position:absolute;right:13px;top:12px;width:36px;height:36px;border:1px solid #52718b;border-radius:50%;background:#14283d;color:#eafaff;font-size:24px;line-height:1;cursor:pointer">×</button>
      <div style="width:66px;height:66px;margin:4px auto 18px;display:grid;place-items:center;border-radius:20px;background:rgba(87,218,240,.13);color:#64e3f5;font-size:34px">↻</div>
      <p style="margin:0 0 8px;color:#69deef;font-size:10px;font-weight:900;letter-spacing:2px">ATUALIZAÇÃO OBRIGATÓRIA</p>
      <h2 id="required-update-title" style="margin:0 0 12px;font-size:25px">${heading}</h2>
      <p style="margin:0;color:#c1d2e5;font-size:14px;line-height:1.65">${detail}</p>
      <p style="margin:14px 0 20px;color:#8fa9c2;font-size:12px;line-height:1.55">A opção de jogar fica bloqueada até a atualização. Você pode fechar esta tela somente para explorar a biblioteca de mods.</p>
      <button id="required-update-action" type="button" style="width:100%;padding:14px;border:0;border-radius:11px;background:linear-gradient(110deg,#55dced,#49a9ed);color:#061421;font-weight:900;font-size:14px;cursor:pointer">${desktopLauncher ? (update.downloaded ? "Reinicie o SunDash" : "Aguardando atualização…") : launcher ? "Baixar atualização do SunDash" : update.kind === "unsupported" ? "Entendi" : "Atualizar Among Us"}</button>
      <small style="display:block;margin-top:12px;color:#8198b1">O jogo só será liberado depois que a versão correta for detectada.</small>
    </section>`;
    document.body.appendChild(overlay);
    overlay.querySelector("#required-update-explore").addEventListener("click", () => {
      overlay.remove();
      state.updateOverlayOpen = false;
      state.tab = "Mods";
      render();
      notify("Você pode explorar os mods, mas o jogo continua bloqueado até atualizar.");
    });
    overlay.querySelector("#required-update-action").addEventListener("click", () => {
      if (desktopLauncher) notify(update.downloaded ? "Use a janela de atualização do SunDash para reiniciar e instalar." : "O SunDash está baixando a atualização automaticamente.");
      else if (launcher && update.url) window.open(update.url, "_blank", "noopener");
      else if (update.kind === "game") window.open("https://play.google.com/store/apps/details?id=com.innersloth.spacemafia", "_blank", "noopener");
    });
  }

  async function checkRequiredUpdates() {
    const bridge = window.SunDashNative;
    if (!bridge) return;
    try {
      const response = await fetch("/version.json?check=" + Date.now(), {cache:"no-store"});
      if (!response.ok) return;
      const versions = await response.json();
      if (typeof bridge.getInstalledAmongUsVersion !== "function" || typeof bridge.getSunDashVersion !== "function") {
        state.updateRequired = {kind:"launcher",installed:"antiga",required:versions.version,url:versions.apkUrl};
        showUpdateRequired();
        return;
      }
      const installedGame = bridge.getInstalledAmongUsVersion();
      const installedLauncher = bridge.getSunDashVersion();
      const cmpGame = compareVersions(installedGame, versions.amongUsLatestVersion);
      const cmpLauncher = compareVersions(installedLauncher, versions.version);
      const cmpSupported = compareVersions(installedGame, versions.amongUsSupportedVersion);
      const cmpSupportedLatest = compareVersions(versions.amongUsSupportedVersion, versions.amongUsLatestVersion);
      if (cmpLauncher !== null && cmpLauncher < 0) {
        state.updateRequired = {kind:"launcher",installed:installedLauncher,required:versions.version,url:versions.apkUrl};
      } else if (cmpGame !== null && cmpGame < 0) {
        state.updateRequired = {kind:"game",installed:installedGame,required:versions.amongUsLatestVersion};
      } else if (cmpGame !== null && cmpSupported !== null && cmpSupportedLatest !== null && (cmpGame > 0 || cmpSupported > 0 || cmpSupportedLatest < 0)) {
        state.updateRequired = {kind:"unsupported",installed:installedGame,required:versions.amongUsSupportedVersion};
      }
      if (state.updateRequired) showUpdateRequired();
    } catch (_) {
      // Sem conexão, não bloqueia a navegação; a checagem é repetida ao tentar jogar.
    }
  }

  async function mustBlockLaunchForUpdate() {
    if (window.SunDashDesktop && state.updateRequired && state.updateRequired.kind === "desktop-launcher") {
      showUpdateRequired();
      return true;
    }
    const bridge = window.SunDashNative;
    if (!bridge) return false;
    try {
      const response = await fetch("/version.json?check=" + Date.now(), {cache:"no-store"});
      if (!response.ok) throw new Error("version metadata unavailable");
      const versions = await response.json();
      if (typeof bridge.getInstalledAmongUsVersion !== "function" || typeof bridge.getSunDashVersion !== "function") {
        state.updateRequired = {kind:"launcher",installed:"antiga",required:versions.version,url:versions.apkUrl};
        showUpdateRequired();
        return true;
      }
      const installedLauncher = bridge.getSunDashVersion();
      const installedGame = bridge.getInstalledAmongUsVersion();
      const cmpLauncher = compareVersions(installedLauncher, versions.version);
      const cmpGame = compareVersions(installedGame, versions.amongUsLatestVersion);
      const cmpSupported = compareVersions(installedGame, versions.amongUsSupportedVersion);
      const cmpSupportedLatest = compareVersions(versions.amongUsSupportedVersion, versions.amongUsLatestVersion);
      if (cmpLauncher === null) throw new Error("launcher version unavailable");
      if (cmpLauncher < 0) {
        state.updateRequired = {kind:"launcher",installed:installedLauncher,required:versions.version,url:versions.apkUrl};
      } else if (cmpGame === null || cmpSupported === null || cmpSupportedLatest === null) {
        throw new Error("game version unavailable");
      } else if (cmpGame < 0) {
        state.updateRequired = {kind:"game",installed:installedGame,required:versions.amongUsLatestVersion};
      } else if (cmpGame > 0 || cmpSupported > 0 || cmpSupportedLatest < 0) {
        state.updateRequired = {kind:"unsupported",installed:installedGame,required:versions.amongUsSupportedVersion};
      } else {
        state.updateRequired = null;
      }
      if (state.updateRequired) showUpdateRequired();
      return Boolean(state.updateRequired);
    } catch (_) {
      notify("Não foi possível verificar a versão. Conecte-se à internet antes de iniciar o jogo.");
      return true;
    }
  }

  async function launchSelectedGame() {
    if (await mustBlockLaunchForUpdate() || state.updateRequired) { showUpdateRequired(); notify("Atualize o SunDash ou o Among Us antes de jogar."); return; }
    const bridge = window.SunDashNative;
    if (!bridge || typeof bridge.openAmongUs !== "function") { notify("Para abrir o Among Us, use o APK SunDash no Android."); return; }
    if (!state.modsLoaded) { notify("O catálogo ainda está carregando. Aguarde e toque em Abrir Among Us novamente."); loadMods(); return; }

    let versions;
    try {
      const response = await fetch("/version.json?check=" + Date.now(), { cache: "no-store" });
      if (!response.ok) throw new Error("version metadata unavailable");
      versions = await response.json();
    } catch (_) {
      alert("Não foi possível verificar a versão do Among Us. O Among Us ou o SunDash precisa ser atualizado. Confira sua conexão e tente novamente.");
      return;
    }

    const gameVersion = typeof bridge.getInstalledAmongUsVersion === "function" ? bridge.getInstalledAmongUsVersion() : "";
    const launcherVersion = typeof bridge.getSunDashVersion === "function" ? bridge.getSunDashVersion() : "";
    const cmpGame = compareVersions(gameVersion, versions.amongUsLatestVersion);
    const cmpLauncher = compareVersions(launcherVersion, versions.version);
    const cmpSupported = compareVersions(gameVersion, versions.amongUsSupportedVersion);
    const cmpSupportedLatest = compareVersions(versions.amongUsSupportedVersion, versions.amongUsLatestVersion);

    if (cmpGame === null || cmpLauncher === null || cmpSupported === null) {
      alert("Não foi possível verificar a versão do Among Us. O Among Us ou o SunDash precisa ser atualizado.");
      return;
    }

    if (cmpLauncher < 0) {
      if (versions.apkUrl) {
        alert("O SunDash precisa ser atualizado. Vamos abrir a página para baixar a versão mais recente.");
        window.location.href = versions.apkUrl;
      } else {
        alert("Ainda não existe uma atualização do SunDash disponível. Aguarde a atualização do launcher.");
      }
      return;
    }

    if (cmpGame < 0) {
      alert("O Among Us precisa ser atualizado para a versão " + versions.amongUsLatestVersion + " antes de continuar.");
      return;
    }

    if (cmpGame > 0 || cmpSupported > 0 || cmpSupportedLatest < 0) {
      alert("O Among Us recebeu uma atualização, mas o SunDash ainda não oferece suporte a essa versão. Aguarde a atualização do SunDash.");
      return;
    }

    const selectedMods = state.mods.filter(m => isModActive(m.id) && isModCompatibleWithCurrentPlatform(m));
    const invalidMod = selectedMods.find(m => !/\\.(dll|zip)$/i.test(String(m.fileName || "")));
    if (invalidMod) { notify('O mod "' + invalidMod.name + '" não é um arquivo DLL/ZIP aceito pelo loader do PC.'); return; }
    const payload = JSON.stringify(selectedMods.map(m => ({id:m.id,fileName:m.fileName,name:m.name,version:m.version,kind:m.kind,platforms:m.platforms})));
    const result = bridge.openAmongUs(payload);
    if (result === "loader_opened") notify("Abrindo Among Us pelo FusionCore. Confira o indicador da conta no menu do jogo.");
    else if (result === "not_installed") notify("Among Us não está instalado neste dispositivo.");
    else notify("Não foi possível iniciar o Among Us pelo FusionCore.");
  }

  function showAccountGate() {
    if (document.getElementById("account-gate")) return;
    const gate = document.createElement("div");
    gate.id = "account-gate";
    gate.style.cssText = "position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:22px;background:rgba(5,10,22,.97);backdrop-filter:blur(12px);overflow:auto";
    gate.innerHTML = `<section style="width:min(100%,500px);padding:28px;border:1px solid #31516e;border-radius:18px;background:linear-gradient(145deg,#142b48,#0e192a);box-shadow:0 25px 80px #0009;text-align:center;color:#edf4ff;font-family:inherit">
      <img src="/icon.svg" alt="SunDash" style="width:76px;height:76px;object-fit:contain;border-radius:18px">
      <a class="discord-invite account-discord-invite" href="https://discord.gg/5bNbH7bU8F" target="_blank" rel="noopener noreferrer">Entre no meu Discord: <span>discord.gg/5bNbH7bU8F</span></a>
      <p style="font-size:10px;letter-spacing:2px;color:#66dff3;font-weight:800">SUNDASH · FEITO POR DASH</p>
      <h1 style="font-size:26px;margin:10px 0">Conectar conta Among Us</h1>
      <div class="account-screenshots" aria-label="Passo a passo visual"><figure><img src="/assets/account-management.webp" alt="1. Escolha sua plataforma no Account Management"><figcaption>1 · Escolha a plataforma</figcaption></figure><figure><img src="/assets/google-account.webp" alt="2. Escolha sua conta Google"><figcaption>2 · Escolha sua conta</figcaption></figure></div>
      <div class="account-steps">
        <div class="account-step"><span>1</span><p>Feche o Among Us antes de vincular as contas.</p></div>
        <div class="account-step"><span>2</span><p>Entre no Account Management usando a conta Google Play ativa neste celular.</p></div>
        <div class="account-step"><span>3</span><p>Escolha “Link Google Play” e confirme a união das contas no site oficial.</p></div>
        <div class="account-step"><span>4</span><p>Volte ao SunDash. Ao confirmar, o launcher abre o Among Us pelo FusionCore.</p></div>
      </div>
      <button id="account-open-management" type="button" style="display:block;width:100%;margin-top:18px;padding:13px;border:0;border-radius:9px;background:linear-gradient(110deg,#52def1,#45a9e9);color:#06121f;text-decoration:none;font-weight:800;font-size:13px;cursor:pointer">Entrar com Google Play ↗</button>
      <input id="account-return-url" type="hidden">
      <button id="account-submit-url" type="button" hidden></button>
      <button id="account-launch-game" type="button" style="width:100%;margin-top:8px;padding:12px;border:1px solid #55d9ed;border-radius:9px;background:transparent;color:#eafaff;font-weight:800;cursor:pointer">Já terminei a vinculação · Abrir Among Us</button>
      <button id="account-skip" type="button" class="account-skip-button">Continuar sem conectar</button>
      <p id="account-link-status" role="status" style="min-height:18px;font-size:11px;color:#9fb2ca;line-height:1.5;margin:12px 0 0">O acesso à página oficial acontece dentro do SunDash. Quando a Innersloth retornar o link de confirmação, o launcher o detectará automaticamente. Sua senha e o token de retorno não serão salvos.</p>
      <p style="font-size:10px;color:#8193ad;line-height:1.5;margin:12px 0 0">A vinculação é concluída exclusivamente pela Innersloth. O SunDash abre o jogo depois que você retorna; ele não autentica nem força uma conta dentro do Among Us.</p>
    </section>`;
    document.body.appendChild(gate);
    const status = gate.querySelector("#account-link-status");
    if (pendingSharedUrl) { const shared=pendingSharedUrl; pendingSharedUrl=""; gate.querySelector("#account-return-url").value=shared; setTimeout(() => gate.querySelector("#account-submit-url").click(), 0); }
    gate.querySelector("#account-open-management").addEventListener("click", () => {
      const native = window.SunDashNative;
      if (native && typeof native.openInnerslothAccounts === "function") native.openInnerslothAccounts();
      else window.location.href = "https://accounts.innersloth.com/account-management?store=google";
    });
    gate.querySelector("#account-skip").addEventListener("click", () => { accountAcknowledged=true; sessionStorage.setItem("sundash-account-deferred","1"); gate.remove(); render(); });
    gate.querySelector("#account-launch-game").addEventListener("click", () => { accountAcknowledged=true; localStorage.setItem("sundash-account-link-ack-v2","1"); localStorage.setItem("sundash-account-link-received-at",new Date().toISOString()); gate.remove(); render(); launchSelectedGame(); });
    gate.querySelector("#account-submit-url").addEventListener("click", () => {
      const field=gate.querySelector("#account-return-url"); let parsed;
      try { parsed=new URL(field.value.trim()); } catch (_) { status.textContent="Cole o endereço completo compartilhado pelo Account Management."; return; }
      const validHost=parsed.protocol==="https:" && parsed.hostname.toLowerCase()==="accounts.innersloth.com" && (parsed.pathname==="/account-management" || parsed.pathname.startsWith("/account-management/"));
      const token=parsed.searchParams.get("token"), store=parsed.searchParams.get("store");
      if(!validHost || !token || !store) { status.textContent="Link inválido. Use o endereço completo de accounts.innersloth.com com store e token."; return; }
      accountAcknowledged=true; localStorage.setItem("sundash-account-link-ack-v2","1"); localStorage.setItem("sundash-account-link-store",store); localStorage.setItem("sundash-account-link-received-at",new Date().toISOString()); localStorage.removeItem("sundash-account-deferred");
      status.textContent="Retorno recebido. Abrindo Among Us…"; field.value=""; setTimeout(() => { gate.remove(); render(); launchSelectedGame(); },250);
    });
  }
  let toastTimer;
  function notify(message) {
    toast.textContent = message; toast.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }
  function confirmGuestLaunch() {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "sundash-confirm-overlay";
      overlay.innerHTML = `<section class="sundash-confirm-card" role="dialog" aria-modal="true" aria-labelledby="guest-launch-title">
        <div class="sundash-confirm-icon">!</div>
        <p class="sundash-confirm-kicker">SUNDASH · CONTA NÃO CONECTADA</p>
        <h2 id="guest-launch-title">Jogar como convidado?</h2>
        <p class="sundash-confirm-message">Você está como convidado, ao entrar no Among Us sua conta não será logada, deseja iniciar o jogo mesmo?</p>
        <div class="sundash-confirm-actions">
          <button type="button" class="button-secondary guest-launch-no">Não</button>
          <button type="button" class="button-primary guest-launch-yes">Sim</button>
        </div>
      </section>`;
      document.body.appendChild(overlay);
      let settled = false;
      const finish = value => { if (settled) return; settled = true; overlay.classList.add("closing"); setTimeout(() => overlay.remove(), 140); resolve(value); };
      overlay.querySelector(".guest-launch-no").addEventListener("click", () => finish(false));
      overlay.querySelector(".guest-launch-yes").addEventListener("click", () => finish(true));
      overlay.addEventListener("click", event => { if (event.target === overlay) finish(false); });
      overlay.addEventListener("keydown", event => { if (event.key === "Escape") finish(false); });
      overlay.querySelector(".guest-launch-no").focus();
    });
  }
  function confirmSunDash(message, titleText = "Confirmar ação") {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "sundash-confirm-overlay";
      overlay.innerHTML = `<section class="sundash-confirm-card" role="dialog" aria-modal="true" aria-labelledby="sundash-confirm-title">
        <div class="sundash-confirm-icon">!</div>
        <p class="sundash-confirm-kicker">SUNDASH · CONFIRMAÇÃO</p>
        <h2 id="sundash-confirm-title">${escapeHtml(titleText)}</h2>
        <p class="sundash-confirm-message">${escapeHtml(message)}</p>
        <div class="sundash-confirm-actions">
          <button type="button" class="button-secondary sundash-confirm-cancel">Cancelar</button>
          <button type="button" class="button-primary sundash-confirm-accept">Apagar mensagem</button>
        </div>
      </section>`;
      document.body.appendChild(overlay);
      let settled = false;
      const finish = value => { if (settled) return; settled = true; overlay.classList.add("closing"); setTimeout(() => overlay.remove(), 140); resolve(value); };
      overlay.querySelector(".sundash-confirm-cancel").addEventListener("click", () => finish(false));
      overlay.querySelector(".sundash-confirm-accept").addEventListener("click", () => finish(true));
      overlay.addEventListener("click", event => { if (event.target === overlay) finish(false); });
      overlay.addEventListener("keydown", event => { if (event.key === "Escape") finish(false); });
      overlay.querySelector(".sundash-confirm-cancel").focus();
    });
  }
  function tabs() { return state.area === "guest" ? guestTabs : hostTabs; }
  function setTab(tab) {
    state.tab = tab;
    if (tab !== "Sugestões") state.suggestionMode = null;
    render();
    if (tab === "Perfil" && window.SunDashDesktop) loadDesktopProfilePreferences();
  }
  async function loadDesktopProfilePreferences() {
    if (!window.SunDashDesktop || state.desktopPreferredLoading) return;
    state.desktopPreferredLoading = true;
    try {
      if (typeof window.SunDashDesktop.getPreferredGame === "function") state.desktopPreferredSource = await window.SunDashDesktop.getPreferredGame() || "";
    } catch (_) {}
    finally { state.desktopPreferredLoading = false; if (state.tab === "Perfil") render(); }
  }
  async function refreshDesktopProfileDetection() {
    if (!window.SunDashDesktop || state.desktopDetectionLoading) return;
    state.desktopDetectionLoading = true;
    state.desktopProfileMessage = "Procurando instalações da Steam, Epic Games e Xbox / Microsoft Store…";
    render();
    try {
      const result = await window.SunDashDesktop.getGameInstallInfo();
      const installs = Array.isArray(result.installed) ? result.installed : [];
      state.desktopDetectedInstallations = installs;
      state.desktopDetectedSource = installs.find(item => item.source === result.selected) || null;
      state.desktopProfileMessage = result.message || (state.desktopDetectedSource ? "Among Us encontrado." : "Among Us não foi encontrado.");
      if (state.desktopDetectedSource) localStorage.setItem("sundash-desktop-detected-source", JSON.stringify(state.desktopDetectedSource));
      else localStorage.removeItem("sundash-desktop-detected-source");
    } catch (error) {
      state.desktopDetectedInstallations = [];
      state.desktopDetectedSource = null;
      state.desktopProfileMessage = error.message || "Falha ao detectar o jogo.";
      localStorage.removeItem("sundash-desktop-detected-source");
    } finally { state.desktopDetectionLoading = false; if (state.tab === "Perfil") render(); }
  }
  function renderNav() {
    navigation.innerHTML = tabs().map(tab => `<button class="nav-button ${state.tab === tab ? "active" : ""}" data-tab="${tab}"><span class="nav-icon">${icons[tab] || "•"}</span>${tab}</button>`).join("");
    navigation.querySelectorAll("[data-tab]").forEach(btn => btn.addEventListener("click", () => { if (btn.dataset.tab === "Jogar" && state.updateRequired) { showUpdateRequired(); notify("A atualização é obrigatória para jogar."); return; } setTab(btn.dataset.tab); }));
  }
  function downloads() {
    return `<section class="panel download-page"><p class="eyebrow">DOWNLOAD OFICIAL</p><h2>Escolha sua plataforma</h2><p>Baixe a versão do SunDash feita para o seu dispositivo.</p><div class="download-platforms"><article class="download-platform"><span class="download-platform-icon">▣</span><h3>SunDash para PC</h3><p>Windows 10 e Windows 11 · Instalador .exe · 64 bits</p><a class="button-primary" href="https://github.com/DashOFC/SunDash/releases/download/desktop-latest/SunDash-Setup.exe">Baixar para PC</a></article><article class="download-platform"><span class="download-platform-icon">▯</span><h3>SunDash Mobile</h3><p>Android · APK · ARM64</p><a class="button-secondary" href="https://github.com/DashOFC/SunDash/releases/download/latest-apk/app-debug.apk">Baixar para Mobile</a></article></div><p class="form-note download-note">Escolha a versão correspondente ao seu aparelho. O instalador de PC não é um APK.</p></section>`;
  }
  function home() {
    return `<section class="hero"><p class="eyebrow">SUA COMUNIDADE, SEU ESPAÇO</p><h2>Bem-vindo ao <span class="cyan">SunDash</span> ☀</h2><p>Um espaço para descobrir novidades, acompanhar mods e compartilhar ideias com a comunidade. O projeto está começando — fique por perto!</p><div class="hero-actions"><button class="button-primary" data-go="Mods">Explorar mods <span aria-hidden="true">→</span></button><button class="button-secondary" data-go="Sugestões">Enviar sugestão</button><button class="button-primary site-download-cta" data-go="Download" type="button">⬇ Download</button></div></section>
    <div class="section-heading"><div><h2>Seu painel</h2><p>Um resumo rápido da comunidade SunDash.</p></div></div>
    <div class="grid"><article class="stat-card"><span class="stat-icon">✦</span><strong>${state.mods.length}</strong><span>Mods publicados</span></article><article class="stat-card"><span class="stat-icon">✎</span><strong>${state.suggestions.length}</strong><span>Sugestões enviadas nesta sessão</span></article><article class="stat-card"><span class="stat-icon">☀</span><strong id="sundash-version">${window.SunDashDesktop ? "1.0.10" : "1.3.5"}</strong><span>Versão do SunDash</span></article></div>
    <section class="panel"><h3>Novidades</h3><p>Estamos preparando o espaço para receber os primeiros mods e ideias da comunidade. Use a aba <b>Mods</b> para acompanhar as publicações e <b>Sugestões</b> para mandar sua ideia.</p></section>`;
  }
  function isModActive(id) { return state.activeMods.includes(id); }
  function isModCompatibleWithCurrentPlatform(mod) {
    const platforms = Array.isArray(mod && mod.platforms) ? mod.platforms.map(value => String(value).toLowerCase()) : [];
    if (window.SunDashDesktop) return platforms.length === 0 || platforms.includes("windows");
    if (window.SunDashNative) return platforms.length === 0 || platforms.includes("android");
    return true;
  }
  function toggleMod(id) {
    const mod = state.mods.find(item => item.id === id);
    if (mod && mod.required === true) { notify("Este mod foi marcado como obrigatório pelo Host/Admin e não pode ser desativado."); return; }
    state.activeMods = isModActive(id) ? state.activeMods.filter(value => value !== id) : [...state.activeMods, id];
    localStorage.setItem("sundash-active-mods", JSON.stringify(state.activeMods));
    render();
  }
  function mods() {
    const compatibilityNote = window.SunDashDesktop
      ? "Os mods publicados vêm do catálogo online. No PC, somente plugins .NET gerenciados compatíveis com Windows x64, Among Us IL2CPP e BepInEx podem ser instalados; arquivos Android ARM64 não funcionam no Windows. O SunDash baixa o pacote BepInEx IL2CPP x64 automaticamente ao iniciar e instala quando você abrir o jogo com mods selecionados."
      : "Os mods publicados são carregados do catálogo online. Ative apenas plugins compatíveis com Android ARM64 e com a versão do jogo.";
    const header = `<div class="section-heading"><div><h2>Biblioteca de mods</h2><p>${compatibilityNote}</p></div><button class="button-secondary" id="refresh-mods" type="button" ${state.modsLoading ? "disabled" : ""}>${state.modsLoading ? "Carregando…" : "Atualizar"}</button></div>`;
    if (state.modsLoading && !state.modsLoaded) return header + `<div class="empty-state"><div class="empty-icon">◌</div><h3>Carregando biblioteca…</h3><p>Buscando os mods publicados no catálogo SunDash.</p></div>`;
    if (state.modsError && !state.modsLoaded) return header + `<div class="empty-state"><div class="empty-icon">!</div><h3>Não foi possível carregar os mods</h3><p>${escapeHtml(state.modsError)}</p></div>`;
    if (!state.mods.length) return header + `<div class="empty-state"><div class="empty-icon">✦</div><h3>Nenhum mod publicado ainda</h3><p>A biblioteca carregou, mas ainda não encontrou publicações. Quando o Host publicar um mod, ele aparecerá aqui.</p></div>`;
    return header + `<div class="grid">${state.mods.map(m => { const active=isModActive(m.id); const platformCompatible=isModCompatibleWithCurrentPlatform(m); const isDll=/\.dll$/i.test(String(m.fileName || "")); const isZip=/\.zip$/i.test(String(m.fileName || "")); const fileSupported=window.SunDashDesktop ? (isDll || isZip) : isDll; const compatible=fileSupported && platformCompatible; return `<article class="mod-card"><span class="tag">${escapeHtml(m.kind || "MOD")} · VERSÃO ${escapeHtml(m.version || "—")}</span>${m.required === true ? '<span class="tag" style="margin-left:6px">OBRIGATÓRIO</span>' : ""}<h3 style="margin-top:12px">${escapeHtml(m.name)}</h3><p>${escapeHtml(m.detail)}</p><small class="mod-file-name">${escapeHtml(m.fileName || "Pacote do mod")}</small><button class="${!compatible || m.required === true ? "button-secondary" : active ? "button-secondary" : "button-primary"} mod-toggle" type="button" data-mod-toggle="${escapeHtml(m.id)}" ${compatible && m.required !== true ? "" : "disabled"}>${!fileSupported ? "Formato não suportado nesta plataforma" : !platformCompatible ? "Somente PC / outra plataforma" : m.required === true ? "✓ Obrigatório · Ativado" : active ? "✓ Ativado · Desativar" : "Ativar mod"}</button><small class="form-note mod-state-note">${!fileSupported ? (isZip ? "Pacotes ZIP são instaláveis pelo SunDash para PC; no Android publique uma DLL ARM64 compatível." : "Publique uma DLL de plugin compatível com o carregador desta plataforma.") : !platformCompatible ? "Este mod não foi publicado como compatível com esta plataforma." : isZip && window.SunDashDesktop ? "Pacote ZIP: o SunDash extrairá a estrutura e instalará os arquivos em BepInEx/plugins." : m.required === true ? "Marcado como obrigatório: ativado automaticamente e sem opção de desativar." : active ? "Selecionado na aba Jogar" : "Ainda não selecionado"}</small></article>`; }).join("")}</div>${state.modsWarning ? `<p class="form-note">${state.modsWarning} registro(s) do catálogo foram ignorados porque os metadados estão inválidos.</p>` : ""}<p class="form-note" style="margin-top:16px">A seleção fica salva neste dispositivo. Verifique sempre a compatibilidade do plugin com a plataforma, a arquitetura e a versão instalada do Among Us.</p>`;
  }
  function play() {
    const active=state.mods.filter(m=>isModActive(m.id)), inactive=state.mods.filter(m=>!isModActive(m.id));
    const list=(items,enabled)=>items.length ? `<div class="list">${items.map(m=>`<article class="list-item play-mod-row"><div><strong>${escapeHtml(m.name)}</strong><p>${escapeHtml(m.detail)}</p></div><span class="tag">${enabled?"ATIVADO":"DESATIVADO"}</span></article>`).join("")}</div>` : `<p class="form-note">${enabled?"Nenhum mod ativado.":"Nenhum mod desativado."}</p>`;
    const desktop = !!window.SunDashDesktop;
    const canStop = !!(window.SunDashDesktop || window.SunDashNative);
    const intro = desktop ? "O SunDash detecta a instalação do Among Us na Steam, Epic Games ou Xbox / Microsoft Store." : "Confira os mods selecionados e abra o Among Us instalado neste dispositivo.";
    const status = desktop ? "Use Perfil para detectar o jogo, escolher a origem preferida e verificar o BepInEx Windows." : "O SunDash prepara o FusionCore e instala os plugins selecionados antes de iniciar o jogo. Se o loader falhar, o launcher tentará abrir o Among Us oficial sem mods.";
    const compatibility = desktop ? "O PC precisa de BepInEx IL2CPP x64 e plugins .NET compatíveis com a versão Windows do jogo. Os mods Android ARM64 não funcionam no Windows; o pacote BepInEx enviado será integrado para instalação automática." : "Somente plugins compatíveis com Android ARM64, Unity IL2CPP, FusionCore/BepInEx e a versão instalada do jogo podem funcionar. DLLs de Windows não são automaticamente compatíveis.";
    return `<section class="hero play-hero"><p class="eyebrow">CENTRAL DE JOGO</p><h2>Pronto para jogar?</h2><p>${intro}</p><div class="hero-actions"><button class="button-primary" id="launch-among-us" type="button">▶ Abrir Among Us</button>${canStop ? '<button class="button-secondary" id="stop-among-us" type="button">■ Parar</button>' : ""}<button class="button-secondary" data-go="Mods" type="button">Gerenciar mods</button></div><p id="launch-status" class="form-note" style="margin-top:14px">${status}</p><p class="form-note">${compatibility}</p></section><section class="panel"><h3>Mods ativados · ${active.length}</h3>${list(active,true)}</section><section class="panel"><h3>Mods desativados</h3>${list(inactive,false)}</section>`;
  }
  async function loadMods(force = false) {
    if (state.modsLoading || (state.modsLoaded && !force)) return;
    state.modsLoading = true;
    state.modsError = "";
    if (state.tab === "Mods") render();
    try {
      const response = await fetch("/api/mods?refresh=" + Date.now(), {cache:"no-store", credentials:"same-origin"});
      const raw = await response.text();
      let data;
      try { data = JSON.parse(raw); } catch (_) { throw new Error("O catálogo respondeu em formato inválido (HTTP " + response.status + ")."); }
      if (!response.ok) throw new Error(data.error || ("Falha ao carregar o catálogo (HTTP " + response.status + ")."));
      if (!Array.isArray(data.mods)) throw new Error("O catálogo não retornou uma lista de mods válida.");
      state.mods = data.mods.filter(mod => mod && typeof mod.id === "string" && typeof mod.name === "string");
      state.modsWarning = Number(data.warnings || 0);
      const installableIds = new Set(state.mods.filter(mod => (window.SunDashDesktop ? /\.(dll|zip)$/i.test(String(mod.fileName || "")) : /\.dll$/i.test(String(mod.fileName || ""))) && isModCompatibleWithCurrentPlatform(mod)).map(mod => mod.id));
      const requiredIds = state.mods.filter(mod => mod.required === true && installableIds.has(mod.id)).map(mod => mod.id);
      state.activeMods = [...new Set([...state.activeMods.filter(id => installableIds.has(id)), ...requiredIds])];
      localStorage.setItem("sundash-active-mods", JSON.stringify(state.activeMods));
      state.modsLoaded = true;
    } catch(error) {
      state.modsError = error.message || "Não foi possível carregar os mods publicados.";
      state.modsLoaded = false;
      notify(state.modsError);
    } finally {
      state.modsLoading = false;
      if (state.tab === "Mods" || state.tab === "Jogar" || state.area !== "guest") render();
    }
  }
  function suggestionForm(category, heading, description, placeholder) {
    return `<section class="panel suggestion-submit-panel"><p class="eyebrow">${category === "mod" ? "IDEIAS PARA MODS" : "COMUNIDADE"}</p><h3>${heading}</h3><p>${description}</p><form class="form-grid" data-suggestion-form="${category}" style="margin-top:18px"><div class="field"><label>Seu nome</label><input name="author" minlength="2" maxlength="32" pattern=".*\\S.*" required autocomplete="nickname" placeholder="Digite seu nome (2 a 32 caracteres)"></div><div class="field"><label>${category === "mod" ? "Qual mod você sugere?" : "Descrição da sugestão"}</label><textarea name="message" maxlength="2000" required placeholder="${placeholder}"></textarea></div><button class="button-primary" type="submit">Enviar sugestão</button><span class="form-note" role="status">Nome obrigatório (2 a 32 caracteres) e descrição obrigatória.</span></form></section>`;
  }
  function suggestions() {
    if (!state.suggestionMode) {
      return `<section class="panel suggestion-chooser"><p class="eyebrow">SUNDASH · COMUNIDADE</p><h3>O que você deseja sugerir?</h3><p>Escolha o tipo de sugestão para continuar.</p><div class="suggestion-choice-list">
        <button type="button" class="suggestion-choice" data-suggestion-choice="community"><span class="suggestion-choice-icon">☀</span><span><strong>Sugestão para o launcher</strong><small>Ideias para melhorar o SunDash, funções, visual e comunidade.</small></span><span class="suggestion-choice-arrow">›</span></button>
        <div class="suggestion-choice-divider"><span>OU</span></div>
        <button type="button" class="suggestion-choice" data-suggestion-choice="mod"><span class="suggestion-choice-icon">✦</span><span><strong>Sugestão de mod</strong><small>Indique mods que você gostaria de ver no catálogo.</small></span><span class="suggestion-choice-arrow">›</span></button>
      </div></section>`;
    }
    const isMod = state.suggestionMode === "mod";
    const heading = isMod ? "Sugestões de mods" : "Sugestões para o launcher";
    const form = isMod
      ? suggestionForm("mod", "Sugira um mod", "Quer ver algum mod no catálogo do SunDash? Conte qual mod gostaria de ver e, se quiser, explique o que ele faz.", "Escreva o nome do mod e os detalhes da sua ideia...")
      : suggestionForm("community", "Compartilhe sua ideia", "Tem uma sugestão para melhorar o SunDash? Escreva abaixo.", "Descreva sua ideia para o SunDash...");
    return `<div class="section-heading"><div><p class="eyebrow">NOVA SUGESTÃO</p><h2>${heading}</h2></div><button type="button" class="button-secondary" data-suggestion-back>← Voltar</button></div>${form}<div class="suggestion-list-divider"><span>PUBLICAÇÕES DA COMUNIDADE</span></div>${publicSuggestionsList(isMod ? "Sugestões de mods" : "Sugestões da comunidade", false, state.suggestionMode)}`;
  }
  function applyTheme(theme) {
    const selected = theme === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = selected;
    document.body.dataset.theme = selected;
    localStorage.setItem("sundash-theme", selected);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", selected === "light" ? "#f3f6fb" : "#080d1b");
  }
  function settings() {
    const currentTheme = localStorage.getItem("sundash-theme") === "light" ? "light" : "dark";
    const desktop = !!window.SunDashDesktop;
    const pcTools = "";
    return `<section class="panel settings-panel"><p class="eyebrow">PREFERÊNCIAS</p><h3>Configurações</h3><p>Personalize a aparência e consulte os diagnósticos técnicos do SunDash.</p><div class="settings-row theme-settings-row"><div><strong>Tema de cor</strong><small>Escolha entre o tema escuro e o tema branco. A preferência fica salva neste dispositivo.</small></div><div class="theme-options" role="group" aria-label="Escolher tema"><button type="button" class="theme-option ${currentTheme === "dark" ? "active" : ""}" data-theme-choice="dark" aria-pressed="${currentTheme === "dark"}">🌙 Escuro</button><button type="button" class="theme-option ${currentTheme === "light" ? "active" : ""}" data-theme-choice="light" aria-pressed="${currentTheme === "light"}">☀️ Branco</button></div></div><div class="settings-row desktop-update-row" data-desktop-only><div><strong>Atualizações do SunDash para PC</strong><small>O aplicativo procura atualizações automaticamente ao abrir. Você também pode verificar manualmente aqui.</small><p class="form-note" id="desktop-update-status">O SunDash verifica atualizações automaticamente ao abrir.</p></div><button class="button-primary" id="desktop-check-updates" type="button">Verificar atualizações</button></div>${pcTools}<div class="settings-row"><div><strong>Diagnóstico do jogo</strong><small>Gera um relatório com as etapas do FusionCore, arquivos do BepInEx, DLLs instaladas e logs disponíveis. Reproduza a falha e exporte o relatório logo depois.</small></div><button class="button-secondary" id="settings-export-diagnostics" type="button">Exportar diagnóstico</button></div><div class="settings-row"><div><strong>Bibliotecas e créditos</strong><small>Os créditos identificam projetos e licenças. Para conferir se os componentes do loader estão realmente dentro deste APK, use a verificação abaixo.</small></div><button class="button-primary" id="check-loader-components" type="button">Verificar componentes</button></div><div id="loader-components-status" class="form-note" role="status">Ainda não foi feita uma verificação neste aparelho.</div><p class="form-note">As opções de conta, Google Play Games e vinculação do Among Us foram movidas para Perfil.</p></section><section class="panel third-party-panel"><p class="eyebrow">BIBLIOTECAS E CRÉDITOS</p><h3>Componentes e projetos de terceiros</h3><p class="third-party-intro">A lista abaixo identifica dependências e seus projetos de origem. Ela é uma página de atribuição e licenças; a presença e integridade dos arquivos no APK são verificadas pelo botão acima.</p><div class="third-party-list"><div class="third-party-item"><div class="third-party-heading"><strong>.NET 10.0.12 (Microsoft)</strong><span class="third-party-license">MIT</span></div><div class="third-party-actions"><a class="third-party-link" href="https://github.com/dotnet/dotnet/blob/main/LICENSE.TXT" target="_blank" rel="noopener">licença</a><a class="third-party-link" href="https://github.com/dotnet/runtime/blob/main/THIRD-PARTY-NOTICES.TXT" target="_blank" rel="noopener">avisos de terceiros</a></div></div><div class="third-party-item"><div class="third-party-heading"><strong>BepInEx (BepInExFusion, All-Of-Us-Mods)</strong><span class="third-party-license">LGPL-2.1</span></div><small>Runtime IL2CPP · github.com/All-Of-Us-Mods/BepInExFusion</small><div class="third-party-actions"><a class="third-party-link" href="https://github.com/All-Of-Us-Mods/BepInExFusion/blob/master/LICENSE" target="_blank" rel="noopener">licença</a></div></div><div class="third-party-item"><div class="third-party-heading"><strong>Il2CppInterop</strong><span class="third-party-license">LGPL-3.0</span></div><small>github.com/XtraCube/Il2CppInterop</small><div class="third-party-actions"><a class="third-party-link" href="https://github.com/XtraCube/Il2CppInterop" target="_blank" rel="noopener">licença / fonte</a></div></div><div class="third-party-item"><div class="third-party-heading"><strong>MonoMod e HarmonyX</strong><span class="third-party-license">MIT</span></div><div class="third-party-actions"><a class="third-party-link" href="https://github.com/All-Of-Us-Mods/MonoMod" target="_blank" rel="noopener">MonoMod</a><a class="third-party-link" href="https://github.com/BepInEx/HarmonyX" target="_blank" rel="noopener">HarmonyX</a></div></div><div class="third-party-item"><div class="third-party-heading"><strong>Dobby (jmpews)</strong><span class="third-party-license">Apache-2.0</span></div><div class="third-party-actions"><a class="third-party-link" href="https://github.com/jmpews/Dobby/blob/master/LICENSE" target="_blank" rel="noopener">licença</a></div></div><div class="third-party-item"><div class="third-party-heading"><strong>Cpp2IL · LibCpp2IL · AsmResolver · Iced · Disarm · Capstone</strong><span class="third-party-license">MIT*</span></div><small>Ferramentas de análise e metadados. Consulte as licenças individuais.</small><div class="third-party-actions"><a class="third-party-link" href="https://github.com/SamboyCoding/Cpp2IL" target="_blank" rel="noopener">Cpp2IL</a><a class="third-party-link" href="https://github.com/Washi1337/AsmResolver" target="_blank" rel="noopener">AsmResolver</a><a class="third-party-link" href="https://github.com/icedland/iced" target="_blank" rel="noopener">Iced</a><a class="third-party-link" href="https://github.com/SamboyCoding/Disarm" target="_blank" rel="noopener">Disarm</a><a class="third-party-link" href="https://github.com/capstone-engine/capstone" target="_blank" rel="noopener">Capstone</a></div></div><div class="third-party-item"><div class="third-party-heading"><strong>Unity 2022.3.62f3 (Unity Technologies)</strong><span class="third-party-license">termos Unity</span></div><small>Bibliotecas de referência e libunity originais, sem alterações</small><div class="third-party-actions"><a class="third-party-link" href="https://unity.com/legal/terms-of-service" target="_blank" rel="noopener">termos Unity</a></div></div></div><p class="third-party-footnote">* O conjunto de ferramentas pode conter dependências com licenças próprias. A inclusão de um crédito não significa, por si só, que o componente esteja instalado ou que um mod tenha sido carregado.</p></section>`;
  }
  function profile() {
    if (window.SunDashDesktop) {
      const detected = state.desktopDetectedSource;
      const sourceLabel = detected ? detected.label : "Ainda não verificado";
      const sourceHelp = detected ? "Instalação selecionada na última verificação manual." : state.desktopProfileMessage;
      const installations = state.desktopDetectedInstallations.length ? state.desktopDetectedInstallations.map(item => `<span class="tag" style="display:inline-flex;margin:3px 6px 3px 0">${escapeHtml(item.label)} · ${item.exe ? "Encontrado" : "Sem executável"} · ${item.canInstallMods ? "Pasta gravável" : "Sem acesso para mods"}</span>`).join("") : "";
      return `<section class="panel profile-panel"><p class="eyebrow">PERFIL DO PC</p><h3>Among Us e instalação</h3>
        <div class="settings-row"><div><strong>Among Us detectado por</strong><small>${escapeHtml(sourceHelp)}</small><span class="tag" style="display:inline-flex;margin-top:9px">${escapeHtml(sourceLabel)}</span></div><button class="button-primary" id="profile-refresh-game" type="button">${state.desktopDetectionLoading ? "Verificando…" : "Verificar jogo"}</button></div>
        <div id="desktop-game-status" class="form-note" role="status">${escapeHtml(state.desktopProfileMessage)}${installations ? `<div style="margin-top:8px">${installations}</div>` : ""}</div>
        <div class="settings-row"><div><strong>Origem preferida do jogo</strong><small>Escolha qual instalação o SunDash deve abrir quando houver mais de uma. “Automática” usa a melhor instalação encontrada.</small></div><select id="desktop-game-source" class="theme-option" aria-label="Origem preferida" ${state.desktopPreferredLoading ? "disabled" : ""}><option value="" ${state.desktopPreferredSource === "" ? "selected" : ""}>Automática</option><option value="steam" ${state.desktopPreferredSource === "steam" ? "selected" : ""}>Steam</option><option value="epic" ${state.desktopPreferredSource === "epic" ? "selected" : ""}>Epic Games</option><option value="xbox" ${state.desktopPreferredSource === "xbox" ? "selected" : ""}>Xbox / Microsoft Store</option></select></div>
        <div class="settings-row"><div><strong>BepInEx e mods do Windows</strong><small>Confira BepInEx IL2CPP x64, Unity Doorstop e a pasta de plugins instalados no jogo selecionado.</small><p class="form-note" id="desktop-loader-status">A verificação só acontece quando você clicar no botão.</p></div><button class="button-secondary" id="desktop-check-loader" type="button">Verificar BepInEx</button></div>
      </section>`;
    }
    const linkReceived = localStorage.getItem("sundash-account-link-ack-v2") === "1" && !!localStorage.getItem("sundash-account-link-store");
    const platform = localStorage.getItem("sundash-account-link-store") || "";
    const statusLabel = linkReceived ? `RETORNO RECEBIDO · ${escapeHtml(platform.toUpperCase())} · NÃO VERIFICADO` : "NÃO CONECTADA";
    const statusHelp = linkReceived ? "O retorno do site oficial foi recebido. Isso não comprova o login dentro do jogo; confira a conta no menu do Among Us." : "A vinculação é feita no painel oficial da Innersloth. Depois, retorne ao SunDash.";
    return `<section class="panel profile-panel"><p class="eyebrow">CONTA E IDENTIDADE</p><h3>Perfil</h3><p>Gerencie aqui tudo que está relacionado à sua conta, Google Play Games e vinculação do Among Us.</p><div class="settings-row"><div><strong>Conta Google Play Games</strong><small>Confira o perfil Google ativo no Android e as opções de login automático disponíveis no aplicativo oficial.</small><span class="tag" style="display:inline-flex;margin-top:9px">CONTA DO ANDROID</span></div><button class="button-primary" id="profile-open-play-games" type="button">Abrir Google Play Games</button></div><div class="settings-row"><div><strong>Vinculação de contas Among Us</strong><small>Use o Account Management oficial da Innersloth para unir contas de plataformas e sincronizar progresso.</small><span class="tag" style="display:inline-flex;margin-top:9px">${statusLabel}</span><small>${statusHelp}</small></div><button class="button-secondary" id="profile-connect-account" type="button">Abrir Innersloth</button></div><p class="form-note">O SunDash não armazena sua senha, não transfere a sessão do Google Play Games e não consegue confirmar sozinho o login interno do Among Us. A autenticação é concluída pela Innersloth e pela plataforma do Android.</p></section>`;
  }
  function hostOverview() {
    const isHostPanel = userRole === "host";
    const identityName = adminIdentity === "dash" ? "Dash" : adminIdentity === "minelucas" ? "MineLucas" : "VolkmannGG";
    const greeting = isHostPanel ? "Olá, Host" : `Olá, Admin ${identityName}`;
    const eyebrow = isHostPanel ? "PAINEL DO HOST" : "PAINEL DO ADMINISTRADOR";
    return `<section class="hero"><p class="eyebrow">${eyebrow}</p><h2>${greeting} <span class="cyan">☀</span></h2><p>Gerencie as publicações e acompanhe as ideias enviadas pela comunidade SunDash.</p><div class="hero-actions"><button class="button-primary" data-go="Publicar mod">＋ Publicar um mod</button><button class="button-secondary" data-go="Gerenciar mods">Gerenciar mods</button><button class="button-secondary" data-go="Sugestões">Ver sugestões</button></div></section><div class="grid"><article class="stat-card"><span class="stat-icon">✦</span><strong>${state.mods.length}</strong><span>Mods publicados</span></article><article class="stat-card"><span class="stat-icon">✎</span><strong>${state.suggestions.length}</strong><span>Sugestões recebidas nesta sessão</span></article><article class="stat-card"><span class="stat-icon">↗</span><strong>0</strong><span>Solicitações pendentes</span></article></div><section class="panel"><h3>Área de gerenciamento</h3><p>${isHostPanel ? "Use o menu para publicar, remover mods ou revisar as sugestões da comunidade." : "Use o menu para gerenciar mods e revisar as sugestões da comunidade."}</p></section>`;
  }
  function hostNotifications() {
    const items = sundashNotifications.length
      ? sundashNotifications.map(item => `<article class="panel" style="margin-top:12px"><div class="section-heading"><div><p class="eyebrow">${escapeHtml(item.author || "SUNDASH")} · ${item.createdAt ? new Date(item.createdAt).toLocaleString("pt-BR") : ""}</p><h3>${escapeHtml(item.title)}</h3></div><button class="button-secondary" type="button" data-host-delete-notification="${escapeHtml(item.id)}">Apagar para todos</button></div><p>${escapeHtml(item.message).replace(/\n/g,"<br>")}</p></article>`).join("")
      : '<div class="empty-state"><div class="empty-icon">🔔</div><h3>Nenhuma notificação publicada</h3><p>As notificações enviadas aos usuários aparecerão aqui para gerenciamento.</p></div>';
    return `<section><div class="section-heading"><div><p class="eyebrow">GERENCIAMENTO DO HOST</p><h2>Notificações</h2><p>Apague uma publicação e ela será removida para todos os usuários.</p></div><button class="button-secondary" id="host-refresh-notifications" type="button">Atualizar</button></div>${items}</section>`;
  }
  function showPublishPermissionDialog() {
    if (document.getElementById("publish-permission-overlay")) return;
    const overlay = document.createElement("div");
    overlay.id = "publish-permission-overlay";
    overlay.className = "publish-permission-overlay";
    overlay.innerHTML = `<section class="publish-permission-card" role="dialog" aria-modal="true" aria-labelledby="publish-permission-title">
      <div class="publish-permission-icon">!</div>
      <p class="publish-permission-kicker">SUNDASH · PERMISSÃO</p>
      <h2 id="publish-permission-title">Ação não permitida</h2>
      <p class="publish-permission-message">Você não tem permissão para adicionar mods. Se tiver alguma sugestão de mod, por favor, fale na área de Sugestões.</p>
      <button type="button" class="publish-permission-accept">Entendido</button>
    </section>`;
    document.body.appendChild(overlay);
    const close = () => {
      overlay.classList.add("closing");
      setTimeout(() => overlay.remove(), 150);
    };
    overlay.querySelector(".publish-permission-accept").addEventListener("click", close);
    overlay.querySelector(".publish-permission-accept").focus();
  }
  function publish() {
    const showDesktopDropZone = Boolean(window.SunDashDesktop && adminAuthenticated && userRole === "host");
    return `<section class="panel"><h3>Publicar novo mod</h3><p>Publique DLLs compatíveis ou pacotes ZIP de plugins para PC (Windows). O SunDash extrai os ZIPs e instala seus arquivos na pasta BepInEx/plugins. Somente o Host pode publicar.</p><form id="mod-form" class="form-grid" style="margin-top:18px"><div class="field"><label for="mod-name">Nome do mod</label><input id="mod-name" maxlength="70" required placeholder="Ex.: EHR — Mod de funções"></div><div class="field"><label for="mod-kind">Tipo de mod</label><select id="mod-kind" required><option value="Mod de funções (EHR)">Mod de funções (EHR)</option><option value="DLL / Plugin">DLL / Plugin</option><option value="Pacote de funções">Pacote de funções</option><option value="Configuração">Configuração</option></select></div><div class="field"><label for="mod-platforms">Plataformas compatíveis</label><select id="mod-platforms"><option value="both" selected>PC e Mobile</option><option value="windows">Somente PC (Windows)</option><option value="android">Somente Mobile (Android)</option></select></div><div class="field"><label for="mod-version">Versão</label><input id="mod-version" maxlength="20" placeholder="Ex.: 1.0.0"></div><div class="field"><label for="mod-detail">Descrição</label><textarea id="mod-detail" maxlength="400" required placeholder="Descreva as funções e compatibilidade do mod..."></textarea></div><div class="field"><label for="mod-file">Arquivo do mod</label>${showDesktopDropZone ? `<div id="mod-drop-zone" class="mod-drop-zone" role="button" tabindex="0" aria-label="Arraste a pasta do mod para compactar e anexar"><strong>⇧ Arraste a pasta do mod aqui</strong><span>Solte a pasta do EHR ou arquivos do plugin. O SunDash cria um ZIP automaticamente.</span><small>Exclusivo do Host no launcher de PC · Até 100 MB após compactar</small></div>` : ""}<input id="mod-file" type="file" accept=".dll,.zip,application/zip,application/x-zip-compressed,application/octet-stream,application/x-msdownload,application/vnd.microsoft.portable-executable" required>${showDesktopDropZone ? '<button id="mod-select-folder" class="button-secondary" type="button" style="margin-top:9px">Selecionar pasta extraída do WinRAR</button><input id="mod-folder" type="file" webkitdirectory directory multiple hidden><small>Você pode arrastar a pasta ou clicar em “Selecionar pasta extraída do WinRAR”. O SunDash compacta automaticamente.</small>' : '<small>Toque para selecionar uma DLL ou ZIP neste dispositivo.</small>'} · Até 100 MB</div><label class="list-item" style="display:flex;gap:10px;align-items:flex-start;padding:12px"><input id="mod-required" type="checkbox" style="margin-top:3px"><span><strong>Não permitir desativar este mod</strong><small style="display:block">O mod será ativado automaticamente para usuários com plataforma compatível e não poderá ser desativado.</small></span></label><button class="button-primary" type="submit">Escolher e publicar mod</button><span id="upload-status" class="form-note">O arquivo será enviado para o armazenamento do SunDash.</span><p class="form-note">Para mods de PC, envie a pasta completa do plugin ou um ZIP contendo DLLs e dependências. O SunDash instala o pacote em BepInEx/plugins. No Android, continue selecionando o arquivo pelo botão acima; ZIPs de Windows não são compatíveis com Android.</p></form></section>`;
  }
  function openModEditor(id) {
    if (!adminAuthenticated || (state.area !== "host" && state.area !== "admin")) { notify("Apenas Host ou Administrador pode editar mods."); return; }
    const mod = state.mods.find(item => item.id === id);
    if (!mod) { notify("Esse mod não está mais no catálogo. Atualize a lista."); return; }
    const overlay = document.createElement("div");
    overlay.id = "mod-editor-overlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:10002;display:grid;place-items:center;padding:18px;background:rgba(3,8,18,.82);backdrop-filter:blur(9px);overflow:auto";
    const kinds = ["DLL / Plugin", "Mod de funções (EHR)", "Pacote de funções", "Configuração"];
    const currentKind = String(mod.kind || "DLL / Plugin");
    if (!kinds.includes(currentKind)) kinds.unshift(currentKind);
    const kindOptions = kinds.map(value => '<option value="' + escapeHtml(value) + '">' + escapeHtml(value) + '</option>').join("");
    overlay.innerHTML = '<section style="width:min(100%,560px);max-height:92vh;overflow:auto;padding:24px;border:1px solid #31516e;border-radius:18px;background:linear-gradient(145deg,#142b48,#0b1728);box-shadow:0 25px 80px #0009;color:#edf4ff">' +
      '<p style="margin:0 0 7px;color:#66dff3;font-size:10px;font-weight:800;letter-spacing:2px">PAINEL ${userRole === "host" ? "DO HOST" : "DO ADMINISTRADOR"}</p>' +
      '<h2 style="margin:0 0 6px;font-size:24px">Editar publicação</h2><p style="margin:0 0 18px;color:#aabbd0;font-size:13px">Altere as informações que aparecem no catálogo.</p>' +
      '<form id="mod-editor-form" class="form-grid">' +
      '<div class="field"><label for="edit-mod-name">Nome do mod</label><input id="edit-mod-name" maxlength="70" required></div>' +
      '<div class="field"><label for="edit-mod-kind">Tipo de mod</label><select id="edit-mod-kind" required>' + kindOptions + '</select></div>' +
      '<div class="field"><label for="edit-mod-platforms">Plataformas compatíveis</label><select id="edit-mod-platforms"><option value="both">PC e Mobile</option><option value="windows">Somente PC (Windows)</option><option value="android">Somente Mobile (Android)</option></select></div>' +
      '<div class="field"><label for="edit-mod-version">Versão</label><input id="edit-mod-version" maxlength="20" placeholder="Ex.: 1.0.0"></div>' +
      '<div class="field"><label for="edit-mod-detail">Descrição</label><textarea id="edit-mod-detail" maxlength="400" required rows="4"></textarea></div><label class="list-item" style="display:flex;gap:10px;align-items:flex-start;padding:12px"><input id="edit-mod-required" type="checkbox" style="margin-top:3px"><span><strong>Não permitir desativar este mod</strong><small style="display:block">O mod será ativado automaticamente para usuários com plataforma compatível e não poderá ser desativado.</small></span></label>' +
      '<div class="list-item" style="padding:11px"><small>Arquivo DLL atual</small><strong style="overflow-wrap:anywhere">' + escapeHtml(mod.fileName || "Arquivo não identificado") + '</strong><small>O arquivo não será substituído; esta edição altera nome, tipo, versão e descrição.</small></div>' +
      '<div style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;margin-top:8px"><button class="button-secondary" id="cancel-mod-edit" type="button">Cancelar</button><button class="button-primary" id="save-mod-edit" type="submit">Salvar alterações</button></div>' +
      '<p id="mod-edit-status" class="form-note" role="status" style="min-height:18px;margin:0"></p></form></section>';
    document.body.appendChild(overlay);
    const form = overlay.querySelector("#mod-editor-form");
    overlay.querySelector("#edit-mod-name").value = mod.name || "";
    overlay.querySelector("#edit-mod-kind").value = currentKind;
    const currentPlatforms = Array.isArray(mod.platforms) ? mod.platforms : ["android","windows"];
    overlay.querySelector("#edit-mod-platforms").value = currentPlatforms.includes("android") && currentPlatforms.includes("windows") ? "both" : currentPlatforms.includes("windows") ? "windows" : "android";
    overlay.querySelector("#edit-mod-version").value = mod.version === "—" ? "" : (mod.version || "");
    overlay.querySelector("#edit-mod-detail").value = mod.detail || "";
    overlay.querySelector("#edit-mod-required").checked = mod.required === true;
    const close = () => overlay.remove();
    overlay.querySelector("#cancel-mod-edit").addEventListener("click", close);
    overlay.addEventListener("click", event => { if (event.target === overlay) close(); });
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const name = overlay.querySelector("#edit-mod-name").value.trim();
      const kind = overlay.querySelector("#edit-mod-kind").value;
      const platformChoice = overlay.querySelector("#edit-mod-platforms").value;
      const platforms = platformChoice === "both" ? ["android","windows"] : [platformChoice];
      const version = overlay.querySelector("#edit-mod-version").value.trim();
      const detail = overlay.querySelector("#edit-mod-detail").value.trim();
      const required = overlay.querySelector("#edit-mod-required").checked;
      const status = overlay.querySelector("#mod-edit-status");
      const submit = overlay.querySelector("#save-mod-edit");
      if (name.length < 2 || detail.length < 3) { status.textContent = "Confira o nome e a descrição antes de salvar."; return; }
      submit.disabled = true;
      submit.textContent = "Salvando…";
      status.textContent = "Atualizando o catálogo…";
      try {
        const response = await fetch("/api/mod-edit", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id, name, kind, version, detail, required, platforms })
        });
        const responseText = await response.text();
        let data;
        try { data = JSON.parse(responseText); }
        catch (_) { throw new Error("O servidor respondeu com erro (HTTP " + response.status + ")."); }
        if (!response.ok) throw new Error(data.error || "Não foi possível salvar as alterações.");
        if (!data.mod || data.mod.id !== id) throw new Error("O servidor não confirmou a edição.");
        state.mods = state.mods.map(item => item.id === id ? { ...item, ...data.mod } : item);
        close();
        render();
        notify("Informações do mod atualizadas.");
      } catch (error) {
        submit.disabled = false;
        submit.textContent = "Salvar alterações";
        status.textContent = error.message || "Falha ao editar o mod.";
      }
    });
    overlay.querySelector("#edit-mod-name").focus();
  }
  function hostMods() {
    if (!state.mods.length) return `<div class="empty-state"><div class="empty-icon">✦</div><h3>Nenhum mod publicado</h3><p>${userRole === "host" ? "Publique seu primeiro mod para disponibilizá-lo à comunidade." : "Ainda não há mods publicados para editar."}</p>${userRole === "host" ? `<button class="button-primary" data-go="Publicar mod">＋ Publicar mod</button>` : ""}</div>`;
    return `<div class="section-heading"><div><h2>Mods publicados</h2><p>${userRole === "host" ? "Edite, publique e remova as publicações." : "Edite nome, tipo, versão e descrição. Publicação e exclusão são exclusivas do Host."}</p></div><button class="button-secondary" id="refresh-mods" type="button">Atualizar</button></div><div class="grid">${state.mods.map(m => `<article class="mod-card"><span class="tag">${escapeHtml(m.kind || "MOD")} · VERSÃO ${escapeHtml(m.version || "—")}</span><h3 style="margin-top:12px">${escapeHtml(m.name)}</h3><p>${escapeHtml(m.detail)}</p><small class="mod-file-name">${escapeHtml(m.fileName || "Pacote do mod")}</small><button class="button-primary mod-edit" type="button" data-edit-mod="${escapeHtml(m.id)}">Editar informações</button>${userRole === "host" ? `<button class="button-secondary mod-delete" type="button" data-delete-mod="${escapeHtml(m.id)}">Remover publicação</button>` : ""}</article>`).join("")}</div>`;
  }
  function hostSuggestions() {
    return `${publicSuggestionsList("Sugestões da comunidade", true, "community")}${publicSuggestionsList("Sugestões de mods", true, "mod")}`;
  }
  function publicSuggestionsList(heading, allowDelete = false, category = "community") {
    const ownerTokens = JSON.parse(localStorage.getItem("sundash-suggestion-owner-tokens") || "{}");
    const canReplyAsStaff = adminAuthenticated && (userRole === "admin" || userRole === "host");
    const suggestionsInCategory = state.suggestions.filter(item => (item.category || "community") === category);
    const items = suggestionsInCategory.length ? `<div class="list">${suggestionsInCategory.map(s => {
      const replies = Array.isArray(s.replies) ? s.replies : [];
      const ownerToken = ownerTokens[s.id] || "";
      const canReply = canReplyAsStaff || Boolean(ownerToken);
      return `<article class="list-item suggestion-card"><span class="tag">${category === "mod" ? "SUGESTÃO DE MOD" : "SUGESTÃO DA COMUNIDADE"}</span>${s.authorRole === "admin" ? `<span class="tag admin-suggestion-author">✦ ADMIN · ${escapeHtml(s.authorName || "Administrador")}</span>` : s.authorRole === "host" ? `<span class="tag admin-suggestion-author">✦ HOST</span>` : ""}<strong>${escapeHtml(s.name || "Visitante")}</strong><p>${escapeHtml(s.text)}</p><small>${s.createdAt ? new Date(s.createdAt).toLocaleString("pt-BR") : ""}</small>
        ${replies.length ? `<div class="suggestion-replies">${replies.map(reply => `<div class="suggestion-reply ${reply.role === "host" ? "host-reply" : "admin-reply"}"><strong>${reply.role === "host" ? "✦ HOST RESPONDEU" : reply.role === "author" ? `✦ ${escapeHtml(reply.author || s.name || "AUTOR")} RESPONDEU` : `✦ ${escapeHtml(reply.author || "ADMINISTRADOR RESPONDEU")}`}</strong><p>${escapeHtml(reply.text)}</p><small>${reply.createdAt ? new Date(reply.createdAt).toLocaleString("pt-BR") : ""}</small>${canReply && (userRole === "host" || (userRole === "admin" && reply.role === "admin")) ? `<button class="button-secondary suggestion-delete-reply" type="button" data-delete-reply="${escapeHtml(s.id)}" data-reply-id="${escapeHtml(reply.id)}">Apagar resposta</button>` : ""}</div>`).join("")}</div>` : ""}
        ${canReply ? `<button class="button-secondary suggestion-reply-open" type="button" data-reply-suggestion="${escapeHtml(s.id)}" data-owner-reply="${ownerToken ? "1" : "0"}">↩ Responder</button><form class="suggestion-reply-form" data-reply-form="${escapeHtml(s.id)}" data-owner-token="${escapeHtml(ownerToken)}" hidden><label>Resposta como ${canReplyAsStaff ? (userRole === "host" ? "HOST" : "ADMINISTRADOR " + (adminIdentity || "dash").toUpperCase()) : "AUTOR DA SUGESTÃO"}</label><textarea name="message" maxlength="1200" minlength="2" required placeholder="Escreva uma resposta para esta ideia..."></textarea><div class="suggestion-reply-actions"><button class="button-primary" type="submit">Publicar resposta</button><button class="button-secondary" type="button" data-cancel-reply>Cancelar</button></div></form>` : ""}
        ${allowDelete ? `<button class="button-secondary suggestion-delete" type="button" data-delete-suggestion="${escapeHtml(s.id)}">Apagar mensagem</button>` : ""}
      </article>`;
    }).join("")}</div>` : `<div class="empty-state"><div class="empty-icon">✎</div><h3>${category === "mod" ? "Nenhuma sugestão de mod ainda" : "Nenhuma sugestão ainda"}</h3><p>${category === "mod" ? "Quando alguém sugerir um mod, ele aparecerá aqui para todos." : "Quando alguém enviar uma ideia, ela aparecerá aqui para todos."}</p></div>`;
    return `<div class="section-heading"><div><h2>${heading}</h2><p>Todos podem ver as ideias. O autor de cada sugestão, o Host e os Administradores podem responder; os demais apenas acompanham.</p></div><button class="button-secondary" data-refresh-suggestions="${category}" type="button">Atualizar</button></div>${items}`;
  }
  async function loadAdminSuggestions() {
    try {
      const response = await fetch("/api/suggestions", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível carregar");
      const data = await response.json();
      state.suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
      state.suggestionsLoaded = true;
      if (state.tab === "Sugestões" || state.tab === "Sugestões") render();
    } catch (error) { notify("Não foi possível atualizar as sugestões."); }
  }
  function requests() {
    return `<div class="empty-state"><div class="empty-icon">↗</div><h3>Nenhuma solicitação pendente</h3><p>As solicitações da comunidade aparecerão aqui quando esse recurso estiver conectado a um sistema de contas.</p></div>`;
  }

  function hostDiagnostics() {
    const nativeExportAvailable = !!(window.SunDashNative && typeof window.SunDashNative.exportDiagnostics === "function");
    const items = state.diagnostics.length
      ? state.diagnostics.map(item => `<article class="panel diagnostic-card" style="margin-top:14px">
          <div class="section-heading">
            <div><h3>${escapeHtml(item.device || "Teste Android")}</h3><p>${item.createdAt ? new Date(item.createdAt).toLocaleString("pt-BR") : "Data não informada"}</p></div>
            <button class="button-secondary" type="button" data-delete-diagnostic="${escapeHtml(item.id)}">Apagar</button>
          </div>
          <div class="list-item"><small>SunDash: ${escapeHtml(item.sunDashVersion || "não identificado")}</small><small>Among Us: ${escapeHtml(item.amongUsVersion || "não identificado")}</small></div>
          <details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">Ver relatório completo</summary>
            <pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:520px;overflow:auto;padding:14px;border-radius:10px;background:rgba(0,0,0,.22);font:11px/1.5 ui-monospace,monospace">${escapeHtml(item.report || "")}</pre>
          </details>
        </article>`).join("")
      : `<div class="empty-state"><div class="empty-icon">⌕</div><h3>Nenhum diagnóstico salvo</h3><p>Cole abaixo o relatório exportado pelo SunDash Android. Depois de salvar, ele ficará disponível aqui para consulta.</p></div>`;
    return `<section class="panel">
      <p class="eyebrow">FERRAMENTAS DO HOST</p><h3>Diagnósticos do Android</h3>
      <p>Quando o painel estiver aberto pelo APK Android, use o botão para gerar o relatório neste aparelho. O Android abrirá o compartilhamento; copie o texto e cole no campo abaixo.</p><button class="button-secondary" id="diagnostic-export-device" type="button" ${nativeExportAvailable ? "" : "disabled"}>Gerar relatório deste aparelho</button><small class="form-note">No navegador do PC, cole aqui o relatório compartilhado pelo celular.</small>
      <form id="diagnostic-form" class="form-grid" style="margin-top:18px">
        <div class="field"><label for="diagnostic-device">Identificação do teste</label><input id="diagnostic-device" maxlength="60" value="Teste Android" placeholder="Ex.: Celular do teste"></div>
        <div class="field"><label for="diagnostic-report">Relatório completo</label><textarea id="diagnostic-report" rows="9" maxlength="45000" required placeholder="Cole aqui o texto completo do relatório de diagnóstico..."></textarea><small>Máximo de 45.000 caracteres. O conteúdo será armazenado de forma privada.</small></div>
        <button class="button-primary" type="submit">Salvar relatório</button>
        <span id="diagnostic-status" class="form-note" role="status">Somente o Host autenticado consegue visualizar ou apagar os relatórios salvos.</span>
      </form>
    </section>
    <div class="section-heading" style="margin-top:22px"><div><h2>Relatórios recebidos · ${state.diagnostics.length}</h2><p>Os 25 relatórios mais recentes aparecem aqui.</p></div><button class="button-secondary" id="refresh-diagnostics" type="button">Atualizar</button></div>
    ${items}`;
  }

  async function loadDiagnostics() {
    if (state.diagnosticsLoading) return;
    state.diagnosticsLoading = true;
    try {
      const response = await fetch("/api/diagnostics", { credentials:"same-origin", cache:"no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não foi possível carregar os diagnósticos.");
      state.diagnostics = Array.isArray(data.diagnostics) ? data.diagnostics : [];
      state.diagnosticsLoaded = true;
      if (state.area === "host" && state.tab === "Diagnósticos") render();
    } catch (error) {
      notify(error.message || "Não foi possível carregar os diagnósticos.");
    } finally {
      state.diagnosticsLoading = false;
    }
  }

  const notificationReadKey = "sundash-notifications-read-v1";
  let sundashNotifications = [];
  let notificationModalOpen = false;
  function readNotificationIds() {
    try {
      const value = JSON.parse(localStorage.getItem(notificationReadKey) || "[]");
      return new Set(Array.isArray(value) ? value.filter(id => typeof id === "string") : []);
    } catch (_) { return new Set(); }
  }
  function saveReadNotificationIds(ids) {
    try { localStorage.setItem(notificationReadKey, JSON.stringify(Array.from(ids))); } catch (_) {}
  }
  function updateNotificationBell() {
    const dot = $("#notification-dot");
    const bell = $("#notification-bell");
    if (!dot || !bell) return;
    const read = readNotificationIds();
    const unread = sundashNotifications.some(item => !read.has(item.id));
    dot.hidden = !unread;
    bell.setAttribute("aria-label", unread ? "Notificações não lidas" : "Notificações");
  }
  async function loadNotifications() {
    if (!isLauncherEnvironment) return;
    try {
      const response = await fetch("/api/notifications", { credentials:"same-origin", cache:"no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Não foi possível carregar as notificações.");
      sundashNotifications = Array.isArray(data.notifications) ? data.notifications : [];
      updateNotificationBell();
      if (notificationModalOpen) renderNotificationModal();
    } catch (error) {
      console.warn("SunDash notifications unavailable", error);
    }
  }
  async function restoreAdminSession() {
    try {
      const response = await fetch("/api/admin-login", { credentials:"same-origin", cache:"no-store" });
      const data = await response.json().catch(() => ({}));
      if (response.ok && data.authenticated && ["admin","host"].includes(data.role)) {
        adminAuthenticated = true;
        userRole = data.role;
        adminIdentity = data.role === "admin" ? (data.identity || "volkmann") : null;
      } else {
        adminAuthenticated = false;
        userRole = "guest";
        adminIdentity = null;
      }
    } catch (_) {}
  }
  async function openNotifications() {
    if (!isLauncherEnvironment) return;
    await restoreAdminSession();
    notificationModalOpen = true;
    renderNotificationModal();
  }
  function renderNotificationModal(selectedId) {
    let overlay = $("#sundash-notifications-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "sundash-notifications-overlay";
      overlay.className = "sundash-notifications-overlay";
      overlay.setAttribute("role", "presentation");
      document.body.appendChild(overlay);
    }
    const selected = selectedId ? sundashNotifications.find(item => item.id === selectedId) : null;
    const canPublish = adminAuthenticated && (userRole === "admin" || userRole === "host");
    const read = readNotificationIds();
    const unreadCount = sundashNotifications.filter(item => !read.has(item.id)).length;
    overlay.innerHTML = `<section class="sundash-notifications-card" role="dialog" aria-modal="true" aria-labelledby="sundash-notifications-title">
      <header class="sundash-notifications-header"><div><p class="eyebrow">CENTRAL DO SUNDASH</p><h2 id="sundash-notifications-title">${selected ? "Notificação" : "Notificações"}</h2></div><button type="button" class="notification-close" aria-label="Fechar">×</button></header>
      ${selected ? `<article class="notification-detail"><p class="notification-meta">${escapeHtml(selected.author || "SUNDASH")} · ${selected.createdAt ? new Date(selected.createdAt).toLocaleString("pt-BR") : ""}</p><h3>${escapeHtml(selected.title)}</h3><p class="notification-message">${escapeHtml(selected.message).replace(/\n/g,"<br>")}</p><div class="notification-detail-actions"><button type="button" class="button-secondary" data-notification-back>Voltar</button>${read.has(selected.id) ? '<span class="notification-read-label">✓ Lida</span>' : '<button type="button" class="button-primary" data-notification-read="' + escapeHtml(selected.id) + '">Marcar como lida</button>'}${canPublish ? '<button type="button" class="button-secondary notification-delete-button" data-delete-notification="' + escapeHtml(selected.id) + '">Apagar para todos</button>' : ''}</div></article>` : `
        <p class="notification-summary">${unreadCount ? unreadCount + " notificação(ões) não lida(s)" : "Você está em dia! Nenhuma notificação não lida."}</p>
        <div class="notification-list">${sundashNotifications.length ? sundashNotifications.map(item => `<div class="notification-list-item ${read.has(item.id) ? "is-read" : "is-unread"}"><button type="button" class="notification-item-open" data-open-notification="${escapeHtml(item.id)}"><span class="notification-item-dot"></span><span class="notification-item-copy"><strong>${escapeHtml(item.title)}</strong><small>${item.createdAt ? new Date(item.createdAt).toLocaleString("pt-BR") : ""}</small><span>${escapeHtml(item.message.slice(0,120))}${item.message.length > 120 ? "…" : ""}</span></span><b>›</b></button></div>`).join("") : '<div class="empty-state"><div class="empty-icon">🔔</div><h3>Nenhuma novidade por enquanto</h3><p>Quando o Admin ou o Host publicar uma novidade, ela aparecerá aqui.</p></div>'}</div>
        ${canPublish ? `<form id="notification-publish-form" class="notification-publish-form"><h3>Publicar novidade</h3><label for="notification-title">Título</label><input id="notification-title" name="title" maxlength="90" minlength="3" required placeholder="Ex.: Atualização importante"><label for="notification-message">Mensagem</label><textarea id="notification-message" name="message" maxlength="1800" minlength="2" required placeholder="Escreva a novidade para todos os usuários..."></textarea><button class="button-primary" type="submit">Enviar para todos</button></form>` : ""}
      `}
    </section>`;
    overlay.querySelector(".notification-close")?.addEventListener("click", closeNotificationModal);
    overlay.onclick = event => { if (event.target === overlay) closeNotificationModal(); };
    overlay.querySelectorAll("[data-open-notification]").forEach(button => button.addEventListener("click", () => renderNotificationModal(button.dataset.openNotification)));
    overlay.querySelectorAll("[data-delete-notification]").forEach(button => button.addEventListener("click", async () => {
      if (!adminAuthenticated || !["admin","host"].includes(userRole)) { notify("Apenas Host e Administrador podem apagar notificações."); return; }
      const id = button.dataset.deleteNotification;
      if (!id || !(await confirmSunDash("Esta notificação será apagada para todos os usuários e não poderá ser recuperada.", "Apagar notificação?"))) return;
      button.disabled = true; button.textContent = "…";
      try {
        const response = await fetch("/api/notifications", { method:"DELETE", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body:JSON.stringify({id}) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Não foi possível apagar.");
        const ids = readNotificationIds(); ids.delete(id); saveReadNotificationIds(ids);
        sundashNotifications = sundashNotifications.filter(item => item.id !== id);
        updateNotificationBell(); renderNotificationModal(); notify("Notificação apagada para todos.");
      } catch (error) {
        notify(error.message || "Falha ao apagar notificação."); button.disabled = false; button.textContent = "×";
      }
    }));
    overlay.querySelector("[data-notification-back]")?.addEventListener("click", () => renderNotificationModal());
    overlay.querySelector("[data-notification-read]")?.addEventListener("click", () => {
      const ids = readNotificationIds();
      ids.add(overlay.querySelector("[data-notification-read]").dataset.notificationRead);
      saveReadNotificationIds(ids);
      updateNotificationBell();
      renderNotificationModal(selectedId);
    });
    overlay.querySelector("#notification-publish-form")?.addEventListener("submit", async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const submit = form.querySelector("button[type=submit]");
      const title = form.elements.title.value.trim();
      const message = form.elements.message.value.trim();
      submit.disabled = true;
      submit.textContent = "Publicando…";
      try {
        const response = await fetch("/api/notifications", { method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body:JSON.stringify({title,message}) });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Não foi possível publicar.");
        await loadNotifications();
        renderNotificationModal();
        notify("Notificação enviada para todos!");
      } catch (error) {
        notify(error.message || "Falha ao publicar a notificação.");
        submit.disabled = false;
        submit.textContent = "Enviar para todos";
      }
    });
  }
  function closeNotificationModal() {
    notificationModalOpen = false;
    $("#sundash-notifications-overlay")?.remove();
  }
  function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function render() {
    renderNav();
    const inAdminPanel = state.area !== "guest" && adminAuthenticated;
    const isHost = userRole === "host";
    const activePanel = inAdminPanel ? (isHost ? "host" : "admin") : "guest";
    const previousPanel = content.dataset.panelView || "guest";
    content.dataset.panelView = activePanel;
    if (activePanel !== previousPanel && activePanel !== "guest") {
      content.classList.remove("role-panel-enter");
      void content.offsetWidth;
      content.classList.add("role-panel-enter");
    } else if (activePanel === "guest") {
      content.classList.remove("role-panel-enter");
    }
    document.querySelectorAll("[data-area]").forEach(button => button.classList.toggle("active", !inAdminPanel && button.dataset.area === "guest"));
    const adminAreaButton = $("#admin-login");
    if (adminAreaButton) {
      adminAreaButton.classList.toggle("active", inAdminPanel && !isHost);
      const hostAreaButton = $("#host-login");
      if (hostAreaButton) {
        hostAreaButton.classList.toggle("active", inAdminPanel && isHost);
        hostAreaButton.setAttribute("aria-pressed", String(inAdminPanel && isHost));
      }
      adminAreaButton.setAttribute("aria-pressed", String(inAdminPanel && !isHost));
      adminAreaButton.textContent = "Admin";
      const roleActions = $("#role-session-actions");
      const roleSwitchToggle = $("#role-switch-toggle");
      if (roleActions) {
        roleActions.hidden = !adminAuthenticated;
        roleActions.classList.toggle("host-session", adminAuthenticated && isHost);
      }
      if (roleSwitchToggle) roleSwitchToggle.hidden = !adminAuthenticated || !isHost;
    }
    kicker.textContent = inAdminPanel ? (isHost ? "PAINEL DO HOST" : "PAINEL DO ADMINISTRADOR") : "BEM-VINDO AO SUNDASH";
    title.textContent = state.tab;
    const views = state.area === "guest" ? {"Início":home,"Download":downloads,"Mods":mods,"Jogar":play,"Sugestões":suggestions,"Perfil":profile,"Configurações":settings} : (isHost ? {"Visão geral":hostOverview,"Gerenciar mods":hostMods,"Publicar mod":publish,"Notificações":hostNotifications,"Sugestões":hostSuggestions,"Solicitações":requests,"Diagnósticos":hostDiagnostics} : {"Visão geral":hostOverview,"Gerenciar mods":hostMods,"Notificações":hostNotifications,"Sugestões":hostSuggestions,"Solicitações":requests});
    content.innerHTML = (views[state.tab] || home)();
    content.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => {
      if (btn.dataset.go === "Publicar mod" && inAdminPanel && !isHost) { showPublishPermissionDialog(); return; }
      if (btn.dataset.go === "Jogar" && state.updateRequired) { showUpdateRequired(); notify("A atualização é obrigatória para jogar."); return; }
      setTab(btn.dataset.go);
    }));
    const refreshDesktopProfile = $("#profile-refresh-game");
    if (refreshDesktopProfile) refreshDesktopProfile.addEventListener("click", refreshDesktopProfileDetection);
    const connectAccount = $("#profile-connect-account");
    if (connectAccount) connectAccount.addEventListener("click", () => {
      if (window.SunDashNative && typeof window.SunDashNative.openInnerslothAccounts === "function") window.SunDashNative.openInnerslothAccounts();
      else window.open("https://accounts.innersloth.com/", "_blank", "noopener");
    });
    const openPlayGames = $("#profile-open-play-games");
    if (openPlayGames) openPlayGames.addEventListener("click", () => {
      if (window.SunDashNative && typeof window.SunDashNative.openGooglePlayGames === "function") {
        const result = window.SunDashNative.openGooglePlayGames();
        if (result === "opened") notify("Google Play Games aberto. Confira a conta padrão e o login automático.");
        else if (result === "store_opened") notify("Google Play Games não está instalado. Abrimos a página oficial para instalar.");
        else notify("Não foi possível abrir o Google Play Games neste aparelho.");
      } else window.open("https://play.google.com/store/apps/details?id=com.google.android.play.games", "_blank", "noopener");
    });
    const desktopDetect = $("#profile-refresh-game");
    if (desktopDetect) desktopDetect.addEventListener("click", async () => {
      desktopDetect.disabled = true; desktopDetect.textContent = "Verificando…";
      await refreshDesktopProfileDetection();
      desktopDetect.disabled = false; desktopDetect.textContent = "Verificar jogo";
    });
    const desktopSource = $("#desktop-game-source");
    if (desktopSource) desktopSource.addEventListener("change", async () => {
      try {
        await window.SunDashDesktop.setPreferredGame(desktopSource.value);
        state.desktopPreferredSource = desktopSource.value;
        notify(desktopSource.value ? "Origem preferida atualizada." : "Origem preferida definida como automática.");
      } catch (error) { notify(error.message || "Não foi possível salvar a preferência."); desktopSource.value = state.desktopPreferredSource; }
    });
    const desktopLoader = $("#desktop-check-loader");
    if (desktopLoader) desktopLoader.addEventListener("click", async () => { const output = $("#desktop-loader-status"); desktopLoader.disabled = true; desktopLoader.textContent = "Verificando…"; try { const report = await window.SunDashDesktop.getLoaderStatus(); if (output) output.innerHTML = (report.components || []).map(item => `<span class="tag" style="display:inline-flex;margin:3px 6px 3px 0">${item.ok ? "✓" : "✕"} ${escapeHtml(item.name)}</span>`).join("") + `<p>${escapeHtml(report.message || (report.ready ? "BepInEx detectado." : "BepInEx ainda não está instalado."))}</p>`; notify(report.ready ? "BepInEx detectado." : "O loader ainda não está completo."); } catch (error) { if (output) output.textContent = error.message || "Falha ao verificar o loader."; } finally { desktopLoader.disabled = false; desktopLoader.textContent = "Verificar loader"; } });
    const loaderCheck = $("#check-loader-components");
    if (loaderCheck) loaderCheck.addEventListener("click", () => {
      const output = $("#loader-components-status");
      if (!window.SunDashNative || typeof window.SunDashNative.getLoaderStatus !== "function") {
        if (output) output.textContent = "A verificação detalhada dos componentes está disponível no APK Android atualizado.";
        return;
      }
      try {
        const report = JSON.parse(window.SunDashNative.getLoaderStatus());
        if (output) output.innerHTML = report.components.map(item => `<span class="tag" style="display:inline-flex;margin:3px 6px 3px 0">${item.ok ? "✓" : "✕"} ${escapeHtml(item.name)}</span>`).join("") + `<p>${report.ready ? "Componentes principais encontrados no APK." : "Há componentes ausentes neste APK. Reinstale uma versão íntegra ou envie o diagnóstico."}</p>`;
        notify(report.ready ? "Componentes principais do loader encontrados." : "Foram encontrados componentes ausentes no APK.");
      } catch (_) { if (output) output.textContent = "Não foi possível verificar os componentes do APK."; }
    });
    const diagnosticsButton = $("#settings-export-diagnostics");
    if (diagnosticsButton && window.SunDashDesktop) diagnosticsButton.addEventListener("click", async () => { try { const result = await window.SunDashDesktop.exportDiagnostics(); notify(result.status === "saved" ? "Diagnóstico exportado." : "Exportação cancelada."); } catch (error) { notify(error.message || "Falha ao exportar diagnóstico."); } });
    else if (diagnosticsButton) diagnosticsButton.addEventListener("click", () => {
      if (window.SunDashNative && typeof window.SunDashNative.exportDiagnostics === "function") {
        window.SunDashNative.exportDiagnostics();
      } else {
        notify("O relatório completo está disponível no APK Android do SunDash.");
      }
    });
    content.querySelectorAll("[data-theme-choice]").forEach(button => button.addEventListener("click", () => {
      applyTheme(button.dataset.themeChoice);
      render();
      notify(button.dataset.themeChoice === "light" ? "Tema branco ativado." : "Tema escuro ativado.");
    }));
    if (state.tab === "Sugestões" && !state.suggestionsLoaded) loadAdminSuggestions();
    if (userRole === "host" && state.tab === "Diagnósticos" && !state.diagnosticsLoaded) loadDiagnostics();
    content.querySelectorAll("[data-reply-suggestion]").forEach(button => button.addEventListener("click", () => {
      if (!button.dataset.ownerReply && (!adminAuthenticated || !["admin","host"].includes(userRole))) { notify("Somente o autor desta sugestão, o Host ou um Administrador podem responder."); return; }
      const form = content.querySelector('[data-reply-form="' + button.dataset.replySuggestion + '"]');
      if (form) { form.hidden = !form.hidden; if (!form.hidden) form.querySelector("textarea").focus(); }
    }));
    content.querySelectorAll("[data-cancel-reply]").forEach(button => button.addEventListener("click", () => { const form=button.closest("form"); if(form) form.hidden=true; }));
    content.querySelectorAll("[data-reply-form]").forEach(form => form.addEventListener("submit", async event => {
      event.preventDefault();
      const ownerToken = form.dataset.ownerToken || "";
      const isStaff = adminAuthenticated && ["admin","host"].includes(userRole);
      if (!isStaff && !ownerToken) { notify("Somente o autor desta sugestão, o Host ou um Administrador podem responder."); return; }
      const textarea=form.querySelector("textarea"), submit=form.querySelector('button[type="submit"]'), message=textarea.value.trim();
      if(message.length<2 || message.length>1200){notify("A resposta deve ter entre 2 e 1.200 caracteres.");return;}
      submit.disabled=true; submit.textContent="Publicando…";
      try {
        const response=await fetch("/api/suggestions",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"reply",id:form.dataset.replyForm,message,ownerToken})});
        const data=await response.json(); if(!response.ok) throw new Error(data.error || "Não foi possível responder.");
        state.suggestions=state.suggestions.map(item=>item.id===data.suggestion.id?data.suggestion:item);
        render(); notify("Resposta publicada para toda a comunidade.");
      } catch(error) { submit.disabled=false; submit.textContent="Publicar resposta"; notify(error.message || "Falha ao publicar resposta."); }
    }));
    content.querySelectorAll("[data-refresh-suggestions]").forEach(button => button.addEventListener("click", () => { state.suggestionsLoaded=false; loadAdminSuggestions(); }));
    content.querySelectorAll("[data-delete-suggestion]").forEach(button => button.addEventListener("click", async () => {
      const id = button.dataset.deleteSuggestion;
      if (!id || !(await confirmSunDash("Esta sugestão será removida para todos e não poderá ser recuperada.", "Apagar sugestão?"))) return;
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
    const exportDeviceDiagnostics = $("#diagnostic-export-device");
    if (exportDeviceDiagnostics) exportDeviceDiagnostics.addEventListener("click", () => {
      if (window.SunDashNative && typeof window.SunDashNative.exportDiagnostics === "function") window.SunDashNative.exportDiagnostics();
      else notify("Abra o painel pelo APK Android para gerar um relatório neste aparelho.");
    });
    const refreshDiagnostics = $("#refresh-diagnostics");
    if (refreshDiagnostics) refreshDiagnostics.addEventListener("click", () => loadDiagnostics());
    const diagnosticForm = $("#diagnostic-form");
    if (diagnosticForm) diagnosticForm.addEventListener("submit", async event => {
      event.preventDefault();
      if (!adminAuthenticated || userRole !== "host") { notify("Apenas o Host pode salvar relatórios."); return; }
      const report = $("#diagnostic-report").value.trim();
      const device = $("#diagnostic-device").value.trim() || "Teste Android";
      const status = $("#diagnostic-status");
      const submit = diagnosticForm.querySelector('button[type="submit"]');
      if (report.length < 100 || report.length > 45000) { if (status) status.textContent = "Cole um relatório válido com até 45.000 caracteres."; return; }
      submit.disabled = true; submit.textContent = "Salvando...";
      if (status) status.textContent = "Enviando relatório privado...";
      try {
        const response = await fetch("/api/diagnostics", { method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body:JSON.stringify({device,report}) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Não foi possível salvar o relatório.");
        state.diagnostics.unshift(data.diagnostic);
        state.diagnosticsLoaded = true;
        render();
        notify("Relatório salvo no painel do Host.");
      } catch (error) {
        submit.disabled = false; submit.textContent = "Salvar relatório";
        if (status) status.textContent = error.message || "Falha ao salvar relatório.";
      }
    });
    content.querySelectorAll("[data-suggestion-form]").forEach(sf => sf.addEventListener("submit", async e => {
      e.preventDefault();
      const category=sf.dataset.suggestionForm;
      const author=sf.querySelector('[name="author"]').value.trim();
      const value=sf.querySelector('[name="message"]').value.trim();
      const status=sf.querySelector('[role="status"]');
      if(author.length<2||author.length>32){if(status)status.textContent="Digite um nome válido com pelo menos 2 caracteres."; sf.querySelector('[name="author"]').focus(); return;}
      if(value.length<3||value.length>600){if(status)status.textContent="A descrição deve ter entre 3 e 600 caracteres."; sf.querySelector('[name="message"]').focus(); return;}
      const submit=sf.querySelector("button[type=submit]");
      if(status)status.textContent="Enviando sua sugestão…";
      submit.disabled=true; submit.textContent="Enviando...";
      try {
        const ownerToken = (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)));
        const response=await fetch("/api/suggestions",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:author,text:value,category,ownerToken})});
        const data=await response.json(); if(!response.ok) throw new Error(data.error || "Falha no envio");
        const ownerTokens = JSON.parse(localStorage.getItem("sundash-suggestion-owner-tokens") || "{}");
        ownerTokens[data.suggestion.id] = ownerToken;
        localStorage.setItem("sundash-suggestion-owner-tokens", JSON.stringify(ownerTokens));
        state.suggestions.unshift(data.suggestion); state.suggestionsLoaded=true; render();
        notify(category==="mod" ? "Sugestão de mod publicada para toda a comunidade!" : "Sugestão publicada para toda a comunidade!");
      } catch(error) { submit.disabled=false; submit.textContent="Enviar sugestão"; notify(error.message || "Não foi possível enviar a sugestão."); }
    }));
    if ((state.tab === "Mods" || state.tab === "Jogar") && !state.modsLoaded && !state.modsLoading && !state.modsError) loadMods();
    if (state.area !== "guest" && !state.modsLoaded && !state.modsLoading && !state.modsError) loadMods();
    window.addEventListener("sundash:mods-updated", event => { state.mods = event.detail || []; state.modsLoaded = true; notify("Mod publicado no catálogo!"); });
    
  }
  document.addEventListener("click", async event => {
    const desktopCheck = event.target.closest("#desktop-check-updates");
    if (desktopCheck) {
      if (!window.SunDashDesktop || typeof window.SunDashDesktop.checkForUpdates !== "function") { notify("A verificação de atualizações está disponível no aplicativo para PC."); return; }
      const status = $("#desktop-update-status"); desktopCheck.disabled = true; desktopCheck.textContent = "Verificando…";
      try {
        const result = await window.SunDashDesktop.checkForUpdates();
        const messages = {available:"Atualização encontrada. O download está acontecendo em segundo plano.", "not-available":"Você já está usando a versão mais recente.", checking:"A verificação já está em andamento.", downloaded:"Atualização pronta para instalar. Reinicie o SunDash quando desejar.", dev:"A verificação de atualizações fica disponível na versão instalada."};
        desktopUpdateStatus = result && result.message ? result.message : messages[result && result.status] || "Não foi possível concluir a verificação.";
      } catch (error) { desktopUpdateStatus = error && error.message ? error.message : "Falha ao verificar atualizações."; }
      if (status) status.textContent = desktopUpdateStatus;
      desktopCheck.disabled = false; desktopCheck.textContent = "Verificar atualizações"; return;
    }
    const suggestionChoice = event.target.closest("[data-suggestion-choice]");
    if (suggestionChoice) { state.suggestionMode = suggestionChoice.dataset.suggestionChoice; render(); return; }
    if (event.target.closest("[data-suggestion-back]")) { state.suggestionMode = null; render(); return; }
    const editModButton = event.target.closest("[data-edit-mod]");
    if (editModButton) {
      openModEditor(editModButton.getAttribute("data-edit-mod"));
      return;
    }
    const deleteMod=event.target.closest("[data-delete-mod]");
    if(deleteMod){
      if(!adminAuthenticated || userRole!=="host"){notify("Apenas o Host pode remover mods.");return;}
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
      if (await mustBlockLaunchForUpdate() || state.updateRequired) { showUpdateRequired(); notify("Atualize o SunDash ou o Among Us antes de jogar."); return; }
      const hasAccountLink = localStorage.getItem("sundash-account-link-ack-v2") === "1" && !!localStorage.getItem("sundash-account-link-store");
      const steamGameDetected = Boolean(window.SunDashDesktop && state.desktopDetectedSource && state.desktopDetectedSource.source === "steam");
      // Se o SunDash identificou a instalação selecionada como Steam, não exibe
      // o aviso de convidado: a abertura será feita pela própria conta Steam.
      if (!hasAccountLink && !steamGameDetected && !(await confirmGuestLaunch())) return;
      const status=document.querySelector("#launch-status");
      launch.disabled=true;launch.textContent="Abrindo Among Us…";
      try{
        if(window.SunDashDesktop && typeof window.SunDashDesktop.openAmongUs==="function"){
          showDashKoreLaunching();
          const selectedMods = state.mods.filter(m => isModActive(m.id));
          const invalidMod = selectedMods.find(m => !/\.(dll|zip)$/i.test(String(m.fileName || "")));
          if (invalidMod) { if (status) status.textContent = "O mod \"" + invalidMod.name + "\" não é uma DLL ou pacote ZIP aceito pelo loader Windows."; notify("Este arquivo não pode ser instalado pelo BepInEx Windows."); launch.disabled = false; launch.textContent = "▶ Abrir Among Us"; return; }
          const payload = JSON.stringify(selectedMods.map(m => ({id:m.id,fileName:m.fileName,name:m.name,version:m.version,kind:m.kind})));
          const result = await window.SunDashDesktop.openAmongUs(payload);
          if (status) status.textContent = result.message || "Solicitação de abertura enviada ao Steam.";
          if (result.status === "opened" || result.status === "steam-launch-requested") notify("Abrindo Among Us pelo Steam…");
          else notify(result.message || "Among Us não foi encontrado neste computador.");
        } else if(window.SunDashNative && typeof window.SunDashNative.openAmongUs==="function"){
          if(!state.modsLoaded){
            if(status)status.textContent="O catálogo de mods ainda está carregando ou não foi atualizado. Tente novamente quando a lista aparecer.";
            notify("Aguarde o catálogo de mods carregar antes de abrir o jogo.");
            launch.disabled=false;launch.textContent="▶ Abrir Among Us";
            return;
          }
          const selectedMods=state.mods.filter(m=>isModActive(m.id) && isModCompatibleWithCurrentPlatform(m));
          const invalidMod=selectedMods.find(m=>!/\.dll$|\.zip$/i.test(String(m.fileName||"")));
          if(invalidMod){
            if(status)status.textContent="O mod \"" + invalidMod.name + "\" não é uma DLL ou pacote ZIP válido para Android.";
            notify("Este arquivo não pode ser instalado no Android.");
            launch.disabled=false;launch.textContent="▶ Abrir Among Us";
            return;
          }
          const payload=JSON.stringify(selectedMods.map(m=>({id:m.id,fileName:m.fileName,name:m.name,version:m.version,kind:m.kind,platforms:m.platforms})));
          showDashKoreLaunching();
          const result=window.SunDashNative.openAmongUs(payload);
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
      }catch(error){const detail = error && error.message ? error.message : "Erro desconhecido."; if(status)status.textContent="Falha ao abrir Among Us: " + detail; notify("Falha ao abrir Among Us: " + detail);}
      finally{setTimeout(hideDashKoreLaunching,1800);launch.disabled=false;launch.textContent="▶ Abrir Among Us";}
    }

    const stopGame = event.target.closest("#stop-among-us");
    if (stopGame) {
      stopGame.disabled = true;
      stopGame.textContent = "Parando…";
      try {
        let result = "stop_requested";
        if (window.SunDashDesktop && typeof window.SunDashDesktop.stopAmongUs === "function") {
          const response = await window.SunDashDesktop.stopAmongUs();
          result = response && response.status ? response.status : "stop_failed";
          if (response && response.message) notify(response.message);
        } else if (window.SunDashNative && typeof window.SunDashNative.stopAmongUs === "function") {
          result = window.SunDashNative.stopAmongUs();
        } else {
          notify("A opção de parar não está disponível nesta versão do launcher.");
          stopGame.disabled = false;
          stopGame.textContent = "■ Parar";
          return;
        }
        state.tab = "Início";
        render();
        if (result === "stopped" || result === "stop_requested") notify("Among Us interrompido. Voltando ao menu do SunDash.");
        else if (result === "not-running") notify("O Among Us não estava em execução. Voltando ao menu.");
        else notify("Não foi possível parar o Among Us; voltando ao menu do SunDash.");
      } catch (error) {
        notify(error && error.message ? error.message : "Falha ao parar o Among Us.");
        stopGame.disabled = false;
        stopGame.textContent = "■ Parar";
      }
      return;
    }

    const refreshMods = event.target.closest("#refresh-mods");
    if (refreshMods) { refreshMods.disabled = true; refreshMods.textContent = "Atualizando…"; state.modsLoaded = false; await loadMods(); return; }
    const refreshSuggestions = event.target.closest("#refresh-suggestions");
    if (refreshSuggestions) { refreshSuggestions.disabled = true; refreshSuggestions.textContent = "Atualizando…"; await loadAdminSuggestions(); return; }
    const refreshHostNotifications = event.target.closest("#host-refresh-notifications");
    if (refreshHostNotifications) { refreshHostNotifications.disabled = true; refreshHostNotifications.textContent = "Atualizando…"; await loadNotifications(); render(); return; }
    const deleteHostNotification = event.target.closest("[data-host-delete-notification]");
    if (deleteHostNotification) {
      if (!adminAuthenticated || !["admin","host"].includes(userRole)) { notify("Apenas Host e Administrador podem apagar notificações."); return; }
      const id = deleteHostNotification.getAttribute("data-host-delete-notification");
      if (!id || !(await confirmSunDash("Esta notificação será apagada para todos os usuários e não poderá ser recuperada.", "Apagar notificação?"))) return;
      deleteHostNotification.disabled = true; deleteHostNotification.textContent = "Apagando…";
      try {
        const response = await fetch("/api/notifications", {method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Não foi possível apagar a notificação.");
        sundashNotifications = sundashNotifications.filter(item => item.id !== id);
        updateNotificationBell();
        render();
        notify("Notificação apagada para todos.");
      } catch (error) {
        deleteHostNotification.disabled = false; deleteHostNotification.textContent = "Apagar para todos";
        notify(error.message || "Falha ao apagar a notificação.");
      }
      return;
    }
    const deleteDiagnostic = event.target.closest("[data-delete-diagnostic]");
    if (deleteDiagnostic) {
      if (!adminAuthenticated || userRole !== "host") { notify("Apenas o Host pode apagar relatórios."); return; }
      const id = deleteDiagnostic.getAttribute("data-delete-diagnostic");
      if (!id || !confirm("Apagar este relatório de diagnóstico permanentemente?")) return;
      deleteDiagnostic.disabled = true; deleteDiagnostic.textContent = "Apagando...";
      try {
        const response = await fetch("/api/diagnostics", { method:"DELETE", credentials:"same-origin", headers:{"Content-Type":"application/json"}, body:JSON.stringify({id}) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Não foi possível apagar o relatório.");
        state.diagnostics = state.diagnostics.filter(item => item.id !== id);
        render();
        notify("Relatório apagado.");
      } catch (error) {
        deleteDiagnostic.disabled = false; deleteDiagnostic.textContent = "Apagar";
        notify(error.message || "Falha ao apagar relatório.");
      }
      return;
    }
    const deleteReplyButton = event.target.closest("[data-delete-reply]");
    if (deleteReplyButton) {
      if (!adminAuthenticated || !["admin","host"].includes(userRole)) { notify("Apenas Host e Administrador podem apagar respostas."); return; }
      const id = deleteReplyButton.dataset.deleteReply;
      const replyId = deleteReplyButton.dataset.replyId;
      if (!id || !replyId || !(await confirmSunDash("Esta resposta oficial será removida para todos.", "Apagar resposta?"))) return;
      deleteReplyButton.disabled = true; deleteReplyButton.textContent = "Apagando…";
      try {
        const response = await fetch("/api/suggestions", {method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"deleteReply",id,replyId})});
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Não foi possível apagar a resposta.");
        state.suggestions = state.suggestions.map(item => item.id === data.suggestion.id ? data.suggestion : item);
        render(); notify("Resposta apagada.");
      } catch(error) {
        deleteReplyButton.disabled = false; deleteReplyButton.textContent = "Apagar resposta";
        notify(error.message || "Falha ao apagar resposta.");
      }
      return;
    }
    const deleteButton = event.target.closest("[data-delete-suggestion]");
    if (deleteButton) {
      if (!adminAuthenticated || userRole !== "host") { notify("Apenas o Host pode apagar mensagens."); return; }
      const id = deleteButton.getAttribute("data-delete-suggestion");
      if (!id || !(await confirmSunDash("Esta sugestão será removida para todos e não poderá ser recuperada.", "Apagar sugestão?"))) return;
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
  document.querySelectorAll("[data-area]").forEach(btn => btn.addEventListener("click", () => { if(btn.dataset.area!=="guest" && !adminAuthenticated) return; if(adminAuthenticated && userRole==="admin" && btn.dataset.area==="guest"){notify("O Administrador precisa encerrar a sessão para sair do painel.");return;} state.area=btn.dataset.area; state.tab=state.area==="guest"?"Início":"Visão geral"; document.querySelectorAll("[data-area]").forEach(b=>b.classList.toggle("active",b===btn)); render(); }));
  function showAdminWelcomeNotice(adminName) {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "admin-login-overlay";
      overlay.innerHTML = `<section class="admin-login-card" role="dialog" aria-modal="true" aria-labelledby="admin-welcome-title">
        <div class="admin-login-emblem">☀</div>
        <p class="admin-login-kicker">SUNDASH · AVISO AO ADMINISTRADOR</p>
        <h2 id="admin-welcome-title">Bem-vindo, ${adminName}!</h2>
        <p class="admin-login-description">Você entrou com permissões de administrador.</p>
        <div class="admin-welcome-capabilities">
          <p><strong>O que você pode fazer:</strong></p>
          <p>✓ Gerenciar os mods publicados</p>
          <p>✓ Visualizar e responder sugestões</p>
          <p>✓ Analisar solicitações da comunidade</p>
          <p>✓ Consultar diagnósticos do sistema</p>
          <div class="admin-welcome-warning"><strong>Importante: administradores não podem jogar.</strong><br>Para jogar Among Us, clique na opção <strong>Convidado</strong> e entre como convidado.</div>
        </div>
        <button class="button-primary admin-welcome-accept" type="button">Entendido</button>
      </section>`;
      document.body.appendChild(overlay);
      const close=()=>{overlay.classList.add("closing");setTimeout(()=>overlay.remove(),150);resolve();};
      overlay.querySelector(".admin-welcome-accept").addEventListener("click",close);
      overlay.addEventListener("click",event=>{if(event.target===overlay)close();});
    });
  }
  function showAdminIdentity() {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "admin-login-overlay";
      overlay.innerHTML = `<section class="admin-login-card admin-identity-card" role="dialog" aria-modal="true" aria-labelledby="admin-identity-title">
        <button class="admin-login-close" type="button" aria-label="Fechar">×</button>
        <div class="admin-login-emblem">☀</div>
        <p class="admin-login-kicker">SUNDASH · ÁREA RESTRITA</p>
        <h2 id="admin-identity-title">Olá, você está entrando na área de administrador</h2>
        <p class="admin-login-description">Qual admin é você?</p>
        <div class="admin-identity-options">
          <button type="button" class="admin-identity-option" data-admin-identity="volkmann">VolkmannGG <span>→</span></button>
          <button type="button" class="admin-identity-option" data-admin-identity="minelucas">MineLucas <span>→</span></button>
        </div>
      </section>`;
      document.body.appendChild(overlay);
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;overlay.classList.add("closing");setTimeout(()=>overlay.remove(),150);resolve(value);};
      overlay.querySelector(".admin-login-close").addEventListener("click",()=>finish(null));
      overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null);});
      overlay.querySelectorAll("[data-admin-identity]").forEach(button=>button.addEventListener("click",()=>finish(button.dataset.adminIdentity)));
    });
  }
  function showAdminLogin(role, identity = null) {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "admin-login-overlay";
      overlay.innerHTML = `<section class="admin-login-card" role="dialog" aria-modal="true" aria-labelledby="admin-login-title">
        <button class="admin-login-close" type="button" aria-label="Fechar">×</button>
        <div class="admin-login-emblem">☀</div>
        <p class="admin-login-kicker">SUNDASH · ÁREA RESTRITA</p>
        <h2 id="admin-login-title">Acesso: ${role === "host" ? "Host" : identity === "minelucas" ? "MineLucas" : "VolkmannGG"}</h2>
        <p class="admin-login-description">Entre com sua senha para acessar o painel ${role === "host" ? "completo do Host" : "do Administrador"}.</p>
        <label for="admin-password-field">Senha de acesso</label>
        <div class="admin-password-wrap"><input id="admin-password-field" type="password" autocomplete="current-password" placeholder="Digite sua senha"><button type="button" class="admin-password-toggle">Mostrar</button></div>
        <button type="button" class="admin-login-submit">Entrar no painel <span>→</span></button>
        <p class="admin-login-footnote">${role === "host" ? "Acesso total ao SunDash." : "Pode responder e editar mods publicados; não pode publicar nem excluir."}</p>
      </section>`;
      document.body.appendChild(overlay);
      const input=overlay.querySelector("#admin-password-field");
      let settled=false;
      const finish=value=>{if(settled)return;settled=true;overlay.classList.add("closing");setTimeout(()=>overlay.remove(),150);resolve(value);};
      overlay.querySelector(".admin-login-close").addEventListener("click",()=>finish(null));
      overlay.addEventListener("click",e=>{if(e.target===overlay)finish(null);});
      overlay.querySelector(".admin-password-toggle").addEventListener("click",e=>{const visible=input.type==="password";input.type=visible?"text":"password";e.currentTarget.textContent=visible?"Ocultar":"Mostrar";});
      const submit=()=>{if(!input.value){input.focus();input.classList.add("invalid");return;}finish({password:input.value,identity});};
      overlay.querySelector(".admin-login-submit").addEventListener("click",submit);
      input.addEventListener("keydown",e=>{if(e.key==="Enter")submit();if(e.key==="Escape")finish(null);});
      input.addEventListener("input",()=>input.classList.remove("invalid"));
      requestAnimationFrame(()=>input.focus());
    });
  }
  const adminButton=$("#admin-login");
  async function authenticateRole(role) {
    if (adminAuthenticated && userRole === role) {
      state.area = role;
      state.tab = "Visão geral";
      render();
      return;
    }
    const hostSwitchToAdmin = adminAuthenticated && userRole === "host" && role === "admin";
    const identity = role === "admin" && !hostSwitchToAdmin ? await showAdminIdentity() : null;
    if (role === "admin" && !hostSwitchToAdmin && identity === null) return;
    const credentials = hostSwitchToAdmin ? null : await showAdminLogin(role, identity);
    if (!hostSwitchToAdmin && credentials === null) return;
    try {
      const response = await fetch("/api/admin-login", {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify(hostSwitchToAdmin ? {switchTo:"admin"} : {password:credentials.password,role,identity:role === "admin" ? identity : undefined})
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Senha incorreta");
      adminAuthenticated = true;
      userRole = data.role || role;
      if (userRole === "admin") adminIdentity = data.identity || (hostSwitchToAdmin ? "dash" : identity || adminIdentity || "volkmann");
      document.querySelectorAll('[data-area="guest"]').forEach(button => { button.disabled = role === "admin"; button.setAttribute("aria-disabled", String(role === "admin")); });
      state.area = role;
      state.tab = "Visão geral";
      state.suggestionsLoaded = false;
      state.diagnosticsLoaded = false;
      render();
      loadAdminSuggestions();
      notify(userRole === "host" ? "Cargo alterado para Host." : "Bem-vindo, " + (adminIdentity === "minelucas" ? "MineLucas" : "VolkmannGG") + ".");
      if (role === "admin" && !hostSwitchToAdmin && userRole === "admin") await showAdminWelcomeNotice(adminIdentity === "minelucas" ? "MineLucas" : "VolkmannGG");
    } catch (_) {
      notify(role === "host" ? "Senha do Host incorreta." : "Acesso negado. Verifique a senha.");
    }
  }
  adminButton.addEventListener("click", () => {
    if (adminAuthenticated) {
      if (userRole !== "admin") notify("Apenas o Host pode trocar de cargo.");
      else { state.area = "admin"; state.tab = "Visão geral"; render(); }
      return;
    }
    authenticateRole("admin");
  });
  document.querySelector("#host-login")?.addEventListener("click", () => {
    if (adminAuthenticated) {
      if (userRole !== "host") notify("Apenas o Host pode trocar de cargo.");
      else { state.area = "host"; state.tab = "Visão geral"; render(); }
      return;
    }
    authenticateRole("host");
  });
  const roleLogout = document.querySelector("#role-logout");
  roleLogout?.addEventListener("click", async () => {
    try {
      await fetch("/api/admin-login", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({logout:true})});
    } finally {
      adminAuthenticated = false;
      userRole = "guest";
      adminIdentity = null;
      document.querySelectorAll('[data-area="guest"]').forEach(button => { button.disabled = false; button.setAttribute("aria-disabled", "false"); });
      state.area = "guest";
      state.tab = "Início";
      const options = document.querySelector("#role-switch-options");
      if (options) options.hidden = true;
      render();
      notify("Sessão encerrada.");
    }
  });
  document.querySelector("#role-switch-toggle")?.addEventListener("click", () => {
    const options = document.querySelector("#role-switch-options");
    if (options) options.hidden = !options.hidden;
  });
  document.querySelectorAll("[data-switch-role]").forEach(button => button.addEventListener("click", () => {
    const role = button.dataset.switchRole;
    const options = document.querySelector("#role-switch-options");
    if (options) options.hidden = true;
    if (role === "admin" || role === "host") authenticateRole(role);
  }));
  $("#profile-shortcut").addEventListener("click", () => { if(state.area==="guest") setTab("Perfil"); else notify(userRole === "host" ? "Você está no painel do Host." : "Você está no painel do Administrador."); });
  if (isLauncherEnvironment) {
    restoreAdminSession();
    $("#notification-bell")?.addEventListener("click", openNotifications);
    loadNotifications();
    window.setInterval(() => { if (document.visibilityState === "visible") loadNotifications(); }, 45000);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") loadNotifications(); });
  }
  window.SunDashReceiveSharedUrl = (url) => {
    if (typeof url !== "string" || !url.trim()) return;
    let parsed;
    try { parsed = new URL(url.trim()); } catch (_) { notify("O retorno da conta recebeu um endereço inválido."); return; }
    const validHost = parsed.protocol === "https:" && parsed.hostname.toLowerCase() === "accounts.innersloth.com" && (parsed.pathname === "/account-management" || parsed.pathname.startsWith("/account-management/"));
    const token = parsed.searchParams.get("token"), store = parsed.searchParams.get("store");
    if (!validHost || !token || !store) { notify("O retorno não corresponde ao link oficial de vinculação da Innersloth."); return; }
    localStorage.setItem("sundash-account-link-ack-v2", "1");
    localStorage.setItem("sundash-account-link-store", store);
    localStorage.setItem("sundash-account-link-received-at", new Date().toISOString());
    localStorage.removeItem("sundash-account-deferred");
    if (state.area === "guest") { state.tab = "Perfil"; render(); }
    notify("Retorno recebido. Confira o status da conta na aba Perfil; o login ainda precisa ser confirmado dentro do jogo.");
  };
  if (window.SunDashDesktop && typeof window.SunDashDesktop.onUpdateStatus === "function") {
    window.SunDashDesktop.onUpdateStatus(data => {
      desktopUpdateStatus = data && data.message ? data.message : desktopUpdateStatus;
      if (data && data.installedVersion) {
        const label = $("#sundash-version-label");
        if (label) label.textContent = "v" + data.installedVersion + " · Feito por Dash";
      }
      const status = $("#desktop-update-status"); if (status) status.textContent = desktopUpdateStatus;
      if (data && (data.state === "available" || data.state === "downloading" || data.state === "downloaded")) {
        const previous = state.updateRequired && state.updateRequired.kind === "desktop-launcher" ? state.updateRequired : {};
        state.updateRequired = {
          kind: "desktop-launcher",
          installed: "versão atual",
          required: data.version || previous.required || "nova versão",
          downloaded: data.state === "downloaded"
        };
        showUpdateRequired();
        const action = document.querySelector("#required-update-action");
        if (action && state.updateRequired.downloaded) action.textContent = "Reinicie o SunDash";
      }
    });
  }
  if (window.SunDashDesktop && typeof window.SunDashDesktop.onBepInExDownloadStatus === "function") {
    const updateBepInExStatus = data => {
      const output = $("#desktop-loader-status");
      if (output && data && data.message) output.textContent = data.message;
    };
    window.SunDashDesktop.onBepInExDownloadStatus(updateBepInExStatus);
    if (typeof window.SunDashDesktop.getBepInExDownloadStatus === "function") {
      window.SunDashDesktop.getBepInExDownloadStatus().then(updateBepInExStatus).catch(() => {});
    }
  }
  applyTheme(localStorage.getItem("sundash-theme") || "dark");
  render();
  checkRequiredUpdates();
  // Recheck after returning to the launcher (for example, after installing an APK update).
  let updateRecheckPending = false;
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !window.SunDashNative || updateRecheckPending) return;
    updateRecheckPending = true;
    window.setTimeout(() => {
      updateRecheckPending = false;
      if (!document.getElementById("required-update-overlay")) checkRequiredUpdates();
    }, 700);
  });
  window.addEventListener("pageshow", () => {
    if (window.SunDashNative && !document.getElementById("required-update-overlay")) checkRequiredUpdates();
  });
  loadMods();
})();