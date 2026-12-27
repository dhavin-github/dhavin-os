# Synthetic Windows speech -> ffmpeg -> local Whisper, in memory only.
param([string]$Python = $env:DHAVIN_PYTHON, [switch]$Preview, [switch]$Browser)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$phrase = 'I finished a push workout today and took a walk after lunch.'
$wave = [System.IO.MemoryStream]::new()
$voice = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
    $voice.SetOutputToWaveStream($wave)
    $voice.Speak($phrase)
    $voice.SetOutputToNull()
} finally { $voice.Dispose() }

function Invoke-LocalAudioPipe([string]$Executable, [string]$Arguments, [byte[]]$Bytes) {
    $process = [System.Diagnostics.Process]::new()
    $process.StartInfo.FileName = $Executable
    $process.StartInfo.Arguments = $Arguments
    $process.StartInfo.UseShellExecute = $false
    $process.StartInfo.CreateNoWindow = $true
    $process.StartInfo.RedirectStandardInput = $true
    $process.StartInfo.RedirectStandardOutput = $true
    $process.StartInfo.RedirectStandardError = $true
    $out = [System.IO.MemoryStream]::new()
    try {
        $null = $process.Start()
        $drain = $process.StandardError.BaseStream.CopyToAsync([System.IO.Stream]::Null)
        $read = $process.StandardOutput.BaseStream.CopyToAsync($out)
        $process.StandardInput.BaseStream.Write($Bytes,0,$Bytes.Length)
        $process.StandardInput.Close()
        $peak = 0L
        $timer = [System.Diagnostics.Stopwatch]::StartNew()
        while (-not $process.WaitForExit(50)) {
            if ($timer.Elapsed.TotalSeconds -gt 60) {
                $process.Kill()
                throw 'Synthetic speech check timed out'
            }
            $process.Refresh()
            $peak = [Math]::Max($peak,$process.PeakWorkingSet64)
        }
        $read.Wait()
        $drain.Wait()
        if ($process.ExitCode) { throw "Local audio process failed: $($process.ExitCode)" }
        return @{ Data = $out.ToArray(); PeakMiB = [Math]::Round($peak / 1MB) }
    } finally {
        $process.Dispose()
        $out.Dispose()
    }
}

if ($Browser) {
    if ($Preview) { throw 'Select a single check: -Browser or -Preview.' }
    $audio = [Convert]::ToBase64String($wave.ToArray())
    $wave.Dispose()
    $audio | node (Join-Path $PSScriptRoot '..\scripts\speech-browser.mjs')
    if ($LASTEXITCODE) { throw 'Synthetic browser dictation check failed' }
    return
}

$encoder = (Get-Command ffmpeg.exe -CommandType Application | Select-Object -First 1).Source
$clip = Invoke-LocalAudioPipe $encoder '-nostdin -v error -f wav -i pipe:0 -c:a libopus -b:a 32k -f webm pipe:1' $wave.ToArray()
$wave.Dispose()
$timer = [System.Diagnostics.Stopwatch]::StartNew()
if ($Preview) {
    $origin = 'http://127.0.0.1:4173'
    $result = Invoke-RestMethod -Uri "$origin/__local/speech" -Method Post -Headers @{ Origin=$origin; 'X-Dhavin-Speech'='1' } -ContentType 'audio/webm;codecs=opus' -Body $clip.Data -TimeoutSec 60 -MaximumRedirection 0
} else {
    if (-not [IO.Path]::IsPathRooted($Python)) { throw 'Set DHAVIN_PYTHON to a trusted executable first.' }
    $scriptPath = Join-Path $PSScriptRoot 'transcribe.py'
    $job = Invoke-LocalAudioPipe $Python ('-B -E -P -X utf8 "' + $scriptPath + '"') $clip.Data
    $result = [Text.Encoding]::UTF8.GetString($job.Data) | ConvertFrom-Json
    "Python peak working set: $($job.PeakMiB) MiB"
}
$timer.Stop()
"Clip bytes: $($clip.Data.Length); cold transcription: $($timer.ElapsedMilliseconds) ms"
"Reference: $phrase"
"Transcript: $($result.text)"
if (-not $result.text) { throw 'Expected a nonempty transcript' }
