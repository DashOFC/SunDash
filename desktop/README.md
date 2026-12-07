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

A integração Windows detecta instalações Steam, Epic Games e Xbox/Microsoft Store. Para instalações em pastas graváveis, o launcher baixa o pacote oficial BepInEx IL2CPP x64 e instala somente plugins .NET marcados como compatíveis com Windows. O FusionCore ARM64 e DLLs Android não são reutilizados no PC.
