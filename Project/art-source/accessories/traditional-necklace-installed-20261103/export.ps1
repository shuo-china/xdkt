Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$assetDir = $PSScriptRoot
$generatedPath = Join-Path $assetDir 'generated-original.png'
$outputPath = Join-Path $assetDir '传统项链.png'
$source = [System.Drawing.Bitmap]::FromFile($generatedPath)
# Ignore generated alpha=1 background noise when locating the visible contour.
$left = $source.Width
$top = $source.Height
$right = -1
$bottom = -1
for ($y = 0; $y -lt $source.Height; $y++) {
    for ($x = 0; $x -lt $source.Width; $x++) {
        if ($source.GetPixel($x, $y).A -gt 1) {
            $left = [Math]::Min($left, $x)
            $top = [Math]::Min($top, $y)
            $right = [Math]::Max($right, $x)
            $bottom = [Math]::Max($bottom, $y)
        }
    }
}
$result = New-Object System.Drawing.Bitmap 224,176,([System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
$graphics = [System.Drawing.Graphics]::FromImage($result)
$graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
$graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$destination = New-Object System.Drawing.Rectangle 0,0,224,176
$graphics.DrawImage($source, $destination, $left, $top, ($right-$left+1), ($bottom-$top+1), [System.Drawing.GraphicsUnit]::Pixel)
$result.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
$graphics.Dispose()
$result.Dispose()
$source.Dispose()
Write-Output $outputPath
