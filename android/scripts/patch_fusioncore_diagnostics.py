from pathlib import Path

source_path = Path("android/app/src/fusioncore/java/dev/allofus/fusioncore/BootstrapActivity.java")
source = source_path.read_text(encoding="utf-8")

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
new_init = """            initializeFusion(config);
            Log.i(TAG, "Fusion native runtime initialized successfully");
            runOnMainThread(() -> {"""
if old_init not in source:
    raise SystemExit("Could not find Fusion initialization block")
source = source.replace(old_init, new_init, 1)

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
            Toast.makeText(this, message, Toast.LENGTH_LONG).show();
            // Keep the error screen visible so the failure can be read and diagnosed.
        });
    }"""
if old_fail not in source:
    raise SystemExit("Could not find failAndFinish implementation")
source = source.replace(old_fail, new_fail, 1)

source_path.write_text(source, encoding="utf-8")
print("FusionCore bootstrap diagnostics patch applied")
