# SunDash Desktop

Aplicativo desktop para Windows 10 e Windows 11 (x64). O shell Electron abre a interface web oficial do SunDash em uma janela própria.

## Desenvolvimento

```bash
cd desktop
npm install
npm start
```

## Instalador

O workflow **Build SunDash for Windows** gera o instalador NSIS `SunDash-Setup.exe` e publica os metadados de atualização na release `desktop-latest`.

O atualizador usa o arquivo `latest.yml` e os artefatos da release para baixar novas versões em segundo plano. Para publicar uma atualização, aumente a versão em `desktop/package.json` e execute o workflow novamente.

A integração de inicialização do Among Us e o carregamento de mods para Windows não fazem parte deste primeiro shell desktop; esses recursos precisam de uma implementação Windows específica e não reutilizam o FusionCore ARM64 do Android.
