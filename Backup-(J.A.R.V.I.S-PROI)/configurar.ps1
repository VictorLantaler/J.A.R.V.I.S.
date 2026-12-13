$ErrorActionPreference = 'Stop'

function ConvertFrom-SecureInput {
    param(
        [Parameter(Mandatory = $true)]
        [securestring] $Value
    )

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
    param(
        [Parameter(Mandatory = $true)]
        [string] $Prompt
    )

    $secureValue = Read-Host $Prompt -AsSecureString
    if ($secureValue.Length -eq 0) {
        throw 'A chave não pode ficar vazia.'
    }

    $plainValue = ConvertFrom-SecureInput -Value $secureValue
    if ($plainValue.Contains("`n") -or $plainValue.Contains("`r")) {
        throw 'A chave não pode conter quebras de linha.'
    }

    return $plainValue
}

function Protect-LocalFile {
    param(
        [Parameter(Mandatory = $true)]
        [string] $Path
    )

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
    Write-Host '╔══════════════════════════════════════╗'
    Write-Host '║       J.A.R.V.I.S. MULTI-AI SETUP    ║'
    Write-Host '╠══════════════════════════════════════╣'
    Write-Host '║ Configure os motores de inteligência ║'
    Write-Host '╚══════════════════════════════════════╝'
    Write-Host 'As chaves serão digitadas sem aparecer na tela.'
    $values = [ordered]@{
        GEMINI_API_KEY      = Read-RequiredSecret '[1] GOOGLE GEMINI API KEY'
        DEEPSEEK_API_KEY    = Read-RequiredSecret '[2] DEEPSEEK API KEY'
    }
    Write-Host '[3] OLLAMA LOCAL MODEL'
    $ollamaCommand = Get-Command ollama -ErrorAction SilentlyContinue
    if ($ollamaCommand) {
        Write-Host 'Modelos instalados localmente:'
        & $ollamaCommand.Source list
        if ($LASTEXITCODE -ne 0) {
            Write-Warning 'Não foi possível consultar Ollama; confirme que o serviço está ativo.'
        }
    }
    $ollamaModel = (Read-Host 'Nome exato do modelo Ollama instalado').Trim()
    if ([string]::IsNullOrWhiteSpace($ollamaModel)) {
        throw 'O nome do modelo Ollama é obrigatório.'
    }
    $values.OPENAI_API_KEY = Read-RequiredSecret '[4] OPENAI API KEY'
    $values.OLLAMA_MODEL = $ollamaModel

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
                $key = $Matches[1]
                if ($values.Contains($key) -or $key -eq 'META_LLAMA_API_KEY') {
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

    Write-Host 'Configuração guardada localmente em .env; os valores não foram exibidos.'
    if ($backupPath) {
        Write-Host "Cópia de segurança anterior criada em $([System.IO.Path]::GetFileName($backupPath))"
    }
    Write-Host 'A testar as conexões configuradas...'
    node (Join-Path $PSScriptRoot 'scripts/diagnose-apis.js')
    if ($LASTEXITCODE -ne 0) {
        throw 'O processo de diagnóstico terminou com erro.'
    }
}
catch {
    Write-Error "Não foi possível salvar a configuração: $($_.Exception.Message)"
    exit 1
}
