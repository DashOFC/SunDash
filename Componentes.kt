package com.dash.sundash

import android.content.Context

/** Peças que o carregador de mods precisa. Ficam em assets/runtime/managed (DLLs) e assets/runtime/native (.so). */
data class Componente(val grupo: String, val nome: String, val pasta: String, val arquivos: List<String>)

object Componentes {
    val LISTA = listOf(
        Componente("BepInEx", "BepInEx Fusion", "managed", listOf("BepInEx.Core.dll", "BepInEx.Unity.IL2CPP.dll")),
        Componente("Interop", "Il2CppInterop", "managed",
            listOf("Il2CppInterop.Common.dll", "Il2CppInterop.Runtime.dll", "Il2CppInterop.Generator.dll", "Il2CppInterop.HarmonySupport.dll")),
        Componente("Ganchos", "HarmonyX", "managed", listOf("0Harmony.dll")),
        Componente("Ganchos", "MonoMod", "managed",
            listOf("MonoMod.Backports.dll", "MonoMod.ILHelpers.dll", "MonoMod.Core.dll", "MonoMod.RuntimeDetour.dll", "MonoMod.Utils.dll")),
        Componente("Ganchos", "Mono.Cecil", "managed", listOf("Mono.Cecil.dll")),
        Componente("Leitura", "Cpp2IL / LibCpp2IL", "managed", listOf("Cpp2IL.Core.dll", "LibCpp2IL.dll")),
        Componente("Leitura", "AsmResolver", "managed",
            listOf("AsmResolver.dll", "AsmResolver.DotNet.dll", "AsmResolver.PE.dll", "AsmResolver.PE.File.dll")),
        Componente("Leitura", "Iced / Disarm / Capstone", "managed", listOf("Iced.dll", "Disarm.dll", "Gee.External.Capstone.dll")),
        Componente(".NET", ".NET 10 para Android (arm64)", "native", listOf("libcoreclr.so", "libclrjit.so")),
        Componente("Nativo", "libfusion.so", "native", listOf("libfusion.so")),
        Componente("Unity", "libunity.so completa (2022.3.62f3)", "native", listOf("libunity.so"))
    )

    private fun presentes(ctx: Context, pasta: String): Set<String> =
        try { ctx.assets.list("runtime/$pasta")?.toSet() ?: emptySet() } catch (e: Exception) { emptySet() }

    /** Arquivos do componente que não estão dentro do app. Lista vazia = completo. */
    fun faltando(ctx: Context, c: Componente): List<String> {
        val tem = presentes(ctx, c.pasta)
        return c.arquivos.filter { it !in tem }
    }
}
