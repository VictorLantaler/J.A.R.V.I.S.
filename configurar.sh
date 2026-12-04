#!/usr/bin/env bash
set -euo pipefail
umask 077

read -r -p 'Provedor da API de IA (por exemplo: OpenAI, Gemini, Anthropic): ' ai_provider
if [[ -z "$ai_provider" ]]; then
    printf 'O provedor da API de IA é obrigatório.\n' >&2
    exit 1
fi

read -r -s -p 'Chave da API de IA: ' ai_api_key
printf '\n'
read -r -s -p 'Chave da API Fish Audio: ' fish_audio_api_key
printf '\n'
read -r -p 'ID da voz Fish Audio: ' fish_audio_voice_id
if [[ -z "$ai_api_key" || -z "$fish_audio_api_key" || -z "$fish_audio_voice_id" ]]; then
    printf 'As chaves e o ID da voz são obrigatórios.\n' >&2
    exit 1
fi

quote_env_value() {
    local value=$1
    value=${value//\\/\\\\}
    value=${value//\"/\\\"}
    printf '"%s"' "$value"
}

project_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
env_path="$project_dir/.env"
tmp_path=$(mktemp "${env_path}.XXXXXX")
trap 'rm -f "$tmp_path"' EXIT

if [[ -f "$env_path" ]]; then
    while IFS= read -r line || [[ -n "$line" ]]; do
        if [[ "$line" =~ ^[[:space:]]*(AI_PROVIDER|AI_API_KEY|FISH_AUDIO_API_KEY|FISH_AUDIO_VOICE_ID)[[:space:]]*= ]]; then
            continue
        fi
        printf '%s\n' "$line" >> "$tmp_path"
    done < "$env_path"
fi

{
    printf 'AI_PROVIDER=%s\n' "$(quote_env_value "$ai_provider")"
    printf 'AI_API_KEY=%s\n' "$(quote_env_value "$ai_api_key")"
    printf 'FISH_AUDIO_API_KEY=%s\n' "$(quote_env_value "$fish_audio_api_key")"
    printf 'FISH_AUDIO_VOICE_ID=%s\n' "$(quote_env_value "$fish_audio_voice_id")"
} >> "$tmp_path"

mv "$tmp_path" "$env_path"
trap - EXIT
printf 'Configuração salva em %s/.env\n' "$project_dir"
printf 'Os valores das chaves não foram exibidos. Não compartilhe nem envie o arquivo .env ao GitHub.\n'
