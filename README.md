# SunDash

Launcher Android em desenvolvimento para a comunidade de Among Us.

## APK de teste

1. Abra a aba **Actions** do GitHub.
2. Execute **Build SunDash APK** em **Run workflow** (ou aguarde um push que altere a pasta `android/`).
3. Abra a execução concluída e baixe o artefato **SunDash-debug-apk**.
4. Extraia o ZIP e instale `app-debug.apk` em um dispositivo Android compatível.

O APK inicial é um invólucro Android (WebView) que abre o site SunDash. Ele ainda não instala nem injeta mods no Among Us.

## Conta Among Us

O botão de conexão deve abrir o gerenciador oficial da Innersloth: https://accounts.innersloth.com/. A autenticação ocorre no site oficial; SunDash não deve receber nem armazenar a senha da conta.

## Mods

A área de mods está em desenvolvimento. A instalação/execução de mods depende do formato, versão do jogo e permissões do Android. Este projeto não altera o APK oficial do jogo nem contorna proteções anti-cheat.

Feito por Dash.
