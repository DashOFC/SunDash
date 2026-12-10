using System;
using BepInEx;
using BepInEx.Unity.IL2CPP;
using HarmonyLib;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using UnityEngine.UI;

namespace SunDash.FixedCredits
{
    [BepInPlugin("com.dash.sundash.fixedcredits", "Créditos Feito por Dash", "1.2.0")]
    public sealed class SunDashFixedCreditsPlugin : BasePlugin
    {
        public override void Load()
        {
            ClassInjector.RegisterTypeInIl2Cpp<CreditOverlay>();
            new Harmony("com.dash.sundash.fixedcredits").PatchAll();
            Log.LogInfo("Créditos em texto do SunDash carregados (PC).");
        }

        internal static void CreateHudCredit(Transform parent)
        {
            if (parent == null || parent.Find("SunDashFixedHudCredit") != null) return;
            var root = new GameObject("SunDashFixedHudCredit");
            root.transform.SetParent(parent, false);
            root.AddComponent<CreditOverlay>();
        }
    }

    public sealed class CreditOverlay : MonoBehaviour
    {
        public CreditOverlay(IntPtr ptr) : base(ptr) { }

        private void Start()
        {
            var canvas = gameObject.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 500;

            var scaler = gameObject.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;

            var textObject = new GameObject("SunDashCreditText");
            textObject.transform.SetParent(transform, false);
            var text = textObject.AddComponent<Text>();
            text.text = "Feito por <color=#39D7F2>Dash</color>";
            text.supportRichText = true;
            text.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            text.fontSize = 22;
            text.fontStyle = FontStyle.Bold;
            text.alignment = TextAnchor.MiddleCenter;
            text.color = Color.white;
            text.raycastTarget = false;

            var rect = textObject.GetComponent<RectTransform>();
            rect.anchorMin = rect.anchorMax = new Vector2(0.5f, 0f);
            rect.pivot = new Vector2(0.5f, 0f);
            rect.anchoredPosition = new Vector2(0f, 20f);
            rect.sizeDelta = new Vector2(420f, 38f);
        }
    }

    [HarmonyPatch(typeof(HudManager), nameof(HudManager.Start))]
    internal static class HudManagerCreditPatch
    {
        private static void Postfix(HudManager __instance)
        {
            if (__instance != null)
                SunDashFixedCreditsPlugin.CreateHudCredit(__instance.transform);
        }
    }
}
