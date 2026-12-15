# Developer-only Windows build. Does not publish or install anything.
[CmdletBinding()]
param([switch]$InstallTauriCli)
$ErrorActionPreference = 'Stop'
$target = 'x86_64-pc-windows-msvc'
Push-Location $PSScriptRoot
try {
    if (Test-Path 'pilot-output') { Remove-Item 'pilot-output' -Recurse -Force }
    if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) { throw 'Rust/Cargo absent. Install Rust MSVC and the Tauri Windows prerequisites first.' }
    function Invoke-Checked([string]$Exe, [string[]]$Arguments) {
        & $Exe @Arguments
        if ($LASTEXITCODE -ne 0) { throw "$Exe failed (exit $LASTEXITCODE): $($Arguments -join ' ')" }
    }
    Invoke-Checked -Exe 'rustc' -Arguments @('--version')
    Invoke-Checked -Exe 'cargo' -Arguments @('--version')
    if ($InstallTauriCli) { Invoke-Checked -Exe 'cargo' -Arguments @('install','tauri-cli','--version','^2.0.0','--locked') }
    Invoke-Checked -Exe 'cargo' -Arguments @('tauri','--version')
    if (-not (Test-Path 'src-tauri/Cargo.lock')) {
        Invoke-Checked -Exe 'cargo' -Arguments @('generate-lockfile','--manifest-path','src-tauri/Cargo.toml')
    }
    Invoke-Checked -Exe 'cargo' -Arguments @('check','--locked','--manifest-path','src-tauri/Cargo.toml','--target',$target)
    Invoke-Checked -Exe 'cargo' -Arguments @('test','--locked','--manifest-path','src-tauri/Cargo.toml','--target',$target)
    $bundle = "src-tauri/target/$target/release/bundle/nsis"
    # Remove stale installers only, so a failed run cannot pass by finding an old EXE.
    if (Test-Path $bundle) { Get-ChildItem -LiteralPath $bundle -Filter '*-setup.exe' -File | Remove-Item -Force }
    $lockBefore = (Get-FileHash 'src-tauri/Cargo.lock' -Algorithm SHA256).Hash
    Invoke-Checked -Exe 'cargo' -Arguments @('tauri','build','--bundles','nsis','--target',$target)
    if ((Get-FileHash 'src-tauri/Cargo.lock' -Algorithm SHA256).Hash -ne $lockBefore) { throw 'Cargo.lock changed after tests; review and rebuild.' }
    $installers = @(Get-ChildItem -LiteralPath $bundle -Filter '*-setup.exe' -File)
    if ($installers.Count -ne 1 -or $installers[0].Length -le 0) { throw 'Expected exactly one newly built NSIS installer.' }
    $out = 'pilot-output'
    New-Item -ItemType Directory -Force $out | Out-Null
    $exe = $installers[0]
    Copy-Item -LiteralPath $exe.FullName -Destination $out -Force
    Copy-Item 'src-tauri/Cargo.lock' -Destination $out -Force
    $hash = (Get-FileHash -LiteralPath $exe.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $($exe.Name)" | Set-Content -Encoding ascii "$out/SHA256SUMS.txt"
    $config = Get-Content 'src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
    $revision = "unavailable"
    if ((Get-Command git -ErrorAction SilentlyContinue) -and (Test-Path "../../.git")) { $revision = git rev-parse HEAD }
    "Version: $($config.version)`nTarget: $target`nInstaller: $($exe.Name)`nSHA256: $hash`nSignature: $((Get-AuthenticodeSignature -FilePath $exe.FullName).Status)`nSource: $revision" | Set-Content "$out/BUILD-INFO.txt"
    Write-Host "Installer generated: $($exe.FullName)"
} finally { Pop-Location }
