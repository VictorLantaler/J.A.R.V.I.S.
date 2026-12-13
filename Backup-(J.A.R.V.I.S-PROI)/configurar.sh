#!/usr/bin/env bash
set -euo pipefail
umask 077

printf '╔══════════════════════════════════════╗\n'
printf '║       J.A.R.V.I.S. MULTI-AI SETUP    ║\n'
printf '╠══════════════════════════════════════╣\n'
printf '║ Configure os motores de inteligência ║\n'
printf '╚══════════════════════════════════════╝\n\n'
read -r -s -p '[1] GOOGLE GEMINI API KEY: ' gemini_api_key
printf '\n'
read -r -s -p '[2] DEEPSEEK API KEY: ' deepseek_api_key
printf '\n'
printf '[3] OLLAMA LOCAL MODEL\n'
if command -v ollama >/dev/null 2>&1; then
    printf 'Modelos instalados localmente:\n'
    ollama list || printf 'Não foi possível consultar Ollama; confirme que o serviço está ativo.\n'
fi
read -r -p 'Nome exato do modelo Ollama instalado: ' ollama_model
read -r -s -p '[4] OPENAI API KEY: ' openai_api_key
printf '\n'

if [[ -z "$gemini_api_key" || -z "$deepseek_api_key" || -z "$ollama_model" || -z "$openai_api_key" ]]; then
    printf 'As três chaves e o nome do modelo Ollama são obrigatórios; nenhuma alteração foi gravada.\n' >&2
    exit 1
fi

quote_env_value() {
    local value=$1
    if [[ "$value" == *$'\n'* || "$value" == *$'\r'* ]]; then
        printf 'Uma chave contém uma quebra de linha inválida.\n' >&2
        exit 1
    fi
    value=${value//\\/\\\\}
    value=${value//\"/\\\"}
    printf '"%s"' "$value"
}

project_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
env_path="$project_dir/.env"
tmp_path=$(mktemp "${env_path}.XXXXXX")
trap 'rm -f "$tmp_path"' EXIT
chmod 600 "$tmp_path"

if [[ -L "$env_path" ]]; then
    printf '.env é um link simbólico; por segurança, não foi alterado.\n' >&2
    exit 1
fi

if [[ -f "$env_path" ]]; then
    backup_path="$env_path.backup.$(date -u +%Y%m%dT%H%M%SZ)"
    if [[ -e "$backup_path" ]]; then
        backup_path="$backup_path.$$"
    fi
    cp -p -- "$env_path" "$backup_path"
    chmod 600 "$backup_path"
    while IFS= read -r line || [[ -n "$line" ]]; do
        if [[ "$line" =~ ^[[:space:]]*(GEMINI_API_KEY|DEEPSEEK_API_KEY|META_LLAMA_API_KEY|OPENAI_API_KEY|OLLAMA_MODEL)[[:space:]]*= ]]; then
            continue
        fi
        printf '%s\n' "$line" >> "$tmp_path"
    done < "$env_path"
fi

{
    printf 'GEMINI_API_KEY=%s\n' "$(quote_env_value "$gemini_api_key")"
    printf 'DEEPSEEK_API_KEY=%s\n' "$(quote_env_value "$deepseek_api_key")"
    printf 'OLLAMA_MODEL=%s\n' "$(quote_env_value "$ollama_model")"
    printf 'OPENAI_API_KEY=%s\n' "$(quote_env_value "$openai_api_key")"
} >> "$tmp_path"

mv "$tmp_path" "$env_path"
trap - EXIT
chmod 600 "$env_path"
printf '\nConfiguração guardada localmente em .env; os valores não foram exibidos.\n'
if [[ -n "${backup_path:-}" ]]; then
    printf 'Cópia de segurança anterior criada em %s\n' "${backup_path##*/}"
fi
printf 'A testar as conexões configuradas...\n\n'
node "$project_dir/scripts/diagnose-apis.js"
