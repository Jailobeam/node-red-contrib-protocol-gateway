param(
  [Parameter(Mandatory)][string]$Zig,
  [Parameter(Mandatory)][string]$BuildDirectory,
  [ValidateSet('x64','arm64')][string]$Arch = 'x64'
)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$source = Join-Path $projectRoot 'vendor/iec60870/source'
$build = (Resolve-Path $BuildDirectory).Path
$target = if ($Arch -eq 'arm64') { 'aarch64-linux-gnu.2.31' } else { 'x86_64-linux-gnu.2.31' }
$compileArgs = @('c++','-shared','-fPIC','-std=c++17','-fexceptions','-DNAPI_CPP_EXCEPTIONS','-DNODE_GYP_MODULE_NAME=addon_iec60870','-target',$target,'-O1','-s',"-ffile-prefix-map=$projectRoot=.","-ffile-prefix-map=$build=build")
foreach ($dir in @("$build/node-v22.14.0/include/node", "$build/node_modules/node-addon-api", "$source/lib/src/inc/api", "$source/lib/src/inc/internal", "$source/lib/src/hal/inc", "$source/lib/src/tls", "$source/src")) {
  $compileArgs += @('-I',$dir)
}
$compileArgs += @(Get-ChildItem (Join-Path $source 'src') -Filter '*.cc' | ForEach-Object FullName)
$output = Join-Path $build "addon-linux-$Arch.node"
$compileArgs += @("$source/lib/build/lib60870_linux_$Arch.a",'-lpthread','-o',$output)
& $Zig @compileArgs
if ($LASTEXITCODE -ne 0) { throw 'Native build failed.' }
Get-FileHash -LiteralPath $output -Algorithm SHA256
