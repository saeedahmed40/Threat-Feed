# Builds signed ThreatFeed.apk and ThreatFeed.aab (Android App Bundle) with Android SDK tools directly.
$ErrorActionPreference = 'Stop'
$root  = $PSScriptRoot
$repo  = Split-Path -Parent $root
$web   = Split-Path -Parent $repo
$sdk   = "$env:LOCALAPPDATA\Android\Sdk"
$bt    = "$sdk\build-tools\36.0.0"
$jar   = "$sdk\platforms\android-37.0\android.jar"
$out   = "$env:TEMP\threatfeed-build"
$dist  = "$repo\releases"
New-Item -ItemType Directory -Force $dist | Out-Null
$ks    = "$root\saeed-ahmed-release.jks"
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
New-Item -ItemType Directory -Force "$out\res","$out\gen","$out\classes","$out\dex","$out\assets\web" | Out-Null

# Stage Android assets + latest repo web shell (Anki Dojo, Health Bar, Latest News Quiz)
Copy-Item "$root\assets\*" "$out\assets\" -Recurse -Force
foreach ($webFile in @('index.html', 'script.js', 'anki.js', 'favicon.svg', 'apple-touch-icon.png')) {
    $src = Join-Path $web $webFile
    if (Test-Path $src) {
        Copy-Item $src (Join-Path "$out\assets\web" $webFile) -Force
    }
}

# 1. Compile resources & link binary APK resources + R.java
& "$bt\aapt2.exe" compile --dir "$root\res" -o "$out\res\compiled.zip"; if ($LASTEXITCODE) { throw 'aapt2 compile failed' }
& "$bt\aapt2.exe" link -o "$out\unsigned.apk" -I $jar --manifest "$root\AndroidManifest.xml" -A "$out\assets" `
    --java "$out\gen" "$out\res\compiled.zip" --auto-add-overlay; if ($LASTEXITCODE) { throw 'aapt2 link failed' }

# 2. Compile Java -> DEX
$srcs = Get-ChildItem "$root\src","$out\gen" -Recurse -Filter *.java | ForEach-Object FullName
& javac -Xlint:deprecation -Xlint:-options -source 8 -target 8 -bootclasspath $jar -d "$out\classes" @srcs; if ($LASTEXITCODE) { throw 'javac failed' }

$classes = Get-ChildItem "$out\classes" -Recurse -Filter *.class | ForEach-Object FullName
& "$bt\d8.bat" --release --min-api 26 --lib $jar --output "$out\dex" @classes; if ($LASTEXITCODE) { throw 'd8 failed' }

# Ensure signing keystore exists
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
    --out "$out\ThreatFeed.apk" "$out\aligned.apk"; if ($LASTEXITCODE) { throw 'apksigner failed' }
& "$bt\apksigner.bat" verify --print-certs "$out\ThreatFeed.apk"; if ($LASTEXITCODE) { throw 'verify failed' }

Copy-Item "$out\ThreatFeed.apk" "$dist\ThreatFeed.apk" -Force
Write-Host "Built $dist\ThreatFeed.apk"

# 4. Build & sign Android App Bundle (.aab) when bundletool is available
if ($bundletool) {
    & "$bt\aapt2.exe" link --proto-format -o "$out\proto.apk" -I $jar --manifest "$root\AndroidManifest.xml" -A "$out\assets" `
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
    & java -jar $bundletool build-bundle --modules="$out\base.zip" --output="$out\ThreatFeed.aab"; if ($LASTEXITCODE) { throw 'bundletool build-bundle failed' }
    & jarsigner -keystore $ks -storepass $pass -keypass $pass -digestalg SHA-256 -sigalg SHA256withRSA "$out\ThreatFeed.aab" saeedahmed; if ($LASTEXITCODE) { throw 'jarsigner failed' }
    & java -jar $bundletool validate --bundle="$out\ThreatFeed.aab"; if ($LASTEXITCODE) { throw 'bundletool validate failed' }

    Copy-Item "$out\ThreatFeed.aab" "$dist\ThreatFeed.aab" -Force
    Write-Host "Built $dist\ThreatFeed.aab"
} else {
    Write-Warning "bundletool not found; skipped .aab generation."
}
