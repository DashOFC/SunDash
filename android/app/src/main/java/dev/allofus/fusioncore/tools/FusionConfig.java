package dev.allofus.fusioncore.tools;

import android.os.Parcel;
import android.os.Parcelable;

import java.util.HashMap;
import java.util.Map;

/**
 * Java Parcelable equivalent of FusionCore's upstream Kotlin FusionConfig.
 * Kept in Java so SunDash can embed FusionCore without a Kotlin Gradle plugin.
 */
public final class FusionConfig implements Parcelable {
    public String gamePackageId;
    public String gameLauncherName;
    public String gameLibraryDirectory;
    public String appLibraryDirectory;
    public String appDataDirectory;
    public String codeCacheDirectory;
    public String bepInExDirectory;
    public String dotnetDirectory;
    public String unityDataDirectory;
    public String unityVersion;
    public boolean useOriginalLibUnity;
    public boolean isIl2Cpp2Mono;
    public String[] fusionVariables;
    public String[] auxiliaryPluginFolders;
    public Map<String, String> il2cppApiMap;

    public FusionConfig(
            String gamePackageId,
            String gameLauncherName,
            String gameLibraryDirectory,
            String appLibraryDirectory,
            String appDataDirectory,
            String codeCacheDirectory,
            String bepInExDirectory,
            String dotnetDirectory,
            String unityDataDirectory,
            String unityVersion,
            boolean useOriginalLibUnity,
            boolean isIl2Cpp2Mono,
            String[] fusionVariables,
            String[] auxiliaryPluginFolders,
            Map<String, String> il2cppApiMap) {
        this.gamePackageId = gamePackageId;
        this.gameLauncherName = gameLauncherName;
        this.gameLibraryDirectory = gameLibraryDirectory;
        this.appLibraryDirectory = appLibraryDirectory;
        this.appDataDirectory = appDataDirectory;
        this.codeCacheDirectory = codeCacheDirectory;
        this.bepInExDirectory = bepInExDirectory;
        this.dotnetDirectory = dotnetDirectory;
        this.unityDataDirectory = unityDataDirectory;
        this.unityVersion = unityVersion;
        this.useOriginalLibUnity = useOriginalLibUnity;
        this.isIl2Cpp2Mono = isIl2Cpp2Mono;
        this.fusionVariables = fusionVariables == null ? new String[0] : fusionVariables;
        this.auxiliaryPluginFolders = auxiliaryPluginFolders == null ? new String[0] : auxiliaryPluginFolders;
        this.il2cppApiMap = il2cppApiMap == null ? new HashMap<>() : new HashMap<>(il2cppApiMap);
    }

    private FusionConfig(Parcel in) {
        gamePackageId = in.readString();
        gameLauncherName = in.readString();
        gameLibraryDirectory = in.readString();
        appLibraryDirectory = in.readString();
        appDataDirectory = in.readString();
        codeCacheDirectory = in.readString();
        bepInExDirectory = in.readString();
        dotnetDirectory = in.readString();
        unityDataDirectory = in.readString();
        unityVersion = in.readString();
        useOriginalLibUnity = in.readByte() != 0;
        isIl2Cpp2Mono = in.readByte() != 0;
        fusionVariables = in.createStringArray();
        auxiliaryPluginFolders = in.createStringArray();
        HashMap<String, String> map = in.readHashMap(FusionConfig.class.getClassLoader());
        il2cppApiMap = map == null ? new HashMap<>() : map;
    }

    @Override
    public void writeToParcel(Parcel dest, int flags) {
        dest.writeString(gamePackageId);
        dest.writeString(gameLauncherName);
        dest.writeString(gameLibraryDirectory);
        dest.writeString(appLibraryDirectory);
        dest.writeString(appDataDirectory);
        dest.writeString(codeCacheDirectory);
        dest.writeString(bepInExDirectory);
        dest.writeString(dotnetDirectory);
        dest.writeString(unityDataDirectory);
        dest.writeString(unityVersion);
        dest.writeByte((byte) (useOriginalLibUnity ? 1 : 0));
        dest.writeByte((byte) (isIl2Cpp2Mono ? 1 : 0));
        dest.writeStringArray(fusionVariables);
        dest.writeStringArray(auxiliaryPluginFolders);
        dest.writeMap(il2cppApiMap);
    }

    @Override
    public int describeContents() {
        return 0;
    }

    public static final Creator<FusionConfig> CREATOR = new Creator<FusionConfig>() {
        @Override
        public FusionConfig createFromParcel(Parcel in) {
            return new FusionConfig(in);
        }

        @Override
        public FusionConfig[] newArray(int size) {
            return new FusionConfig[size];
        }
    };
}
