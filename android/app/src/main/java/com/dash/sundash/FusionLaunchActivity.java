package com.dash.sundash;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import dev.allofus.fusioncore.BootstrapActivity;

public final class FusionLaunchActivity extends Activity {
    public static final String EXTRA_SELECTED_MODS = "com.dash.sundash.SELECTED_MODS";
    private TextView statusView;
    private boolean bootstrapStarted = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(28, 28, 28, 28);
        root.setBackgroundColor(Color.rgb(8, 13, 27));

        TextView title = new TextView(this);
        title.setText("SUNDASH");
        title.setTextColor(Color.rgb(85, 217, 237));
        title.setTextSize(14);
        title.setGravity(Gravity.CENTER);
        root.addView(title);

        statusView = new TextView(this);
        statusView.setText("Preparando mods selecionados…");
        statusView.setTextColor(Color.WHITE);
        statusView.setTextSize(16);
        statusView.setGravity(Gravity.CENTER);
        statusView.setPadding(0, 24, 0, 0);
        root.addView(statusView);

        setContentView(root);
        prepareModsAndLaunch();
    }

    private void setStatus(String message) {
        runOnUiThread(() -> {
            if (statusView != null) statusView.setText(message);
        });
    }

    private void prepareModsAndLaunch() {
        if (bootstrapStarted || isFinishing()) return;
        if (getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia") == null) {
            Toast.makeText(this, "Among Us não está instalado.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        String selectedMods = getIntent().getStringExtra(EXTRA_SELECTED_MODS);
        if (selectedMods == null || selectedMods.trim().isEmpty()) selectedMods = "[]";
        final String payload = selectedMods;

        new Thread(() -> {
            try {
                int installed = SunDashModInstaller.installSelectedMods(
                        this,
                        payload,
                        message -> setStatus(message)
                );
                setStatus(installed == 0
                        ? "Nenhuma DLL selecionada. Iniciando FusionCore…"
                        : installed + " DLL(s) preparada(s). Iniciando FusionCore…");
                runOnUiThread(() -> launchBootstrap());
            } catch (Exception error) {
                setStatus("Não foi possível preparar os mods:\n" + error.getMessage()
                        + "\n\nVolte ao SunDash, confira se os arquivos são DLLs Android e tente novamente.");
                Toast.makeText(this, "Falha ao preparar os mods.", Toast.LENGTH_LONG).show();
            }
        }, "sundash-mod-install").start();
    }

    private void launchBootstrap() {
        if (bootstrapStarted || isFinishing()) return;
        bootstrapStarted = true;
        try {
            Intent intent = new Intent(this, BootstrapActivity.class);
            intent.putExtra(BootstrapActivity.EXTRA_TARGET_PACKAGE, "com.innersloth.spacemafia");
            intent.putExtra(BootstrapActivity.EXTRA_USE_ORIGINAL_LIBUNITY, false);
            intent.putExtra(BootstrapActivity.EXTRA_USE_IL2CPP2MONO, false);
            startActivity(intent);
            finish();
        } catch (Exception error) {
            bootstrapStarted = false;
            setStatus("Não foi possível iniciar o FusionCore: " + error.getMessage());
            Toast.makeText(this, "Falha ao iniciar o FusionCore.", Toast.LENGTH_LONG).show();
        }
    }
}
