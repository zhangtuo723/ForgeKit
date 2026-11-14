param([switch]$UseExistingMaster)

$ErrorActionPreference = 'Stop'
$projectDir = $PSScriptRoot
$repoDir = [IO.Path]::GetFullPath((Join-Path $projectDir '../..'))
$outputDir = Join-Path $projectDir 'renders'
$audioPath = Join-Path $repoDir 'public/audio/forge-city-music.mp3'
$masterPath = Join-Path $repoDir 'public/videos/forge-city-visual-master.mp4'
$videoPath = Join-Path $outputDir 'forge-city-demo.mp4'
$posterPath = Join-Path $outputDir 'forge-city-demo-poster.webp'
$scratchDir = Join-Path ([IO.Path]::GetTempPath()) ('forge-city-billboard-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Force $outputDir, $scratchDir | Out-Null

function Assert-Exit([string]$operation) {
  if ($LASTEXITCODE -ne 0) { throw "$operation failed with exit code $LASTEXITCODE" }
}

if (-not $UseExistingMaster) {
  & npx --yes hyperframes@0.9.45 check $projectDir
  Assert-Exit 'Composition check'
  $renderPath = Join-Path $scratchDir 'visual-master.mp4'
  & npx --yes hyperframes@0.9.45 render $projectDir --quality high --fps 24 --crf 18 --workers 3 --output $renderPath
  Assert-Exit 'Visual render'
  Copy-Item -LiteralPath $renderPath -Destination $masterPath
}
if (-not (Test-Path -LiteralPath $masterPath)) { throw "Visual master is missing: $masterPath" }
if (-not (Test-Path -LiteralPath $audioPath)) { throw "User soundtrack is missing: $audioPath" }

# Keep every decoded source sample. MP3 metadata includes codec delay/padding;
# its 189.048163s container holds exactly 8,334,900 stereo frames at 44.1kHz,
# or 189.000s of gapless decoded music. FFmpeg respects the source gapless tags.
$duration = (& ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 $audioPath).Trim()
Assert-Exit 'Audio probe'
$temporaryVideo = Join-Path $scratchDir 'web.mp4'
& ffmpeg -hide_banner -loglevel warning -stream_loop -1 -i $masterPath -i $audioPath -map 0:v:0 -map 1:a:0 -t $duration -vf 'scale=960:540:flags=lanczos' -r 24 -c:v libx264 -preset slow -b:v 450k -maxrate 650k -bufsize 1300k -pix_fmt yuv420p -c:a aac -b:a 128k -ar 48000 -movflags +faststart -map_metadata -1 $temporaryVideo -y
Assert-Exit 'Web video export'
& ffmpeg -hide_banner -loglevel error -i $temporaryVideo -f null -
Assert-Exit 'Full decode verification'
Copy-Item -LiteralPath $temporaryVideo -Destination $videoPath
& ffmpeg -hide_banner -loglevel error -i $videoPath -frames:v 1 -c:v libwebp -quality 90 $posterPath -y
Assert-Exit 'Poster export'
& ffprobe -v error -show_entries 'format=duration,size:stream=codec_name,codec_type,width,height,r_frame_rate,pix_fmt,duration,bit_rate' -of json $videoPath
Assert-Exit 'Final probe'
Write-Output "Verified video: $videoPath"
Write-Output "Poster: $posterPath"
Write-Output "Temporary render files: $scratchDir"
