Add-Type -AssemblyName System.Drawing
$taskRoot = $PSScriptRoot
$sourcePath = Join-Path $taskRoot 'generated-original.png'
$targetPath = Join-Path $taskRoot 'knight-lion-bracelet-thicker-512.png'
$source = [System.Drawing.Bitmap]::new($sourcePath)
$left = $source.Width
$top = $source.Height
$right = -1
$bottom = -1
for ($y = 0; $y -lt $source.Height; $y++) {
    for ($x = 0; $x -lt $source.Width; $x++) {
        $pixel = $source.GetPixel($x, $y)
        if ($pixel.A -le 3) {
            if ($pixel.A -gt 0) { $source.SetPixel($x, $y, [System.Drawing.Color]::Transparent) }
            continue
        }
        if ($pixel.A -le 8) { continue }
        $left = [Math]::Min($left, $x)
        $top = [Math]::Min($top, $y)
        $right = [Math]::Max($right, $x)
        $bottom = [Math]::Max($bottom, $y)
    }
}
if ($right -lt $left) { throw 'Empty alpha silhouette' }
$cropRect = [System.Drawing.Rectangle]::new($left, $top, $right - $left + 1, $bottom - $top + 1)
$cropped = $source.Clone($cropRect, [System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
$ratio = 512.0 / [Math]::Max($cropRect.Width, $cropRect.Height)
$drawWidth = [int][Math]::Round($cropRect.Width * $ratio)
$drawHeight = [int][Math]::Round($cropRect.Height * $ratio)
$offsetX = [int][Math]::Floor((512 - $drawWidth) / 2.0)
$offsetY = [int][Math]::Floor((512 - $drawHeight) / 2.0)
$canvas = [System.Drawing.Bitmap]::new(512, 512, [System.Drawing.Imaging.PixelFormat]::Format32bppPArgb)
$graphics = [System.Drawing.Graphics]::FromImage($canvas)
$graphics.Clear([System.Drawing.Color]::Transparent)
$graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$attributes = [System.Drawing.Imaging.ImageAttributes]::new()
$attributes.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
$destination = [System.Drawing.Rectangle]::new($offsetX, $offsetY, $drawWidth, $drawHeight)
$graphics.DrawImage($cropped, $destination, 0, 0, $cropped.Width, $cropped.Height, [System.Drawing.GraphicsUnit]::Pixel, $attributes)
$canvas.Save($targetPath, [System.Drawing.Imaging.ImageFormat]::Png)
$attributes.Dispose()
$graphics.Dispose()
$canvas.Dispose()
$cropped.Dispose()
$source.Dispose()
[ordered]@{
    source = $sourcePath
    output = $targetPath
    sourceCrop = @($left, $top, $right + 1, $bottom + 1)
    alphaCleanup = 'alpha <= 3 only; crop bounds measured at alpha > 8 to exclude near-transparent halo; no artistic retouch'
    outputSize = @(512, 512)
    proportionalDrawSize = @($drawWidth, $drawHeight)
    offset = @($offsetX, $offsetY)
    sampling = 'System.Drawing premultiplied HighQualityBicubic, TileFlipXY'
    imageGenerationMode = 'built-in image_gen; 1 call total'
    installedToGame = $false
} | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath (Join-Path $taskRoot 'export-receipt.json') -Encoding UTF8
Write-Output $targetPath



