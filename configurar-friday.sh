#!/usr/bin/env bash
set -euo pipefail
umask 077

printf 'Configurar voz exclusiva da F.R.I.D.A.Y. (Fish Audio)\n'
printf 'Os valores serão digitados sem aparecer no terminal.\n'
read -r -s -p 'Fish Audio API key da F.R.I.D.A.Y.: ' friday_api_key
printf '\n'
read -r -s -p 'Fish Audio Voice ID da F.R.I.D.A.Y.: ' friday_voice_id
printf '\n'

if [[ -z "$friday_api_key" || -z "$friday_voice_id" ]]; then
    printf 'A API key e o Voice ID são obrigatórios; nenhuma alteração foi gravada.\n' >&2
    exit 1
fi

quote_env_value() {
    local value=$1
    if [[ "$value" == *$'\n'* || "$value" == *$'\r'* ]]; then
        printf 'O valor contém uma quebra de linha inválida.\n' >&2
        exit 1
    fi
    value=${value//\\/\\\\}
    value=${value//\"/\\\"}
    printf '"%s"' "$value"
}

project_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
env_path="$project_dir/.env"
if [[ -L "$env_path" ]]; then
    printf '.env é um link simbólico; por segurança, não foi alterado.\n' >&2
    exit 1
fi

tmp_path=$(mktemp "${env_path}.XXXXXX")
trap 'rm -f "$tmp_path"' EXIT
chmod 600 "$tmp_path"

backup_path=
if [[ -f "$env_path" ]]; then
    backup_path="$env_path.backup.$(date -u +%Y%m%dT%H%M%SZ)"
    if [[ -e "$backup_path" ]]; then
        backup_path="$backup_path.$$"
    fi
    cp -p -- "$env_path" "$backup_path"
    chmod 600 "$backup_path"
    while IFS= read -r line || [[ -n "$line" ]]; do
        if [[ "$line" =~ ^[[:space:]]*(FRIDAY_FISH_AUDIO_API_KEY|FRIDAY_FISH_AUDIO_VOICE_ID)[[:space:]]*= ]]; then
            continue
        fi
        printf '%s\n' "$line" >> "$tmp_path"
    done < "$env_path"
fi

{
    printf 'FRIDAY_FISH_AUDIO_API_KEY=%s\n' "$(quote_env_value "$friday_api_key")"
    printf 'FRIDAY_FISH_AUDIO_VOICE_ID=%s\n' "$(quote_env_value "$friday_voice_id")"
} >> "$tmp_path"

mv -- "$tmp_path" "$env_path"
trap - EXIT
chmod 600 "$env_path"
printf '\nCredenciais exclusivas da F.R.I.D.A.Y. guardadas no .env; os valores não foram exibidos.\n'
if [[ -n "$backup_path" ]]; then
    printf 'Cópia de segurança anterior criada em %s\n' "${backup_path##*/}"
fi
printf 'Reinicie npm start para carregar as credenciais.\n'
