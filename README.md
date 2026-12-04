# SunDash

Launcher Android em desenvolvimento para a comunidade de Among Us.

## APK de teste

1. Abra a aba **Actions** do GitHub.
2. Execute **Build SunDash APK** em **Run workflow** (ou aguarde um push que altere a pasta `android/`).
3. Abra a execução concluída e baixe o artefato **SunDash-debug-apk**.
4. Extraia o ZIP e instale `app-debug.apk` em um dispositivo Android compatível.

O APK Android abre o site SunDash em uma WebView e possui uma ponte nativa para abrir o Among Us instalado. A aba Mods permite selecionar mods localmente e a aba Jogar mostra os selecionados. O carregamento dos arquivos de mod no jogo ainda não está implementado. A investigação do runtime Android, incluindo o APK Android do EriMods e uma alternativa open-source baseada em BepInEx, está documentada em [docs/android-mod-loader-integration.md](docs/android-mod-loader-integration.md). DLLs de Windows não são automaticamente compatíveis com Android.

## Conta Among Us

O botão de conexão deve abrir o gerenciador oficial da Innersloth: https://accounts.innersloth.com/. A autenticação ocorre no site oficial; SunDash não deve receber nem armazenar a senha da conta.

## Mods

A área de mods está em desenvolvimento. A instalação/execução de mods depende do formato, versão do jogo e permissões do Android. Este projeto não altera o APK oficial do jogo nem contorna proteções anti-cheat.

Feito por Dash.
