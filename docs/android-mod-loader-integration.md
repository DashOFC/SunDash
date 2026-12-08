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
- The web app stores selected mod IDs in localStorage and sends the selected catalog records to the Android bridge when the player taps Open Among Us.
- The Android launcher downloads selected `.dll` files through `/api/mod-download` and places them in the installed game's FusionCore `BepInEx/plugins` directory before the bootstrap starts.
- The native Android installer accepts direct `.dll` files and `.zip` packages containing one or more managed plugin DLLs. ZIP extraction rejects absolute paths, traversal segments, duplicate DLL names, non-DLL entries, corrupted archives, and oversized expanded content. ZIP packages containing configs/assets are not yet supported.
- FusionCore's IL2CPP BepInEx chainloader is responsible for discovering and loading plugins from `BepInEx/plugins` after Unity/IL2CPP initializes.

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

## EriMods stack supplied by the project owner

The owner reports that the Android EriMods build includes:
- Microsoft .NET 10.0.12
- BepInExFusion (All-Of-Us-Mods)
- Il2CppInterop, MonoMod, HarmonyX
- Dobby (jmpews)
- Cpp2IL, LibCpp2IL, AsmResolver, Iced, Disarm, Capstone
- Unity 2022.3.62f3

This stack closely matches the public FusionCore architecture: FusionCore describes itself as an Android Unity IL2CPP modding framework, uses .NET 10.0, and uses a custom BepInEx Fusion fork. Its documentation warns that mods depending directly on MonoMod may need updates for its newer MonoMod version, and that PC assemblies are not automatically compatible with Android. See:
- https://github.com/All-Of-Us-Mods/FusionCore
- https://github.com/All-Of-Us-Mods/BepInExFusion
- https://github.com/jmpews/Dobby

A separate community implementation, Tb1281/BepInEx-Android, documents a similar chain: native bootstrap, Dobby hooks, CoreCLR hosting, BepInEx IL2CPP chainloader, Il2CppInterop and MonoMod. It pins dependencies and builds native artifacts from source rather than committing opaque binaries:
- https://github.com/Tb1281/BepInEx-Android
- https://github.com/Tb1281/BepInEx-Android/blob/main/launcher/README.md

### Compatibility gate before enabling mods

The reported Unity version (2022.3.62f3) is a target to verify, not proof that every EriMods plugin works in SunDash. Before integration is declared complete, compare the installed Among Us build's actual Unity version, ABI, IL2CPP metadata/native library layout, Android package and runtime requirements against the chosen bootstrap. Then test the plugin against that exact game build. The listed analysis libraries (Cpp2IL/LibCpp2IL/AsmResolver/Iced/Disarm/Capstone) are supporting tooling; they do not replace the native bootstrap, CoreCLR runtime, or game-specific compatibility work.

### SunDash implementation direction

Prefer integrating the documented open-source FusionCore/BepInEx Android stack as a separate native Android module, retaining SunDash's existing catalog, Host-only publishing rules, and mod activation UI. Do not mix the existing WebView bridge with injection logic: the native launcher must own the game launch/bootstrap lifecycle and expose a narrow, validated bridge for selecting installed Android-compatible plugins. Track upstream licenses and notices, pin source commits, verify downloaded/build artifacts by hash, and keep Windows-only DLLs out of Android profiles.


## Current native plugin staging (SunDash 1.2.2)

- The Android button passes selected mod IDs, filenames, names, versions, kinds, and platform declarations to `FusionLaunchActivity`.
- `SunDashModInstaller` downloads each selected direct DLL from the private Blob-backed API over HTTPS, validates a PE/.NET header, and stages the DLLs under the app-scoped `FusionCore/<game-package>/BepInEx/plugins` directory.
- The installer tracks only DLLs it previously managed, including DLLs extracted from selected ZIP packages, so it does not delete unrelated files in the BepInEx plugins directory.
- Android accepts direct DLLs or ZIP archives containing only plugin DLLs. Windows-only mods and ZIPs with unsupported non-DLL content are rejected with an explicit error.
- After receiving a valid Account Management return link, the site returns to SunDash and starts Among Us through FusionCore. This is only a launch handoff: account merging remains controlled by Innersloth, and Among Us signs in using the active Android platform account.
- These code paths have been built, but real plugin execution still requires an on-device test with a DLL built for Android/ARM64, the game's IL2CPP runtime, and the installed Among Us version. A successful download or game launch is not proof that a plugin loaded.


## Android ZIP package contract (SunDash 1.3.5)

- A published Android ZIP must contain one or more managed `.dll` plugin assemblies and no other file types.
- DLLs may be inside subfolders; the installer safely extracts each DLL into `BepInEx/plugins` using its basename.
- Duplicate basenames, path traversal, absolute paths, corrupt archives, more than 200 entries, or more than 200 MB expanded content are rejected before the managed plugin set is changed.
- The installer validates the PE/CLR managed-assembly headers. This does not prove that a plugin is compatible with Android ARM64, the installed Among Us build, FusionCore's .NET 10 runtime, or BepInEx Fusion. Those requirements still need to be verified and tested per mod.
