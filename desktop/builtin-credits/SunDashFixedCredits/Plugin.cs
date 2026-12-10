using System;
using System.IO;
using System.Reflection;
using BepInEx;
using BepInEx.Unity.IL2CPP;
using HarmonyLib;
using Il2CppInterop.Runtime.Injection;
using UnityEngine;
using UnityEngine.UI;

namespace SunDash.FixedCredits
{
    [BepInPlugin("com.dash.sundash.fixedcredits", "Créditos Feito por Dash", "1.1.0")]
    public sealed class SunDashFixedCreditsPlugin : BasePlugin
    {
        private static Sprite hatSprite;

        public override void Load()
        {
            if (!ConsumeLauncherAuthorization())
            {
                Log.LogInfo("Créditos do SunDash inativos: Among Us não foi iniciado pelo launcher.");
                return;
            }

            hatSprite = LoadHatSprite();
            ClassInjector.RegisterTypeInIl2Cpp<CreditOverlay>();
            ClassInjector.RegisterTypeInIl2Cpp<EndGameCreditToast>();
            new Harmony("com.dash.sundash.fixedcredits").PatchAll();
            Log.LogInfo("Créditos Feito por Dash autorizados pelo SunDash (PC).");
        }

        private static bool ConsumeLauncherAuthorization()
        {
            string marker = Path.Combine(
                Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location) ?? string.Empty,
                ".sundash-launch-credit");

            try
            {
                if (!File.Exists(marker)) return false;
                string value = File.ReadAllText(marker).Trim();
                File.Delete(marker);

                if (!long.TryParse(value, out long issuedAt)) return false;
                long age = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - issuedAt;
                return age >= 0 && age <= 60000;
            }
            catch
            {
                try { if (File.Exists(marker)) File.Delete(marker); } catch { }
                return false;
            }
        }

        private static Sprite LoadHatSprite()
        {
            try
            {
                using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("SunDashFixedCredits.dash_hat.png"))
                {
                    if (stream == null) return null;
                    using (var memory = new MemoryStream())
                    {
                        stream.CopyTo(memory);
                        var texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
                        if (!texture.LoadImage(memory.ToArray())) return null;
                        texture.filterMode = FilterMode.Bilinear;
                        return Sprite.Create(texture, new Rect(0, 0, texture.width, texture.height), new Vector2(0.5f, 0.5f), 100f);
                    }
                }
            }
            catch { return null; }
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

        internal static Sprite HatSprite { get { return hatSprite; } }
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

            var iconObject = new GameObject("SunDashCreditHat");
            iconObject.transform.SetParent(transform, false);
            var icon = iconObject.AddComponent<Image>();
            icon.sprite = SunDashFixedCreditsPlugin.HatSprite;
            icon.preserveAspect = true;
            icon.raycastTarget = false;

            var rect = iconObject.GetComponent<RectTransform>();
            rect.anchorMin = rect.anchorMax = new Vector2(1f, 0f);
            rect.pivot = new Vector2(1f, 0f);
            rect.anchoredPosition = new Vector2(-20f, 18f);
            rect.sizeDelta = new Vector2(92f, 58f);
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
            background.color = new Color(0.035f, 0.055f, 0.085f, 0.88f);
            background.raycastTarget = false;
            var panelRect = panel.GetComponent<RectTransform>();
            panelRect.anchorMin = panelRect.anchorMax = new Vector2(0.5f, 0.5f);
            panelRect.pivot = new Vector2(0.5f, 0.5f);
            panelRect.anchoredPosition = Vector2.zero;
            panelRect.sizeDelta = new Vector2(310f, 72f);

            var iconObject = new GameObject("SunDashEndGameCreditHat");
            iconObject.transform.SetParent(panel.transform, false);
            var icon = iconObject.AddComponent<Image>();
            icon.sprite = SunDashFixedCreditsPlugin.HatSprite;
            icon.preserveAspect = true;
            icon.raycastTarget = false;
            var iconRect = iconObject.GetComponent<RectTransform>();
            iconRect.anchorMin = new Vector2(0f, 0.5f);
            iconRect.anchorMax = new Vector2(0f, 0.5f);
            iconRect.pivot = new Vector2(0f, 0.5f);
            iconRect.anchoredPosition = new Vector2(12f, 0f);
            iconRect.sizeDelta = new Vector2(68f, 48f);

            var textObject = new GameObject("SunDashEndGameCreditText");
            textObject.transform.SetParent(panel.transform, false);
            var text = textObject.AddComponent<Text>();
            text.text = "Feito por Dash";
            text.font = Resources.GetBuiltinResource<Font>("Arial.ttf");
            text.fontSize = 22;
            text.fontStyle = FontStyle.Bold;
            text.alignment = TextAnchor.MiddleCenter;
            text.color = new Color(0.92f, 0.98f, 1f, 1f);
            text.raycastTarget = false;
            var textRect = textObject.GetComponent<RectTransform>();
            textRect.anchorMin = new Vector2(0f, 0f);
            textRect.anchorMax = new Vector2(1f, 1f);
            textRect.offsetMin = new Vector2(82f, 0f);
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
