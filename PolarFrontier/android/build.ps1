param(
    [string]$WebDir = "",
    [string]$OutputApk = "",
    [string]$KeyStore = "",
    [string]$SdkPath = "",
    [string]$BuildToolsVersion = "",
    [string]$PlatformVersion = "android-35"
)

$ErrorActionPreference = "Stop"

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
if (-not $WebDir) { $WebDir = Join-Path $root "web" }
if (-not $OutputApk) { $OutputApk = Join-Path (Split-Path -Parent $root) "PolarFrontier.apk" }
if (-not $KeyStore) {
    if ($env:PF_DEBUG_KEY) { $KeyStore = $env:PF_DEBUG_KEY }
    else { $KeyStore = Join-Path (Split-Path -Parent $root) ".polarfrontier.debug.jks" }
}

$WebDir = [System.IO.Path]::GetFullPath($WebDir)
$OutputApk = [System.IO.Path]::GetFullPath($OutputApk)
$KeyStore = [System.IO.Path]::GetFullPath($KeyStore)

# Locate Android SDK
if (-not $SdkPath) {
    $candidates = @(
        $env:ANDROID_HOME,
        $env:ANDROID_SDK_ROOT,
        (Join-Path $env:LOCALAPPDATA "Android\Sdk"),
        "C:\Program Files (x86)\Android\android-sdk",
        "C:\Android\Sdk"
    )
    foreach ($c in $candidates) {
        if ($c -and (Test-Path $c)) {
            $SdkPath = $c
            break
        }
    }
}
if (-not $SdkPath -or -not (Test-Path $SdkPath)) {
    throw "Android SDK not found. Set ANDROID_HOME or pass -SdkPath."
}

# Locate Build Tools
$btRoot = Join-Path $SdkPath "build-tools"
if (-not $BuildToolsVersion) {
    if ($env:BUILD_TOOLS_VERSION) {
        $BuildToolsVersion = $env:BUILD_TOOLS_VERSION
    } else {
        $versions = Get-ChildItem -Path $btRoot -Directory -ErrorAction SilentlyContinue |
            Sort-Object {
                $parts = $_.Name -split '[-]' | Select-Object -First 1
                try { [version]$parts } catch { [version]"0.0.0" }
            } -Descending
        if ($versions -and $versions.Count -gt 0) {
            $BuildToolsVersion = $versions[0].Name
        }
    }
}
$tools = Join-Path $btRoot $BuildToolsVersion
$aapt2 = Join-Path $tools "aapt2.exe"
$d8 = Join-Path $tools "d8.bat"
$zipalign = Join-Path $tools "zipalign.exe"
$apksigner = Join-Path $tools "apksigner.bat"
$lambdaStubs = Join-Path $tools "core-lambda-stubs.jar"

# Locate Android Platform jar
$platform = Join-Path $SdkPath "platforms\$PlatformVersion\android.jar"
if (-not (Test-Path $platform)) {
    $platDirs = Get-ChildItem -Path (Join-Path $SdkPath "platforms") -Directory -ErrorAction SilentlyContinue |
        Sort-Object Name -Descending
    foreach ($d in $platDirs) {
        $jar = Join-Path $d.FullName "android.jar"
        if (Test-Path $jar) {
            $platform = $jar
            $PlatformVersion = $d.Name
            break
        }
    }
}

foreach ($req in @($aapt2, $d8, $zipalign, $apksigner, $lambdaStubs, $platform)) {
    if (-not (Test-Path $req)) {
        throw "Required Android SDK file not found: $req"
    }
}

# Locate JDK (java, javac, keytool)
$javacCmd = Get-Command javac -ErrorAction SilentlyContinue
$jdkBin = $null
if ($javacCmd) {
    $jdkBin = Split-Path -Parent $javacCmd.Source
} elseif ($env:JAVA_HOME -and (Test-Path (Join-Path $env:JAVA_HOME "bin\javac.exe"))) {
    $jdkBin = Join-Path $env:JAVA_HOME "bin"
} else {
    $jdkCandidates = @(
        "C:\Program Files\Eclipse Adoptium",
        "C:\Program Files\Android\openjdk",
        "C:\Program Files\Java"
    )
    foreach ($base in $jdkCandidates) {
        if (Test-Path $base) {
            $found = Get-ChildItem -Path $base -Directory -ErrorAction SilentlyContinue |
                Sort-Object Name -Descending |
                ForEach-Object { Join-Path $_.FullName "bin" } |
                Where-Object { Test-Path (Join-Path $_ "javac.exe") } |
                Select-Object -First 1
            if ($found) {
                $jdkBin = $found
                break
            }
        }
    }
}
if (-not $jdkBin) {
    throw "JDK (javac.exe) not found. Install JDK 17 or 21 and set JAVA_HOME."
}
$javac = Join-Path $jdkBin "javac.exe"
$keytool = Join-Path $jdkBin "keytool.exe"
$env:JAVA_HOME = Split-Path -Parent $jdkBin
$env:PATH = "$jdkBin;$env:PATH"

