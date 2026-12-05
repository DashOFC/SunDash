# SunDash

Launcher Android em desenvolvimento para a comunidade de Among Us.

## APK de teste

1. Abra a aba **Actions** do GitHub.
2. Execute **Build SunDash APK** em **Run workflow** (ou aguarde um push que altere a pasta `android/`).
3. Abra a execução concluída e baixe o artefato **SunDash-debug-apk**.
4. Extraia o ZIP e instale `app-debug.apk` em um dispositivo Android compatível.

O APK Android abre o site SunDash em uma WebView e inicia o Among Us pelo FusionCore. As DLLs selecionadas são instaladas na pasta BepInEx/plugins depois que o FusionCore prepara o runtime. Isso confirma apenas a instalação do arquivo, não que o plugin seja compatível ou carregue: ele precisa ser feito para Android ARM64, IL2CPP, FusionCore/BepInEx e para a versão instalada do jogo. DLLs de Windows não são automaticamente compatíveis com Android.

## Conta Among Us

O botão de conexão abre o gerenciador oficial da Innersloth: https://accounts.innersloth.com/. A vinculação é concluída no site oficial. Ao retornar ao SunDash, o launcher abre o jogo; o Among Us usa a conta da plataforma ativa no Android. O SunDash não recebe nem armazena senhas ou tokens.

## Mods

A área de mods está em desenvolvimento. A instalação/execução de mods depende do formato, versão do jogo e permissões do Android. Este projeto não altera o APK oficial do jogo nem contorna proteções anti-cheat.

Feito por Dash.
