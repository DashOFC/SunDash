# Android mod loader integration

## Confirmed reference behavior

The EriMods public download manifest identifies a separate Android build:
- App: EriMods Celular
- Version at the inspected manifest: 1.20.0
- APK: [EriMods-Celular-v1.20.0.apk](https://github.com/ErikCarr/erimods/releases/download/erimods-celular-v1.20.0/EriMods-Celular-v1.20.0.apk)
- Published size: 82,493,691 bytes
- Manifest date: 2026-11-28
- Release notes identify ErikLoader 0.21.0 as the Android mod loader.

The public EriMods repository README says it contains published releases, the download page, and update manifests; its application source is elsewhere. SunDash must not copy or redistribute ErikLoader's proprietary implementation without its source and a license permitting that use.

## Current SunDash behavior (observed)

- The Android app is a WebView wrapper around https://sundash.vercel.app/.
- Its JavaScript bridge exposes `openAmongUs()`, which launches package `com.innersloth.spacemafia`.
- The web app stores selected mod IDs in localStorage and shows them in the Play tab.
- No native mod runtime, IL2CPP hook, CoreCLR bootstrap, plugin directory, or plugin activation path is currently integrated.
- Therefore, pressing “Ativar” currently selects a mod in the UI; it does not load that mod into Among Us.

## Open-source Android runtime candidate

[Tb1281/BepInEx-Android](https://github.com/Tb1281/BepInEx-Android) documents an Android launcher/runtime for Unity IL2CPP games. Its documented requirements are Android 9 or newer, arm64-v8a, and a Unity IL2CPP target. The implementation includes native LSPlant hooks, custom native bootstrap libraries, CoreCLR, and a patched BepInEx Android framework.

This is not a drop-in Gradle dependency. Integrating it requires bringing in and building its native and managed components, its game Activity/bootstrap flow, and its mod storage/activation logic. The project identifies its launcher/injection code as GPL-3.0 and lists third-party component licenses in its provenance documentation.

## Required implementation sequence

1. Confirm the installed Among Us build and verify that its Android package is Unity IL2CPP/arm64 compatible with the selected runtime.
2. Port or integrate the open-source Android bootstrap/runtime into SunDash while preserving the SunDash identity and web catalog.
3. Add a native bridge from the SunDash catalog to the runtime's plugin storage and enabled-mod set.
4. Validate plugin architecture and dependencies. A Windows-only DLL or PC-only mod is not automatically Android-compatible.
5. Test with a known Android-compatible plugin and then test the user's DarkMode plugin against the exact Among Us build.
6. Only report mod execution as working after the runtime logs confirm that the plugin loaded in-game.

## Safety and compatibility boundaries

- No root requirement should be introduced.
- Do not modify or repackage the official Among Us APK.
- Do not label a mod as Android-compatible based only on its filename or extension.
- Do not report successful injection merely because the game process opened.