$indexHtml = Join-Path $WebDir "index.html"
if (-not (Test-Path $indexHtml)) {
    throw "Missing web entry file: $indexHtml"
}

Write-Host "SDK       : $SdkPath"
Write-Host "BuildTools: $BuildToolsVersion"
Write-Host "Platform  : $PlatformVersion"
Write-Host "JDK       : $env:JAVA_HOME"
Write-Host "WebDir    : $WebDir"
Write-Host "Output    : $OutputApk"

$work = Join-Path ([System.IO.Path]::GetTempPath()) ("pf-build-" + [System.Guid]::NewGuid().ToString("N").Substring(0, 8))
$classesDir = Join-Path $work "classes"
New-Item -ItemType Directory -Path $classesDir -Force | Out-Null

function Invoke-Checked {
    param([string]$Exe, [string[]]$Arguments)
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Command failed ($LASTEXITCODE): $Exe $($Arguments -join ' ')"
    }
}

try {
    # 1. Compile Android resources
    $resZip = Join-Path $work "res.zip"
    Invoke-Checked $aapt2 @("compile", "--dir", (Join-Path $here "res"), "-o", $resZip)

    # 2. Link resources, manifest, and web assets into unsigned APK
    $unsignedApk = Join-Path $work "game.apk"
    Invoke-Checked $aapt2 @(
        "link",
        "-I", $platform,
        "--manifest", (Join-Path $here "AndroidManifest.xml"),
        "-A", $WebDir,
        "-o", $unsignedApk,
        $resZip
    )

    # 3. Compile Java sources (target Java 8 bytecode for Android minApi 23)
    $javaFiles = @(Get-ChildItem -Path (Join-Path $here "src\ru\polarfrontier\rts") -Filter "*.java" | ForEach-Object { $_.FullName })
    $javacArgs = @(
        "-source", "8",
        "-target", "8",
        "-Xlint:-options",
        "-encoding", "UTF-8",
        "-bootclasspath", "$lambdaStubs;$platform",
        "-d", $classesDir
    ) + $javaFiles
    Invoke-Checked $javac $javacArgs

    # 4. Dex compiled classes
    $classFiles = @(Get-ChildItem -Path (Join-Path $classesDir "ru\polarfrontier\rts") -Filter "*.class" | ForEach-Object { $_.FullName })
    $d8Args = @(
        "--min-api", "23",
        "--lib", $platform,
        "--output", $work
    ) + $classFiles
    Invoke-Checked $d8 $d8Args

    # 5. Add classes.dex, normalize Windows backslashes to '/', and preserve STORED (uncompressed) entries
    #    (Required on Android 11+ / targetSdk 30+: resources.arsc must be STORED and 4-byte aligned.
    #     .NET Framework 4.x ZipArchive writes DEFLATE even with NoCompression, so use java.util.zip.)
    $dexPath = Join-Path $work "classes.dex"
    if (-not (Test-Path $dexPath)) {
        throw "d8 did not produce classes.dex"
    }
    $javaExe = Join-Path $jdkBin "java.exe"
    $repackJava = Join-Path $work "RepackApk.java"
    $repackCode = @'
import java.io.*;
import java.util.*;
import java.util.zip.*;

public class RepackApk {
    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        int n;
        while ((n = in.read(buf)) >= 0) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private static void writeStored(ZipOutputStream zos, String name, byte[] data) throws IOException {
        ZipEntry e = new ZipEntry(name);
        e.setMethod(ZipEntry.STORED);
        e.setSize(data.length);
        e.setCompressedSize(data.length);
        CRC32 crc = new CRC32();
        crc.update(data);
        e.setCrc(crc.getValue());
        zos.putNextEntry(e);
        zos.write(data);
        zos.closeEntry();
    }

    private static void writeDeflated(ZipOutputStream zos, String name, byte[] data) throws IOException {
        ZipEntry e = new ZipEntry(name);
        e.setMethod(ZipEntry.DEFLATED);
        zos.putNextEntry(e);
        zos.write(data);
        zos.closeEntry();
    }

    public static void main(String[] args) throws Exception {
        File inApk = new File(args[0]);
        File dexFile = new File(args[1]);
        File outApk = new File(args[2]);
        int fixedSlashes = 0;

        try (ZipFile src = new ZipFile(inApk);
             ZipOutputStream dst = new ZipOutputStream(new BufferedOutputStream(new FileOutputStream(outApk)))) {
            Enumeration<? extends ZipEntry> en = src.entries();
            while (en.hasMoreElements()) {
                ZipEntry old = en.nextElement();
                String name = old.getName().replace('\\', '/');
                if (!name.equals(old.getName())) fixedSlashes++;
                if (name.equals("classes.dex")) continue;
                byte[] data;
                try (InputStream is = src.getInputStream(old)) {
                    data = readAll(is);
                }
                boolean store = old.getMethod() == ZipEntry.STORED || name.equals("resources.arsc");
                if (store) writeStored(dst, name, data);
                else writeDeflated(dst, name, data);
            }
            byte[] dex;
            try (InputStream is = new FileInputStream(dexFile)) {
                dex = readAll(is);
            }
            writeDeflated(dst, "classes.dex", dex);
        }
        if (fixedSlashes > 0) {
            System.out.println("Normalized " + fixedSlashes + " ZIP entry path(s) from backslash to forward slash.");
        }
    }
}
'@
    Set-Content -Path $repackJava -Value $repackCode -Encoding ASCII
    $repackedApk = Join-Path $work "repacked.apk"
    Invoke-Checked $javaExe @($repackJava, $unsignedApk, $dexPath, $repackedApk)

    # 6. Zipalign (16KB page alignment for native libs, 4-byte for others)
    $alignedApk = Join-Path $work "aligned.apk"
    Invoke-Checked $zipalign @("-f", "-P", "16", "4", $repackedApk, $alignedApk)

    # 7. Create local debug keystore if missing
    if (-not (Test-Path $KeyStore)) {
        $ksDir = Split-Path -Parent $KeyStore
        if (-not (Test-Path $ksDir)) { New-Item -ItemType Directory -Path $ksDir -Force | Out-Null }
        Write-Host "Creating local debug keystore: $KeyStore"
        Invoke-Checked $keytool @(
            "-genkeypair",
            "-keystore", $KeyStore,
            "-storepass", "android",
            "-alias", "androiddebugkey",
            "-keypass", "android",
            "-keyalg", "RSA",
            "-keysize", "2048",
            "-validity", "10000",
            "-dname", "CN=Polar Frontier Debug,O=Android,C=XX",
            "-noprompt"
        )
    }

    # 8. Sign APK (v1 + v2 + v3 enabled by default; v4 disabled)
    $signedApk = Join-Path $work "signed.apk"
    Invoke-Checked $apksigner @(
        "sign",
        "--ks", $KeyStore,
        "--ks-key-alias", "androiddebugkey",
        "--ks-pass", "pass:android",
        "--key-pass", "pass:android",
        "--v4-signing-enabled", "false",
        "--out", $signedApk,
        $alignedApk
    )

    # 9. Verify alignment and signature
    Invoke-Checked $zipalign @("-c", "-P", "16", "4", $signedApk)
    Invoke-Checked $apksigner @("verify", "--verbose", $signedApk)

    # 10. Copy final APK
    $outDir = Split-Path -Parent $OutputApk
    if ($outDir -and -not (Test-Path $outDir)) {
        New-Item -ItemType Directory -Path $outDir -Force | Out-Null
    }
    Copy-Item -Path $signedApk -Destination $OutputApk -Force
    $sizeMb = [math]::Round((Get-Item $OutputApk).Length / 1MB, 2)
    Write-Host "SUCCESS! APK: $OutputApk ($sizeMb MB)"
} finally {
    if (Test-Path $work) {
        Remove-Item -Path $work -Recurse -Force -ErrorAction SilentlyContinue
    }
}
