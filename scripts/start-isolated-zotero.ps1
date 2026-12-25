# Each Zotero session extracts translators in its own temporary directory.
# Running with a separate profile alone still shares the system temp folder.
function Start-IsolatedZotero {
  param([Parameter(Mandatory)][string]$Root, [switch]$Restart)
  $binary = $env:ZOTERO_PLUGIN_ZOTERO_BIN_PATH
  if (-not $binary) {
    $binary = @('C:\Program Files\Zotero\zotero.exe','C:\Program Files (x86)\Zotero\zotero.exe') |
      Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
  }
  if (!$binary) { throw 'Set ZOTERO_PLUGIN_ZOTERO_BIN_PATH to your Zotero executable.' }
  $prefix = if ($Restart) { 'restart-' } else { '' }
  $profile = Join-Path $Root 'profile'
  $arguments = '-no-remote -profile "' + $profile + '" -ZoteroDebugText'
  $scratch = Join-Path $Root 'scratch'
  New-Item -ItemType Directory -Force -Path $scratch | Out-Null
  $oldTmp, $oldTemp = $env:TMP, $env:TEMP
  try {
    $env:TMP = $scratch
    $env:TEMP = $scratch
    Start-Process -FilePath $binary -ArgumentList $arguments -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $Root ($prefix+'stdout.log')) -RedirectStandardError (Join-Path $Root ($prefix+'stderr.log'))
  } finally {
    $env:TMP = $oldTmp
    $env:TEMP = $oldTemp
  }
}
