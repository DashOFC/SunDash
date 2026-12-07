from pathlib import Path

source_path = Path("android/app/src/fusioncore/java/dev/allofus/fusioncore/BootstrapActivity.java")
source = source_path.read_text(encoding="utf-8")

if "import com.dash.sundash.SunDashModInstaller;" not in source:
    source = source.replace(
        "package dev.allofus.fusioncore;\n",
        "package dev.allofus.fusioncore;\n\nimport com.dash.sundash.SunDashModInstaller;\nimport com.dash.sundash.SunDashDiagnostics;\n",
        1
    )

old_class_error = """        } catch (ClassNotFoundException e) {
            Log.e(TAG, "Failed to get class for launcher activity!");
            return;
        }"""
new_class_error = """        } catch (ClassNotFoundException e) {
            failAndFinish("Failed to load game launcher activity: " + launcherComponent.getClassName(), e);
            return;
        }"""
if old_class_error not in source:
    raise SystemExit("Could not find BootstrapActivity launcher-class error block")
source = source.replace(old_class_error, new_class_error, 1)

old_init = """            initializeFusion(config);
            runOnMainThread(() -> {"""
new_init = """            SunDashDiagnostics.mark(this, "fusion_runtime_initializing", "Calling initializeFusion");
            initializeFusion(config);
            Log.i(TAG, "Fusion native runtime initialized successfully");
            SunDashDiagnostics.mark(this, "fusion_runtime_initialized", "initializeFusion returned successfully");
            runOnMainThread(() -> {"""

old_config_ready = """        Class<?> launcherClass;
        try {"""
new_config_ready = """        String selectedModsJson = getIntent().getStringExtra("com.dash.sundash.SELECTED_MODS");
        try {
            int installedMods = SunDashModInstaller.installSelectedMods(
                    this,
                    selectedModsJson,
                    config.bepInExDirectory,
                    config.dotnetDirectory,
                    message -> Log.i(TAG, message)
            );
            Log.i(TAG, "Prepared and verified " + installedMods + " selected mod(s) in "
                    + new File(config.bepInExDirectory, "plugins").getAbsolutePath());
            SunDashDiagnostics.mark(this, "fusion_plugins_ready",
                    "Verified " + installedMods + " plugin DLL(s) at "
                            + new File(config.bepInExDirectory, "plugins").getAbsolutePath());
        } catch (Throwable t) {
            failAndFinish("Failed while installing selected SunDash mods.", t);
            return;
        }

        Class<?> launcherClass;
        try {"""
if old_config_ready not in source:
    raise SystemExit("Could not find BootstrapActivity config-ready insertion point")
source = source.replace(old_config_ready, new_config_ready, 1)

if old_init not in source:
    raise SystemExit("Could not find Fusion initialization block")
source = source.replace(old_init, new_init, 1)

old_game_intent = """        final int targetOrientation = resolveTargetOrientation(launcherComponent);"""
new_game_intent = """        final Intent gameLaunchIntent = new Intent(launchIntent);
        gameLaunchIntent.setComponent(launcherComponent);
        Log.i(TAG, "Preserving original game launch intent: action=" + gameLaunchIntent.getAction()
                + ", component=" + launcherComponent.flattenToShortString()
                + ", categories=" + gameLaunchIntent.getCategories());
        SunDashDiagnostics.mark(this, "fusion_original_game_intent",
                "Preserved " + gameLaunchIntent.getAction() + " intent for " + launcherComponent.flattenToShortString());

        final int targetOrientation = resolveTargetOrientation(launcherComponent);"""
if old_game_intent not in source:
    raise SystemExit("Could not find game launch intent setup point")
source = source.replace(old_game_intent, new_game_intent, 1)

old_game_activity_intent = """                    var intent = new Intent(this, launcherClass);"""
new_game_activity_intent = """                    // Keep the original Android launcher action, categories, flags and extras.
                    var intent = new Intent(gameLaunchIntent);"""
if old_game_activity_intent not in source:
    raise SystemExit("Could not find target activity intent creation")
source = source.replace(old_game_activity_intent, new_game_activity_intent, 1)

old_launch = """                    startActivity(intentWrapped);
                    finish();"""
new_launch = """                    Log.i(TAG, "Starting injected game activity: " + className);
                    startActivity(intentWrapped);
                    Log.i(TAG, "Injected game activity start request submitted");
                    finish();"""
if old_launch not in source:
    raise SystemExit("Could not find injected activity launch block")
source = source.replace(old_launch, new_launch, 1)

old_fail = """    private void failAndFinish(String message, Throwable error) {
        runOnMainThread(() -> {
            if (error != null) {
                Log.e(TAG, message, error);
            } else {
                Log.e(TAG, message);
            }
            if (statusView != null) {
                statusView.setText(getString(R.string.bootstrap_status_error));
            }
            Toast.makeText(this, message, Toast.LENGTH_LONG).show();
            finish();
        });
    }"""
