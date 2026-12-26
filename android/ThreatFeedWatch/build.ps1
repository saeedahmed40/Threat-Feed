# Builds signed ThreatFeedWatch.apk and ThreatFeedWatch.aab (standalone Wear OS 3-6 App Bundle).
$ErrorActionPreference = 'Stop'
$root  = $PSScriptRoot
$repo  = Split-Path -Parent $root
$sdk   = "$env:LOCALAPPDATA\Android\Sdk"
$bt    = "$sdk\build-tools\36.0.0"
$jar   = "$sdk\platforms\android-37.0\android.jar"
$out   = "$env:TEMP\threatfeed-watch-build"
$dist  = "$repo\releases"
New-Item -ItemType Directory -Force $dist | Out-Null

# Share the release keystore with ThreatFeedApp for Google Play multi-APK / multi-AAB compatibility.
$ks    = Join-Path $repo 'ThreatFeedApp\saeed-ahmed-release.jks'
if (-not (Test-Path $ks)) {
    $ks = Join-Path $root 'saeed-ahmed-release.jks'
}
# Signing password: read from android\signing-password.txt (git-ignored), otherwise prompt.
$passFile = Join-Path $repo 'signing-password.txt'
if (Test-Path $passFile) {
    $pass = (Get-Content $passFile -Raw).Trim()
} else {
    $pass = [System.Net.NetworkCredential]::new('', (Read-Host 'Keystore password' -AsSecureString)).Password
}

$bundletool = @(
    "$env:TEMP\bundletool-all-1.18.3.jar",
    "$sdk\bundletool\bundletool-all.jar",
    "$root\bundletool.jar"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

Remove-Item $out -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$out\res","$out\gen","$out\classes","$out\dex" | Out-Null

# 1. Compile resources & link binary APK resources + R.java
& "$bt\aapt2.exe" compile --dir "$root\res" -o "$out\res\compiled.zip"; if ($LASTEXITCODE) { throw 'aapt2 compile failed' }
& "$bt\aapt2.exe" link -o "$out\unsigned.apk" -I $jar --manifest "$root\AndroidManifest.xml" `
    --java "$out\gen" "$out\res\compiled.zip" --auto-add-overlay; if ($LASTEXITCODE) { throw 'aapt2 link failed' }

# 2. Compile Java -> DEX
$srcs = Get-ChildItem "$root\src","$out\gen" -Recurse -Filter *.java | ForEach-Object FullName
& javac -Xlint:deprecation -Xlint:-options -source 8 -target 8 -bootclasspath $jar -d "$out\classes" @srcs; if ($LASTEXITCODE) { throw 'javac failed' }

$classes = Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object FullName
& "$bt\d8.bat" --release --min-api 30 --lib $jar --output "$out\dex" @classes; if ($LASTEXITCODE) { throw 'd8 failed' }

if (-not (Test-Path $ks)) {
    & keytool -genkeypair -keystore $ks -alias saeedahmed -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass $pass -keypass $pass -dname "CN=Saeed Ahmed, OU=Threat Feed, O=Saeed Ahmed, C=GB"
    if ($LASTEXITCODE) { throw 'keytool failed' }
}

# 3. Package, align & sign APK
Copy-Item "$out\unsigned.apk" "$out\with-dex.apk"
Push-Location "$out\dex"; & jar uf "$out\with-dex.apk" classes.dex; Pop-Location
& "$bt\zipalign.exe" -f -p 4 "$out\with-dex.apk" "$out\aligned.apk"; if ($LASTEXITCODE) { throw 'zipalign failed' }

& "$bt\apksigner.bat" sign --ks $ks --ks-key-alias saeedahmed --ks-pass "pass:$pass" --key-pass "pass:$pass" `
    --out "$out\ThreatFeedWatch.apk" "$out\aligned.apk"; if ($LASTEXITCODE) { throw 'apksigner failed' }
& "$bt\apksigner.bat" verify --print-certs "$out\ThreatFeedWatch.apk"; if ($LASTEXITCODE) { throw 'verify failed' }

Copy-Item "$out\ThreatFeedWatch.apk" "$dist\ThreatFeedWatch.apk" -Force
Write-Host "Built $dist\ThreatFeedWatch.apk"

# 4. Build & sign Wear OS Android App Bundle (.aab) when bundletool is available
if ($bundletool) {
    & "$bt\aapt2.exe" link --proto-format -o "$out\proto.apk" -I $jar --manifest "$root\AndroidManifest.xml" `
        "$out\res\compiled.zip" --auto-add-overlay; if ($LASTEXITCODE) { throw 'aapt2 proto link failed' }

    Add-Type -AssemblyName System.IO.Compression.FileSystem
    [System.IO.Compression.ZipFile]::ExtractToDirectory("$out\proto.apk", "$out\proto")

    New-Item -ItemType Directory -Force "$out\base\manifest","$out\base\dex" | Out-Null
    Move-Item "$out\proto\AndroidManifest.xml" "$out\base\manifest\AndroidManifest.xml"
    Move-Item "$out\proto\resources.pb" "$out\base\resources.pb"
    if (Test-Path "$out\proto\res") { Move-Item "$out\proto\res" "$out\base\res" }
    if (Test-Path "$out\proto\assets") { Move-Item "$out\proto\assets" "$out\base\assets" }
    Copy-Item "$out\dex\classes.dex" "$out\base\dex\classes.dex"

    & jar cMf "$out\base.zip" -C "$out\base" .; if ($LASTEXITCODE) { throw 'jar base.zip failed' }
    & java -jar $bundletool build-bundle --modules="$out\base.zip" --output="$out\ThreatFeedWatch.aab"; if ($LASTEXITCODE) { throw 'bundletool build-bundle failed' }
    & jarsigner -keystore $ks -storepass $pass -keypass $pass -digestalg SHA-256 -sigalg SHA256withRSA "$out\ThreatFeedWatch.aab" saeedahmed; if ($LASTEXITCODE) { throw 'jarsigner failed' }
    & java -jar $bundletool validate --bundle="$out\ThreatFeedWatch.aab"; if ($LASTEXITCODE) { throw 'bundletool validate failed' }

    Copy-Item "$out\ThreatFeedWatch.aab" "$dist\ThreatFeedWatch.aab" -Force
    Write-Host "Built $dist\ThreatFeedWatch.aab"
} else {
    Write-Warning "bundletool not found; skipped .aab generation."
}
