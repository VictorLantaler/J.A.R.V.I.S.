$ErrorActionPreference = 'Stop'

function ConvertFrom-SecureInput {
    param([Parameter(Mandatory = $true)][securestring] $Value)

    $pointer = [IntPtr]::Zero
    try {
        $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Value)
        return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    }
    finally {
        if ($pointer -ne [IntPtr]::Zero) {
            [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
        }
    }
}

function Read-RequiredSecret {
    param([Parameter(Mandatory = $true)][string] $Prompt)

    $secureValue = Read-Host $Prompt -AsSecureString
    if ($secureValue.Length -eq 0) {
        throw 'O valor não pode ficar vazio.'
    }

    $plainValue = ConvertFrom-SecureInput -Value $secureValue
    if ([string]::IsNullOrWhiteSpace($plainValue) -or $plainValue.Contains("`n") -or $plainValue.Contains("`r")) {
        throw 'O valor é inválido.'
    }

    return $plainValue.Trim()
}

function Protect-LocalFile {
    param([Parameter(Mandatory = $true)][string] $Path)

    if ($env:OS -ne 'Windows_NT') {
        return
    }

    $acl = Get-Acl -LiteralPath $Path
    $acl.SetAccessRuleProtection($true, $false)
    foreach ($existingRule in @($acl.Access)) {
        [void]$acl.RemoveAccessRuleSpecific($existingRule)
    }
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $rule = [System.Security.AccessControl.FileSystemAccessRule]::new(
        $identity,
        [System.Security.AccessControl.FileSystemRights]::FullControl,
        [System.Security.AccessControl.AccessControlType]::Allow
    )
    $acl.SetAccessRule($rule)
    Set-Acl -LiteralPath $Path -AclObject $acl
}

try {
    Write-Host 'Configurar voz exclusiva da F.R.I.D.A.Y. (Fish Audio)'
    Write-Host 'Os valores serão digitados sem aparecer no terminal.'
    $values = [ordered]@{
        FRIDAY_FISH_AUDIO_API_KEY = Read-RequiredSecret 'Fish Audio API key da F.R.I.D.A.Y.'
        FRIDAY_FISH_AUDIO_VOICE_ID = Read-RequiredSecret 'Fish Audio Voice ID da F.R.I.D.A.Y.'
    }

    $envPath = Join-Path $PSScriptRoot '.env'
    $backupPath = $null
    if (Test-Path -LiteralPath $envPath -PathType Leaf) {
        $timestamp = Get-Date -Format 'yyyyMMddTHHmmss'
        $backupPath = "$envPath.backup.$timestamp"
        if (Test-Path -LiteralPath $backupPath) {
            $backupPath = "$backupPath.$PID"
        }
        Copy-Item -LiteralPath $envPath -Destination $backupPath
        Protect-LocalFile -Path $backupPath
    }

    $lines = [System.Collections.Generic.List[string]]::new()
    if (Test-Path -LiteralPath $envPath) {
        foreach ($line in [System.IO.File]::ReadAllLines($envPath)) {
            if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=') {
                if ($values.Contains($Matches[1])) {
                    continue
                }
            }
            $lines.Add($line)
        }
    }

    foreach ($key in $values.Keys) {
        $escaped = $values[$key].Replace('\', '\\').Replace('"', '\"')
        $lines.Add("$key=`"$escaped`"")
    }

    $tempPath = "$envPath.$PID.tmp"
    [System.IO.File]::WriteAllText($tempPath, '', [System.Text.UTF8Encoding]::new($false))
    Protect-LocalFile -Path $tempPath
    [System.IO.File]::WriteAllLines($tempPath, $lines, [System.Text.UTF8Encoding]::new($false))
    if (Test-Path -LiteralPath $envPath) {
        Move-Item -LiteralPath $tempPath -Destination $envPath -Force
    }
    else {
        Move-Item -LiteralPath $tempPath -Destination $envPath
    }

    Write-Host 'As credenciais exclusivas da F.R.I.D.A.Y. foram guardadas no .env local.'
    if ($backupPath) {
        Write-Host "Cópia de segurança anterior criada em $([System.IO.Path]::GetFileName($backupPath))"
    }
    Write-Host 'Reinicie o J.A.R.V.I.S. para carregar as alterações. Os valores não foram exibidos.'
}
catch {
    Write-Error "Não foi possível guardar a configuração Fish Audio: $($_.Exception.Message)"
    exit 1
}