new_fail = """    private void failAndFinish(String message, Throwable error) {
        runOnMainThread(() -> {
            SunDashDiagnostics.mark(this, "fusion_bootstrap_failed", message + (error == null ? "" : ": " + error));
            if (error != null) {
                Log.e(TAG, message, error);
            } else {
                Log.e(TAG, message);
            }
            if (statusView != null) {
                statusView.setText(getString(R.string.bootstrap_status_error));
            }
            if (spinnerProgress != null) {
                spinnerProgress.setVisibility(View.GONE);
            }
            if (downloadProgress != null) {
                downloadProgress.setVisibility(View.GONE);
            }
            if (progressDetailsView != null) {
                progressDetailsView.setVisibility(View.VISIBLE);
                String details = message;
                if (error != null) {
                    details += "\\n\\n" + Log.getStackTraceString(error);
                }
                progressDetailsView.setText(details);
            }
            Toast.makeText(this, "FusionCore falhou. Tentando abrir o Among Us sem mods.", Toast.LENGTH_LONG).show();
            String targetPackage = getIntent().getStringExtra(EXTRA_TARGET_PACKAGE);
            Intent fallback = targetPackage == null ? null : getPackageManager().getLaunchIntentForPackage(targetPackage);
            if (fallback != null) {
                try {
                    fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(fallback);
                    SunDashDiagnostics.mark(this, "game_direct_fallback", "Opened official game without mods after FusionCore failure: " + message);
                    finish();
                    return;
                } catch (Throwable fallbackError) {
                    SunDashDiagnostics.mark(this, "game_direct_fallback_failed", fallbackError.toString());
                    Log.e(TAG, "Direct game fallback failed", fallbackError);
                }
            }
            // Keep the error screen visible when even the official game cannot be opened.
        });
    }"""
if old_fail not in source:
    raise SystemExit("Could not find failAndFinish implementation")
source = source.replace(old_fail, new_fail, 1)

# Use app-scoped external storage instead of /sdcard/FusionCore. This works without
# MANAGE_EXTERNAL_STORAGE and keeps the game/runtime inside the SunDash process sandbox.
source = source.replace(
    "        super.onCreate(savedInstanceState);\n        setContentView(R.layout.activity_bootstrap);",
    "        super.onCreate(savedInstanceState);\n        Utilities.init(this);\n        setContentView(R.layout.activity_bootstrap);",
    1
)
if "Utilities.init(this);" not in source:
    raise SystemExit("Could not initialize FusionCore app-scoped storage")
source_path.write_text(source, encoding="utf-8")

utilities_path = Path("android/app/src/fusioncore/java/dev/allofus/fusioncore/tools/Utilities.java")
utilities = utilities_path.read_text(encoding="utf-8")
old_storage = """    private static final String TAG = "FusionCore";

    public static File getExternalFusionCoreDirectory(@Nullable String targetPackage, @Nullable String Folder) {
        File fusionStorage = new File(Environment.getExternalStorageDirectory(), "FusionCore");
        if (targetPackage != null) {
            fusionStorage = new File(fusionStorage, targetPackage);
        }
        if(Folder != null){
            fusionStorage = new File(fusionStorage, Folder);
        }
        if (!fusionStorage.exists()) {
            fusionStorage.mkdirs();
        }
        return fusionStorage;
    }"""
new_storage = """    private static final String TAG = "FusionCore";
    private static volatile File baseDir;

    public static void init(Context context) {
        if (baseDir != null) return;
        Context app = context.getApplicationContext() != null ? context.getApplicationContext() : context;
        File dir = app.getExternalFilesDir(null);
        if (dir == null) {
            Log.w(TAG, "External files dir unavailable, using internal files dir");
            dir = app.getFilesDir();
        }
        baseDir = dir;
        Log.i(TAG, "FusionCore storage directory: " + dir.getAbsolutePath());
    }

    public static File getExternalFusionCoreDirectory(@Nullable String targetPackage, @Nullable String Folder) {
        File root = baseDir;
        if (root == null) {
            throw new IllegalStateException("Utilities.init(Context) was not called before using FusionCore storage");
        }
        File fusionStorage = root;
        if (targetPackage != null) {
            fusionStorage = new File(fusionStorage, targetPackage);
        }
        if (Folder != null) {
            fusionStorage = new File(fusionStorage, Folder);
        }
        if (!fusionStorage.exists() && !fusionStorage.mkdirs()) {
            throw new IllegalStateException("Could not create FusionCore directory: " + fusionStorage.getAbsolutePath());
        }
        return fusionStorage;
    }"""
if old_storage not in utilities:
    raise SystemExit("Could not locate upstream FusionCore external storage implementation")
utilities=utilities.replace(old_storage,new_storage,1)
utilities_path.write_text(utilities,encoding="utf-8")
print("FusionCore bootstrap diagnostics and app-scoped storage patch applied")
