from __future__ import annotations

import base64
import binascii
import json
from urllib.parse import quote

from backend.app.config import Settings
from backend.app.services.provider_http import ServiceError, post_json


SUPPORTED_IMAGE_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
}
MAX_IMAGE_BYTES = 10 * 1024 * 1024


class VisionInputError(ServiceError):
    pass


class VisionEngine:
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def analyze(self, prompt: str, mime_type: str, encoded_image: str) -> str:
        prompt = prompt.strip()
        mime_type = mime_type.lower().strip()
        if not prompt:
            raise VisionInputError("Descreva o que pretende analisar na imagem.")
        if mime_type not in SUPPORTED_IMAGE_TYPES:
            raise VisionInputError("Tipo de imagem não suportado.")
        if not self.settings.ai_api_key:
            raise ServiceError("Gemini não está configurado para análise visual.")
        try:
            image = base64.b64decode(encoded_image, validate=True)
        except (binascii.Error, ValueError) as error:
            raise VisionInputError("A imagem não contém dados Base64 válidos.") from error
        if not image:
            raise VisionInputError("A imagem está vazia.")
        if len(image) > MAX_IMAGE_BYTES:
            raise VisionInputError("A imagem excede o limite de 10 MB.")

        model = quote(self.settings.gemini_model, safe="")
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent"
        )
        response = post_json(
            url,
            {
                "contents": [
                    {
                        "role": "user",
                        "parts": [
                            {"text": prompt},
                            {
                                "inline_data": {
                                    "mime_type": mime_type,
                                    "data": encoded_image,
                                }
                            },
                        ],
                    }
                ]
            },
            {
                "Content-Type": "application/json",
                "x-goog-api-key": self.settings.ai_api_key,
            },
            "Gemini Vision",
            secret=self.settings.ai_api_key,
        )
        try:
            data = json.loads(response)
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ServiceError("Gemini Vision retornou uma resposta inválida.") from error
        parts = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [])
            if isinstance(data, dict)
            else []
        )
        answer = "\n".join(
            part["text"]
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ).strip()
        if not answer:
            raise ServiceError("Gemini Vision não retornou uma análise.")
        return answer
