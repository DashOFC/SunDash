package com.dash.sundash;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.widget.Toast;

import dev.allofus.fusioncore.BootstrapActivity;

public final class FusionLaunchActivity extends Activity {
    private boolean bootstrapStarted = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        launchBootstrap();
    }

    private void launchBootstrap() {
        if (bootstrapStarted || isFinishing()) return;
        bootstrapStarted = true;

        if (getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia") == null) {
            Toast.makeText(this, "Among Us não está instalado.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        try {
            Intent intent = new Intent(this, BootstrapActivity.class);
            intent.putExtra(BootstrapActivity.EXTRA_TARGET_PACKAGE, "com.innersloth.spacemafia");
            intent.putExtra(BootstrapActivity.EXTRA_USE_ORIGINAL_LIBUNITY, false);
            intent.putExtra(BootstrapActivity.EXTRA_USE_IL2CPP2MONO, false);
            startActivity(intent);
            finish();
        } catch (Exception error) {
            Toast.makeText(this, "Não foi possível iniciar o FusionCore: " + error.getMessage(), Toast.LENGTH_LONG).show();
            finish();
        }
    }
}
