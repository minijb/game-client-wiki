param([Parameter(Mandatory = $true)][string]$Editor)
$ErrorActionPreference = 'Stop'
$data = Join-Path $Editor 'Data'
$mono = Join-Path $data 'MonoBleedingEdge\bin\mono.exe'
$lib = Join-Path $data 'MonoBleedingEdge\lib\mono\4.5'
$managed = Join-Path $data 'Managed\UnityEngine'
$engine = Join-Path $managed 'UnityEngine.CoreModule.dll'
$source = Join-Path $PSScriptRoot 'PoolPrewarm.cs'
$exe = Join-Path ([IO.Path]::GetTempPath()) ("PoolPrewarm-" + [guid]::NewGuid().ToString('N') + ".exe")
$previous = $env:MONO_PATH
try {
    $env:MONO_PATH = $managed + [IO.Path]::PathSeparator + (Join-Path $data 'Managed')
    $facade = Join-Path $lib 'Facades\netstandard.dll'
    # Mono on Windows may emit a UTF-8 BOM even when the compiler has no output.
    & $mono (Join-Path $lib 'mcs.exe') "-r:$facade" "-r:$engine" "-out:$exe" $source |
        ForEach-Object { $_.TrimStart([char]0xFEFF) } | Where-Object { $_.Length -gt 0 }
    if ($LASTEXITCODE -ne 0) { throw 'Compilation failed' }
    & $mono $exe | ForEach-Object { $_.TrimStart([char]0xFEFF) }
    if ($LASTEXITCODE -ne 0) { throw 'Experiment failed' }
}
finally {
    $env:MONO_PATH = $previous
    if (Test-Path -LiteralPath $exe) { Remove-Item -LiteralPath $exe }
}
