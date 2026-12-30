$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$BuildDir = Join-Path $RepoRoot "build"
$StageDir = Join-Path $BuildDir "stage"
$DistDir  = Join-Path $RepoRoot "dist"
$IcoPath  = Join-Path $BuildDir "studiohub.ico"
$ZipPath  = Join-Path $BuildDir "payload.zip"
$ExePath  = Join-Path $DistDir  "StudioHub.exe"

Write-Host "[1/4] Preparing clean build & dist folders..."
if (Test-Path $BuildDir) { Remove-Item -Recurse -Force $BuildDir }
if (-not (Test-Path $DistDir)) { New-Item -ItemType Directory -Path $DistDir | Out-Null }
New-Item -ItemType Directory -Path $StageDir | Out-Null

Write-Host "[2/4] Generating multi-resolution StudioHub.ico..."
Add-Type -AssemblyName System.Drawing

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $gp = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $gp.AddArc($x, $y, $d, $d, 180, 90)
  $gp.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $gp.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $gp.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $gp.CloseFigure()
  return $gp
}

function Render-IconPngBytes([int]$sz) {
  $bmp = New-Object System.Drawing.Bitmap($sz, $sz, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.Clear([System.Drawing.Color]::Transparent)

  [float]$s = $sz / 512.0
  $bgPath = New-RoundedPath 0 0 $sz $sz (116.0 * $s)
  $ptZero = [System.Drawing.PointF]::new(0.0, 0.0)
  $ptFull = [System.Drawing.PointF]::new([float]$sz, [float]$sz)
  $bgBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
    $ptZero,
    $ptFull,
    [System.Drawing.Color]::FromArgb(255, 25, 29, 43),
    [System.Drawing.Color]::FromArgb(255, 9, 10, 15)
  )
  $g.FillPath($bgBrush, $bgPath)

  $tiles = @(
    @{ x = 88.0;  y = 88.0;  c1 = @(10,132,255);  c2 = @(94,92,230) },
    @{ x = 274.0; y = 88.0;  c1 = @(48,209,88);   c2 = @(16,163,127) },
    @{ x = 88.0;  y = 274.0; c1 = @(191,90,242);  c2 = @(125,95,255) },
    @{ x = 274.0; y = 274.0; c1 = @(255,159,10);  c2 = @(255,55,95) }
  )
  foreach ($t in $tiles) {
    [float]$tx = $t.x * $s
    [float]$ty = $t.y * $s
    [float]$tw = 150.0 * $s
    [float]$tr = 34.0 * $s
    $tp = New-RoundedPath $tx $ty $tw $tw $tr
    $p1 = [System.Drawing.PointF]::new($tx, $ty)
    $p2 = [System.Drawing.PointF]::new([float]($tx + $tw), [float]($ty + $tw))
    $tb = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
      $p1,
      $p2,
      [System.Drawing.Color]::FromArgb(255, $t.c1[0], $t.c1[1], $t.c1[2]),
      [System.Drawing.Color]::FromArgb(255, $t.c2[0], $t.c2[1], $t.c2[2])
    )
    $g.FillPath($tb, $tp)
    $tb.Dispose(); $tp.Dispose()
  }

  $bgBrush.Dispose(); $bgPath.Dispose(); $g.Dispose()
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  return ,$ms.ToArray()
}

$sizes = @(256, 64, 48, 32, 16)
$frames = @()
foreach ($sz in $sizes) {
  $frames += ,@{ Size = $sz; Bytes = (Render-IconPngBytes $sz) }
}

$icoStream = [System.IO.File]::Create($IcoPath)
$bw = New-Object System.IO.BinaryWriter($icoStream)
$bw.Write([uint16]0)             # Reserved
$bw.Write([uint16]1)             # Type = ICO
$bw.Write([uint16]$frames.Count) # Count
$offset = 6 + (16 * $frames.Count)
foreach ($f in $frames) {
  $dim = if ($f.Size -eq 256) { [byte]0 } else { [byte]$f.Size }
  $bw.Write($dim)
  $bw.Write($dim)
  $bw.Write([byte]0)
  $bw.Write([byte]0)
  $bw.Write([uint16]1)
  $bw.Write([uint16]32)
  $bw.Write([uint32]$f.Bytes.Length)
  $bw.Write([uint32]$offset)
  $offset += $f.Bytes.Length
}
foreach ($f in $frames) {
  $bw.Write($f.Bytes)
}
$bw.Flush(); $bw.Close(); $icoStream.Close()

Write-Host "[3/4] Bundling Node.js x64 runtime + Studio Hub app payload..."
$NodeCmd = Get-Command node -ErrorAction Stop
Copy-Item -LiteralPath $NodeCmd.Source -Destination (Join-Path $StageDir "node.exe")
Copy-Item -LiteralPath (Join-Path $RepoRoot "package.json") -Destination (Join-Path $StageDir "package.json")
Copy-Item -LiteralPath (Join-Path $RepoRoot "LICENSE")      -Destination (Join-Path $StageDir "LICENSE")
Copy-Item -LiteralPath (Join-Path $RepoRoot "server.mjs")   -Destination (Join-Path $StageDir "server.mjs")
Copy-Item -Recurse -LiteralPath (Join-Path $RepoRoot "lib")    -Destination (Join-Path $StageDir "lib")
Copy-Item -Recurse -LiteralPath (Join-Path $RepoRoot "public") -Destination (Join-Path $StageDir "public")

Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory(
  $StageDir,
  $ZipPath,
  [System.IO.Compression.CompressionLevel]::Optimal,
  $false
)

Write-Host "[4/4] Compiling single-file Win32 GUI executable (dist\StudioHub.exe)..."
$CscPath = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $CscPath)) {
  throw "Could not find .NET Framework x64 C# compiler at $CscPath"
}

$LauncherCs = Join-Path $RepoRoot "scripts\StudioHubLauncher.cs"
& $CscPath `
  /nologo `
  /optimize+ `
  /platform:x64 `
  /target:winexe `
  "/win32icon:$IcoPath" `
  "/resource:$ZipPath,StudioHub.Payload.zip" `
  /r:System.dll `
  /r:System.Drawing.dll `
  /r:System.Windows.Forms.dll `
  /r:System.IO.Compression.dll `
  /r:System.IO.Compression.FileSystem.dll `
  "/out:$ExePath" `
  $LauncherCs

if ($LASTEXITCODE -ne 0 -or -not (Test-Path $ExePath)) {
  throw "csc.exe compilation failed with exit code $LASTEXITCODE"
}

Remove-Item -Recurse -Force $BuildDir
$sizeMb = [Math]::Round((Get-Item $ExePath).Length / 1MB, 2)
Write-Host "Built $ExePath ($sizeMb MB)"
