package com.dash.sundash;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.widget.Toast;

import dev.allofus.fusioncore.BootstrapActivity;

public final class FusionLaunchActivity extends Activity {
    private static final int REQUEST_ALL_FILES = 7301;
    private static final int REQUEST_LEGACY_STORAGE = 7302;
    private boolean bootstrapStarted = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        ensurePermissionAndLaunch();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                && !bootstrapStarted
                && Environment.isExternalStorageManager()) {
            launchBootstrap();
        }
    }

    private void ensurePermissionAndLaunch() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if (!Environment.isExternalStorageManager()) {
                try {
                    Intent settings = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                    settings.setData(Uri.parse("package:" + getPackageName()));
                    startActivityForResult(settings, REQUEST_ALL_FILES);
                } catch (Exception error) {
                    Toast.makeText(this, "O SunDash precisa de acesso a todos os arquivos para preparar os mods.", Toast.LENGTH_LONG).show();
                    finish();
                }
                return;
            }
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            boolean readGranted = checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE)
                    == PackageManager.PERMISSION_GRANTED;
            boolean writeGranted = checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE)
                    == PackageManager.PERMISSION_GRANTED;
            if (!readGranted || !writeGranted) {
                requestPermissions(new String[] {
                        Manifest.permission.READ_EXTERNAL_STORAGE,
                        Manifest.permission.WRITE_EXTERNAL_STORAGE
                }, REQUEST_LEGACY_STORAGE);
                return;
            }
        }
        launchBootstrap();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_LEGACY_STORAGE) return;
        boolean granted = grantResults.length >= 2
                && grantResults[0] == PackageManager.PERMISSION_GRANTED
                && grantResults[1] == PackageManager.PERMISSION_GRANTED;
        if (granted) {
            launchBootstrap();
        } else {
            Toast.makeText(this, "Permita acesso a arquivos para o FusionCore preparar o Among Us.", Toast.LENGTH_LONG).show();
            finish();
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_ALL_FILES) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || Environment.isExternalStorageManager()) {
                launchBootstrap();
            } else {
                Toast.makeText(this, "Permissão de arquivos não concedida. O jogo não foi iniciado com o loader.", Toast.LENGTH_LONG).show();
                finish();
            }
        }
    }

    private void launchBootstrap() {
        if (bootstrapStarted || isFinishing()) return;
        bootstrapStarted = true;

        if (getPackageManager().getLaunchIntentForPackage("com.innersloth.spacemafia") == null) {
            Toast.makeText(this, "Among Us não está instalado.", Toast.LENGTH_LONG).show();
            finish();
            return;
        }

        Intent intent = new Intent(this, BootstrapActivity.class);
        intent.putExtra(BootstrapActivity.EXTRA_TARGET_PACKAGE, "com.innersloth.spacemafia");
        intent.putExtra(BootstrapActivity.EXTRA_USE_ORIGINAL_LIBUNITY, false);
        intent.putExtra(BootstrapActivity.EXTRA_USE_IL2CPP2MONO, false);
        startActivity(intent);
        finish();
    }
}
