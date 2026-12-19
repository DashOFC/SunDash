using System.Reflection;
using BepInEx;
using BepInEx.Unity.IL2CPP;
using HarmonyLib;
using UnityEngine;

namespace CreditosDash;

[BepInPlugin("com.dash.creditos", "Creditos do Dash", "1.0.0")]
public class Plugin : BasePlugin
{
    public static Sprite Logo;

    public override void Load()
    {
        Logo = CarregarLogo();
        new Harmony("com.dash.creditos").PatchAll();
    }

    static Sprite CarregarLogo()
    {
        using var s = Assembly.GetExecutingAssembly().GetManifestResourceStream("CreditosDash.logo.png");
        var bytes = new byte[s.Length];
        s.Read(bytes, 0, bytes.Length);
        var tex = new Texture2D(2, 2, TextureFormat.RGBA32, false) { hideFlags = HideFlags.HideAndDontSave };
        ImageConversion.LoadImage(tex, bytes, false);
        var sp = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f);
        sp.hideFlags = HideFlags.HideAndDontSave;
        return sp;
    }

    public static GameObject CriarIcone(Transform pai, Vector3 posLocal, float escala)
    {
        var go = new GameObject("DashLogo") { layer = 5 };
        go.transform.SetParent(pai, false);
        go.transform.localPosition = posLocal;
        go.transform.localScale = Vector3.one * escala;
        var sr = go.AddComponent<SpriteRenderer>();
        sr.sprite = Logo;
        sr.sortingOrder = 100;
        return go;
    }
}

// Durante a partida: logo no canto inferior direito, ao lado do botão Usar.
[HarmonyPatch(typeof(HudManager), nameof(HudManager.Start))]
static class HudPatch
{
    static void Postfix(HudManager __instance)
    {
        var usar = __instance.UseButton.transform;
        Plugin.CriarIcone(usar.parent, usar.localPosition + new Vector3(-1.5f, 0f, 0f), 0.35f);
    }
}

// Fim da partida: chapéu + "Launcher feito por Dash" por 5 segundos.
[HarmonyPatch(typeof(EndGameManager), nameof(EndGameManager.Start))]
static class FimPatch
{
    static void Postfix(EndGameManager __instance)
    {
        var txt = Object.Instantiate(__instance.WinText, __instance.transform);
        txt.text = "Launcher feito por Dash";
        txt.fontSize = 2.2f;
        txt.alignment = TMPro.TextAlignmentOptions.Center;
        txt.transform.localPosition = new Vector3(0f, -2.6f, -5f);
        txt.ForceMeshUpdate();

        float largura = txt.preferredWidth * txt.transform.lossyScale.x;
        var chapeu = Plugin.CriarIcone(__instance.transform, new Vector3(-largura / 2f - 0.5f, -2.6f, -5f), 0.3f);

        Object.Destroy(txt.gameObject, 5f);
        Object.Destroy(chapeu, 5f);
    }
}
