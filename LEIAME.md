# Mod Créditos do Dash (BepInEx IL2CPP)
1. Rode o Among Us com BepInEx uma vez para gerar `BepInEx/interop`.
2. Copie para `mod/CreditosDash/libs/` as DLLs: Assembly-CSharp, UnityEngine.CoreModule,
   UnityEngine.ImageConversionModule, Unity.TextMeshPro, Il2Cppmscorlib.
3. `dotnet build -c Release` -> `bin/Release/net6.0/CreditosDash.dll`.
4. Publique a DLL no release do GitHub e aponte a URL em `Data.kt` (CATALOG).
Se o botão/texto ficar fora do lugar, ajuste os Vector3 em Plugin.cs.
