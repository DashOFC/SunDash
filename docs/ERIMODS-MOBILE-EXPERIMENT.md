# SunDash EriMods mobile experiment

## Safety snapshot
- Baseline branch: `main`
- Baseline commit: `92062198793744bc803353ce8838a905ea4a2aee`
- Restore point branch: `backup/sundash-antes-teste-erimods-2026-12-08`
- Experiment branch: `teste/erimods-mobile`
- This experiment must remain isolated from `main` until the user explicitly approves it.
- If the user says "voltar", restore/return to the baseline snapshot above; do not merge experimental changes into main.

## Reference APK
- File: `EriMods-Celular-v1.20.1.apk`
- SHA-256: `715367adc367573081c4fc6db16efcefa8829966cd57bf7f248db80d61ca3c3a`
- ABI: `arm64-v8a`
- Observed package payload includes `libfusion.so`, `libmain.so`, .NET 10.0.12 assemblies/runtime, BepInEx IL2CPP assemblies, Il2CppInterop, Harmony/MonoMod, a Unity 2022.3.62f3 archive, and EriMods-specific components (ErikLoader, EriKore.Selo, ErikPerformance, etc.).

## Porting boundary
- Reproduce the launch/bootstrap/runtime behavior using SunDash's existing FusionCore integration and upstream components whose licenses permit redistribution.
- Do not blindly copy EriMods-specific proprietary binaries or assets (for example ErikLoader/EriKore components) into SunDash without source/license permission.
- Compare runtime payload versions, native bootstrap, Unity libraries, BepInEx layout, and the game launch sequence before changing them.
- Do not allow a silent direct-game fallback to count as a successful modded launch. A test build must report loader failure clearly.
- Do not claim success until an Android APK is built and tested on-device with a confirmed plugin load.

## Current observed SunDash baseline
- Android launcher uses FusionLaunchActivity -> FusionCore BootstrapActivity.
- SunDashModInstaller validates and stages selected managed plugin DLLs into BepInEx/plugins.
- Current installer contract accepts DLL and constrained ZIPs containing managed plugin DLLs only.
- Android APK workflow checks for FusionCore runtime archives and native libraries.

## Additional APK inspection (binary string evidence)
- EriMods contains a custom Android implementation named EriKore (classes under `com.erikcarr.erikore`); this is not the same thing as the public FusionCore source tree.
- The APK contains a separate game/runtime workspace under `EriKore/com.innersloth.spacemafia/BepInEx`, plus an `EriKore/interop-pronto` cache.
- Embedded strings show that EriKore checks for either `com.innersloth.spacemafia.EosUnityPlayerActivity` or `com.unity3d.player.UnityPlayerActivity`, and launches the game's Unity activity directly so Unity resolves native paths from the EriMods app.
- It tracks both its own native library directory and the game's native library directory, and checks for the expected game/Unity package before launching.
- It has an explicit refusal path when the matching Unity 2022.3.62f3 package is unavailable, rather than treating an ordinary game launch as a successful modded launch.
- It validates the BepInEx payload by hash and rebuilds it when the installed copy does not match.
- These findings are from strings/resources in the compiled APK, not recovered source code. The exact implementation details still need to be mapped against the Android/FusionCore lifecycle.


## Findings from the first device test and APK comparison
- The first test APK was built successfully, but its FusionCore error handler still contained a direct launch of the unmodified Among Us after bootstrap failure. This could make a failed modded launch look like a successful game launch.
- The experimental patch now removes that direct fallback. FusionCore errors remain visible and the game is not launched as if mods had loaded.
- The build script already injects `SunDashModInstaller.installSelectedMods(...)` after FusionCore prepares its runtime directories and before the game activity starts. It uses the selected-mod JSON passed through `FusionLaunchActivity`.
- The EriMods reference APK contains .NET 10.0.12 and Unity 2022.3.62f3 payloads. The SunDash FusionCore build also bundles .NET 10, but its BepInEx core assemblies are not byte-identical to those in the EriMods APK (for example, `BepInEx.Core.dll` and `BepInEx.Unity.IL2CPP.dll` hashes differ).
- The EriMods APK contains custom EriKore/ErikLoader components and a prebuilt interop cache. Those components are not part of the public FusionCore source. Reproducing all of EriMods exactly requires the corresponding source or explicit redistribution permission; the current SunDash test is not yet a complete EriMods port.
- Latest experiment commit: `4c155075f50152a68057b1fb6c128378a73778cc`. Its Android APK workflow completed successfully; this confirms compilation and packaged ARM64 runtime checks, not successful mod loading on a physical device.
