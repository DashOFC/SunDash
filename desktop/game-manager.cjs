  async launchDetectedGame(game, message, showBepInExConsole = false) {
    let initialLogMtime = 0;
    try { initialLogMtime = fs.statSync(path.join(game.root || "", "BepInEx", "LogOutput.log")).mtimeMs; } catch (_) {}
    const doorstopActivated = await this.setDoorstopEnabled(game, true);
    if (!doorstopActivated) return { status: "loader-config-error", message: "Não consegui ativar o carregador de mods temporariamente. A configuração doorstop_config.ini não foi alterada." };
    if (showBepInExConsole) await this.openBepInExConsole(game);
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

    // Keep Doorstop enabled until the game process has actually loaded BepInEx.
    // Disabling immediately after spawn (the old no-console path) could prevent
    // the launcher-started session from loading any mods or the built-in credit.
    const startup = await this.waitForBepInExLog(game, 35000, initialLogMtime);
    if (startup.status === "cancelled") {
      await this.setDoorstopEnabled(game, false).catch(() => {});
      return startup;
    }
    // BepInEx is now resident in this game process. Disable it on disk so a
    // subsequent direct Steam launch remains vanilla.
    await this.setDoorstopEnabled(game, false).catch(() => {});
    launchResult.message += startup.status === "loader-log-detected"
      ? " O BepInEx carregou nesta sessão; o carregador foi desativado para as próximas aberturas pela Steam."
      : " O log do BepInEx não apareceu dentro do prazo; o carregador foi desativado para proteger a próxima abertura pela Steam.";
    return launchResult;
  }
