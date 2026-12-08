using System;
using BepInEx;
using BepInEx.Unity.IL2CPP;
using HarmonyLib;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using UnityEngine.UI;

namespace SunDash.FixedCredits
{
    [BepInPlugin("com.dash.sundash.fixedcredits", "SunDash Fixed Credits", "1.0.0")]
    public sealed class SunDashFixedCreditsPlugin : BasePlugin
    {
        public override void Load()
        {
            ClassInjector.RegisterTypeInIl2Cpp<CreditOverlay>();
            ClassInjector.RegisterTypeInIl2Cpp<EndGameCreditToast>();
            new Harmony("com.dash.sundash.fixedcredits").PatchAll();
            Log.LogInfo("SunDash fixed credits loaded.");
        }

        internal static void CreateHudCredit(Transform parent)
        {
            if (parent == null || parent.Find("SunDashFixedHudCredit") != null) return;
            var root = new GameObject("SunDashFixedHudCredit");
            root.transform.SetParent(parent, false);
            root.AddComponent<CreditOverlay>();
        }

        internal static void ShowEndGameCredit()
        {
            var old = GameObject.Find("SunDashFixedEndGameCredit");
            if (old != null) UnityEngine.Object.Destroy(old);
            var root = new GameObject("SunDashFixedEndGameCredit");
            UnityEngine.Object.DontDestroyOnLoad(root);
            root.AddComponent<EndGameCreditToast>();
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

            var labelObject = new GameObject("SunDashCreditLabel");
            labelObject.transform.SetParent(transform, false);
            var label = labelObject.AddComponent<Text>();
            label.text = "Feito por Dash";
            label.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            label.fontSize = 20;
            label.fontStyle = FontStyle.Bold;
            label.alignment = TextAnchor.MiddleRight;
            label.color = new Color(0.25f, 0.88f, 0.96f, 0.96f);
            label.raycastTarget = false;

            var rect = labelObject.GetComponent<RectTransform>();
            rect.anchorMin = new Vector2(1f, 0f);
            rect.anchorMax = new Vector2(1f, 0f);
            rect.pivot = new Vector2(1f, 0f);
            rect.anchoredPosition = new Vector2(-18f, 16f);
            rect.sizeDelta = new Vector2(190f, 42f);
        }
    }

    public sealed class EndGameCreditToast : MonoBehaviour
    {
        public EndGameCreditToast(IntPtr ptr) : base(ptr) { }
        private float elapsed;
        private CanvasGroup group;
        private const float Duration = 3f;
        private const float Fade = 0.35f;

        private void Start()
        {
            var canvas = gameObject.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 999;
            group = gameObject.AddComponent<CanvasGroup>();
            group.alpha = 1f;
            group.blocksRaycasts = false;
            group.interactable = false;
            var scaler = gameObject.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;

            var panel = new GameObject("SunDashEndGameCreditPanel");
            panel.transform.SetParent(transform, false);
            var background = panel.AddComponent<Image>();
            background.color = new Color(0.05f, 0.08f, 0.12f, 0.86f);
            background.raycastTarget = false;
            var panelRect = panel.GetComponent<RectTransform>();
            panelRect.anchorMin = panelRect.anchorMax = new Vector2(0.5f, 0.5f);
            panelRect.pivot = new Vector2(0.5f, 0.5f);
            panelRect.anchoredPosition = new Vector2(0f, -210f);
            panelRect.sizeDelta = new Vector2(215f, 44f);

            var textObject = new GameObject("SunDashEndGameCreditText");
            textObject.transform.SetParent(panel.transform, false);
            var text = textObject.AddComponent<Text>();
            text.text = "Feito por Dash";
            text.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            text.fontSize = 18;
            text.fontStyle = FontStyle.Bold;
            text.alignment = TextAnchor.MiddleCenter;
            text.color = new Color(0.92f, 0.98f, 1f, 1f);
            text.raycastTarget = false;
            var textRect = textObject.GetComponent<RectTransform>();
            textRect.anchorMin = Vector2.zero;
            textRect.anchorMax = Vector2.one;
            textRect.offsetMin = new Vector2(8f, 0f);
            textRect.offsetMax = new Vector2(-8f, 0f);
        }

        private void Update()
        {
            elapsed += Time.unscaledDeltaTime;
            if (elapsed >= Duration) { Destroy(gameObject); return; }
            var remaining = Duration - elapsed;
            if (group != null && remaining < Fade) group.alpha = Mathf.Clamp01(remaining / Fade);
        }
    }

    [HarmonyPatch(typeof(HudManager), nameof(HudManager.Start))]
    internal static class HudManagerCreditPatch
    {
        private static void Postfix(HudManager __instance)
        {
            if (__instance != null) SunDashFixedCreditsPlugin.CreateHudCredit(__instance.transform);
        }
    }

    [HarmonyPatch(typeof(EndGameManager), nameof(EndGameManager.Start))]
    internal static class EndGameManagerCreditPatch
    {
        private static void Postfix(EndGameManager __instance)
        {
            if (__instance != null) SunDashFixedCreditsPlugin.ShowEndGameCredit();
        }
    }
}
