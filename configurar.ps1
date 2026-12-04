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

try {
    Write-Host 'Configuração local do J.A.R.V.I.S.'
    Write-Host 'As chaves serão digitadas sem aparecer na tela.'
    Write-Warning 'O arquivo .env guarda as chaves localmente em texto simples. Não o compartilhe nem o envie ao Git.'

    $provider = (Read-Host 'Provedor da API de IA (por exemplo: OpenAI, Gemini, Anthropic)').Trim()
    if ([string]::IsNullOrWhiteSpace($provider)) {
        throw 'O provedor da API de IA é obrigatório.'
    }

    $values = [ordered]@{
        AI_PROVIDER          = $provider
        AI_API_KEY           = Read-RequiredSecret 'Chave da API de IA'
        FISH_AUDIO_API_KEY   = Read-RequiredSecret 'Chave da API Fish Audio'
        FISH_AUDIO_VOICE_ID  = (Read-Host 'ID da voz Fish Audio').Trim()
    }

    if ([string]::IsNullOrWhiteSpace($values.FISH_AUDIO_VOICE_ID)) {
        throw 'O ID da voz Fish Audio é obrigatório.'
    }

    $envPath = Join-Path $PSScriptRoot '.env'
    $lines = [System.Collections.Generic.List[string]]::new()
    $written = @{}

    if (Test-Path -LiteralPath $envPath) {
        foreach ($line in [System.IO.File]::ReadAllLines($envPath)) {
            if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=') {
                $key = $Matches[1]
                if ($values.Contains($key)) {
                    if (-not $written.ContainsKey($key)) {
                        $lines.Add("$key=$($values[$key])")
                        $written[$key] = $true
                    }
                    continue
                }
            }

            $lines.Add($line)
        }
    }

    foreach ($key in $values.Keys) {
        if (-not $written.ContainsKey($key)) {
            $lines.Add("$key=$($values[$key])")
        }
    }

    [System.IO.File]::WriteAllLines(
        $envPath,
        $lines,
        [System.Text.UTF8Encoding]::new($false)
    )

    Write-Host "Configuração salva em $envPath"
    Write-Host 'Nenhum valor das chaves foi exibido.'
}
catch {
    Write-Error "Não foi possível salvar a configuração: $($_.Exception.Message)"
    exit 1
}
