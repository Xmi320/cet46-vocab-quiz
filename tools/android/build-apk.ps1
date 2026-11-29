# 构建 Android APK（无需 Gradle）
# 依赖：JDK 21（Android Studio 自带）+ Android SDK build-tools 34 + platform-34
$ErrorActionPreference = 'Continue'
$root = "C:\Users\xmi\Desktop\3"
Set-Location $root

$jdk      = "C:\Program Files\Android\openjdk\jdk-21.0.8"
$bt       = "$root\tools\.build\android\build-tools\android-14"
$platform = "$root\tools\.build\android\platform\android-34"
$app      = "$root\tools\android\app"
$work     = "$root\tools\.build\apk"
$outDir   = "$root\dist\android"
$keystore = "$root\tools\android\release.keystore"
$ksPass   = "englishtest2026"
$apkName  = "英语测试.apk"

$env:JAVA_HOME = $jdk
$env:PATH = "$jdk\bin;$env:PATH"

function Step($msg) { Write-Host "`n== $msg" -ForegroundColor Cyan }
function Fail($msg) { throw "失败: $msg (exit=$LASTEXITCODE)" }

Step "准备目录"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path "$work\gen", "$work\classes", "$work\dex", $outDir | Out-Null

Step "生成应用图标"
Add-Type -AssemblyName System.Drawing
$srcIcon = "$root\tools\electron\icon.png"
foreach ($d in @(
    @{ n = 'mdpi';    s = 48  },
    @{ n = 'hdpi';    s = 72  },
    @{ n = 'xhdpi';   s = 96  },
    @{ n = 'xxhdpi';  s = 144 },
    @{ n = 'xxxhdpi'; s = 192 }
)) {
    $dir = "$app\res\mipmap-$($d.n)"
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    $img = [System.Drawing.Image]::FromFile($srcIcon)
    $bmp = New-Object System.Drawing.Bitmap($d.s, $d.s)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.DrawImage($img, 0, 0, $d.s, $d.s)
    $bmp.Save("$dir\ic_launcher.png", [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $img.Dispose()
}
"图标: " + (Get-ChildItem "$app\res" -Recurse -Filter *.png | Measure-Object).Count + " 个尺寸"

Step "放入网页资源"
New-Item -ItemType Directory -Force -Path "$app\assets" | Out-Null
Copy-Item "$root\英语测试.html" "$app\assets\index.html" -Force
"index.html: " + [math]::Round((Get-Item "$app\assets\index.html").Length/1KB,0) + " KB"

Step "aapt2 编译资源"
& "$bt\aapt2.exe" compile --dir "$app\res" -o "$work\res.zip"
if ($LASTEXITCODE -ne 0) { Fail "aapt2 compile" }

Step "aapt2 链接资源"
& "$bt\aapt2.exe" link -o "$work\base.apk" `
    -I "$platform\android.jar" `
    --manifest "$app\AndroidManifest.xml" `
    -A "$app\assets" `
    --java "$work\gen" `
    --auto-add-overlay `
    "$work\res.zip"
if ($LASTEXITCODE -ne 0) { Fail "aapt2 link" }

Step "编译 Java"
$srcs = @()
$srcs += (Get-ChildItem "$app\src" -Recurse -Filter *.java | ForEach-Object { $_.FullName })
$srcs += (Get-ChildItem "$work\gen" -Recurse -Filter *.java | ForEach-Object { $_.FullName })
& "$jdk\bin\javac.exe" -encoding UTF-8 -source 8 -target 8 -nowarn `
    -bootclasspath "$platform\android.jar" `
    -classpath "$platform\android.jar" `
    -d "$work\classes" @srcs 2> "$work\javac.log"
$rc = $LASTEXITCODE
if (Test-Path "$work\javac.log") {
    $errs = Get-Content "$work\javac.log" | Where-Object { $_ -match '错误|error:' }
    if ($errs) { $errs | Select-Object -First 10 }
}
if ($rc -ne 0) { Fail "javac" }
"class 文件: " + (Get-ChildItem "$work\classes" -Recurse -Filter *.class | Measure-Object).Count

Step "d8 转 dex"
& "$bt\d8.bat" --lib "$platform\android.jar" --min-api 21 --output "$work\dex" `
    (Get-ChildItem "$work\classes" -Recurse -Filter *.class | ForEach-Object { $_.FullName }) 2> "$work\d8.log"
$rc = $LASTEXITCODE
if ($rc -ne 0) {
    if (Test-Path "$work\d8.log") { Get-Content "$work\d8.log" | Select-Object -First 15 }
    Fail "d8"
}
if (-not (Test-Path "$work\dex\classes.dex")) { Fail "没有生成 classes.dex" }
"classes.dex: " + [math]::Round((Get-Item "$work\dex\classes.dex").Length/1KB,1) + " KB"

Step "把 dex 打进 APK"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open("$work\base.apk", 'Update')
$entry = $zip.CreateEntry('classes.dex', [System.IO.Compression.CompressionLevel]::Optimal)
$es = $entry.Open()
$fs = [System.IO.File]::OpenRead("$work\dex\classes.dex")
$fs.CopyTo($es)
$fs.Close(); $es.Close(); $zip.Dispose()

Step "zipalign 对齐"
& "$bt\zipalign.exe" -p -f 4 "$work\base.apk" "$work\aligned.apk"
if ($LASTEXITCODE -ne 0) { Fail "zipalign" }

Step "准备签名证书"
if (-not (Test-Path $keystore)) {
    & "$jdk\bin\keytool.exe" -genkeypair -v -keystore $keystore -alias englishtest `
        -keyalg RSA -keysize 2048 -validity 10000 `
        -storepass $ksPass -keypass $ksPass `
        -dname "CN=English Test, OU=Personal, O=Personal, L=Beijing, ST=Beijing, C=CN" 2>&1 | Out-Null
    if ($LASTEXITCODE -ne 0) { Fail "keytool" }
    "已生成签名证书"
} else {
    "使用已有证书"
}

Step "签名"
& "$bt\apksigner.bat" sign --ks $keystore --ks-key-alias englishtest `
    --ks-pass "pass:$ksPass" --key-pass "pass:$ksPass" `
    --out "$outDir\$apkName" "$work\aligned.apk"
if ($LASTEXITCODE -ne 0) { Fail "apksigner" }

Step "校验签名"
& "$bt\apksigner.bat" verify --print-certs "$outDir\$apkName" 2>&1 | Select-Object -First 6
if ($LASTEXITCODE -ne 0) { Fail "apksigner verify" }

Step "完成"
$size = [math]::Round((Get-Item "$outDir\$apkName").Length / 1MB, 2)
"APK: $outDir\$apkName  ($size MB)"
