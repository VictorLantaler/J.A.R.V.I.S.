from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import threading
import time
from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen


PROJECT_DIR = Path(__file__).resolve().parent
ENV_FILE = PROJECT_DIR / ".env"
AUDIO_FILE = PROJECT_DIR / "audio" / "resposta.mp3"
REQUEST_TIMEOUT_SECONDS = 60
MAX_SERVICE_ATTEMPTS = 3
SYSTEM_INSTRUCTION = (
    "Você é J.A.R.V.I.S., um assistente pessoal prestativo. "
    "Responda em português brasileiro, com clareza e concisão. "
    "Não afirme que executou ações fora das capacidades disponíveis."
)
AUDIO_PREVIEW_HTML = """<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Voz do J.A.R.V.I.S.</title>
</head>
<body>
  <h1>Resposta de voz do J.A.R.V.I.S.</h1>
  <p>Se o áudio não iniciar automaticamente, pressione o botão de reproduzir.</p>
  <audio controls autoplay src="/audio/resposta.mp3"></audio>
</body>
</html>
""".encode("utf-8")
WEB_APP_HTML = """<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="referrer" content="no-referrer">
  <title>J.A.R.V.I.S.</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: system-ui, sans-serif;
      background: #050608;
      color: #e8e5dc;
    }
    body {
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 16px;
      width: min(100%, 760px);
      min-height: 100vh;
      margin: 0 auto;
      padding: clamp(16px, 4vw, 32px);
      background: #050608;
    }
    header, form, .privacy, .message {
      box-sizing: border-box;
      border: 1px solid #57421b;
      border-radius: 8px;
      padding: 16px;
    }
    header h1 { color: #ffb000; }
    header p { color: #858993; }
    .privacy {
      margin: 0;
      background: #0b0d10;
      color: #858993;
      font-size: .92rem;
    }
    main { display: flex; flex: 1; flex-direction: column; min-width: 0; }
    #messages { display: grid; gap: 12px; margin: 0 0 16px; }
    .message { min-width: 0; background: #0b0d10; }
    .message p { margin: 8px 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .message .speaker { color: #ffc247; font-weight: 700; }
    #chat-form { display: grid; gap: 10px; background: #0b0d10; }
    #chat-form > label { color: #e8e5dc; }
    textarea {
      box-sizing: border-box;
      width: 100%;
      min-width: 0;
      min-height: 110px;
      padding: 12px;
      resize: vertical;
      border: 1px solid #ffb000;
      border-radius: 4px;
      background: #111419;
      color: #e8e5dc;
      font: inherit;
    }
    button {
      border: 1px solid #57421b;
      border-radius: 4px;
      background: #111419;
      color: #e8e5dc;
      font: inherit;
      padding: 9px 14px;
      cursor: pointer;
    }
    button:hover:not(:disabled) { border-color: #ffc247; color: #ffc247; }
    button:focus-visible, textarea:focus-visible {
      outline: 2px solid #ffc247;
      outline-offset: 2px;
    }
    #send { border-color: #ffb000; background: #ffb000; color: #050608; }
    #send:hover:not(:disabled) { background: #ffc247; color: #050608; }
    button:disabled { cursor: wait; opacity: .6; }
    .controls { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
    .controls label { color: #858993; }
    .controls input { accent-color: #ffb000; }
    audio { display: block; width: min(100%, 440px); margin-top: 10px; }
    #status { min-height: 1.5em; color: #858993; }
    @media (max-width: 480px) {
      body { padding: 16px; }
      .controls { gap: 8px; }
      .controls label { flex-basis: 100%; }
    }
  </style>
</head>
<body>
  <header>
    <h1>J.A.R.V.I.S.</h1>
    <p>Converse em português. Use o botão para enviar sua mensagem.</p>
  </header>
  <aside class="privacy" aria-label="Privacidade">
    <strong>Privacidade:</strong> as mensagens são enviadas ao Google Gemini.
    Se a opção de voz estiver ativada, as respostas também são enviadas à Fish Audio.
    O histórico existe somente na memória enquanto este programa está aberto; não é gravado em arquivo.
    Não digite senhas ou informações sensíveis.
  </aside>
  <main>
    <section id="messages" aria-live="polite" aria-label="Conversa"></section>
    <form id="chat-form">
      <label for="message">Sua mensagem</label>
      <textarea id="message" maxlength="4000" required></textarea>
      <div class="controls">
        <button id="send" type="submit">Enviar</button>
        <label><input id="voice" type="checkbox"> Falar respostas (Fish Audio)</label>
        <button id="clear" type="button">Limpar conversa</button>
      </div>
    </form>
    <p id="status" role="status"></p>
  </main>
  <script>
    const form = document.querySelector("#chat-form");
    const input = document.querySelector("#message");
    const messages = document.querySelector("#messages");
    const status = document.querySelector("#status");
    const sendButton = document.querySelector("#send");
    const voiceToggle = document.querySelector("#voice");
    const clearButton = document.querySelector("#clear");

    function addMessage(speaker, text, audioUrl = null) {
      const article = document.createElement("article");
      article.className = "message";
      const title = document.createElement("span");
      title.className = "speaker";
      title.textContent = speaker;
      const body = document.createElement("p");
      body.textContent = text;
      article.append(title, body);
      if (audioUrl) {
        const player = document.createElement("audio");
        player.controls = true;
        player.autoplay = true;
        player.src = audioUrl + "?t=" + Date.now();
        article.append(player);
      }
      messages.append(article);
      article.scrollIntoView({ behavior: "smooth", block: "end" });
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const message = input.value.trim();
      if (!message) return;
      addMessage("Você", message);
      input.value = "";
      sendButton.disabled = true;
      status.textContent = "J.A.R.V.I.S. está pensando...";
      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, voice: voiceToggle.checked })
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Não foi possível enviar a mensagem.");
        addMessage("J.A.R.V.I.S.", result.answer, result.audioUrl);
        status.textContent = result.voiceError || "";
      } catch (error) {
        addMessage("Aviso", error.message);
        status.textContent = "A mensagem não foi concluída.";
      } finally {
        sendButton.disabled = false;
        input.focus();
      }
    });

    clearButton.addEventListener("click", async () => {
      clearButton.disabled = true;
      try {
        const response = await fetch("/api/reset", { method: "POST" });
        if (!response.ok) throw new Error("Não foi possível limpar a conversa.");
        messages.replaceChildren();
        status.textContent = "Conversa limpa da memória desta execução.";
      } catch (error) {
        status.textContent = error.message;
      } finally {
        clearButton.disabled = false;
      }
    });

    fetch("/api/status")
      .then((response) => response.json())
      .then((result) => {
        voiceToggle.disabled = !result.voiceAvailable;
        if (!result.voiceAvailable) voiceToggle.title = "Configure as credenciais Fish Audio no .env.";
      })
      .catch(() => {
        status.textContent = "Não foi possível carregar o estado do assistente.";
      });
  </script>
</body>
</html>
""".encode("utf-8")


class ConfigurationError(Exception):
    """Raised when required local configuration is missing or invalid."""


class ServiceError(Exception):
    """Raised when a configured remote service cannot fulfill a request."""


@dataclass(frozen=True)
class Settings:
    provider: str
    api_key: str
    gemini_model: str
    fish_audio_api_key: str | None
    fish_audio_voice_id: str | None
    fish_audio_model: str


def read_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.is_file():
        return values

    for line_number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        stripped = line.strip()
        if not stripped or stripped.startswith("#"):
            continue

        match = re.fullmatch(r"([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)", stripped)
        if match is None:
            raise ConfigurationError(
                f"Formato inválido no arquivo .env, linha {line_number}."
            )

        key, value = match.groups()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
            if match.group(2).startswith('"'):
                value = re.sub(r'\\(["\\])', r"\1", value)
        values[key] = value

    return values


def load_settings(env_file: Path = ENV_FILE) -> Settings:
    file_values = read_env_file(env_file)

    def get_value(name: str, default: str = "") -> str:
        return os.environ.get(name, file_values.get(name, default)).strip()

    provider = get_value("AI_PROVIDER")
    if provider.lower() not in {"gemini", "google gemini"}:
        if not provider:
            raise ConfigurationError(
                "AI_PROVIDER não está configurado. Execute `bash configurar.sh`."
            )
        raise ConfigurationError(
            "Este protótipo suporta Gemini. Configure AI_PROVIDER como Gemini."
        )

    api_key = get_value("AI_API_KEY")
    if not api_key:
        raise ConfigurationError(
            "AI_API_KEY não está configurada. Execute `bash configurar.sh`."
        )

    fish_api_key = get_value("FISH_AUDIO_API_KEY")
    fish_voice_id = get_value("FISH_AUDIO_VOICE_ID")
    if bool(fish_api_key) != bool(fish_voice_id):
        raise ConfigurationError(
            "Para ativar a voz, configure a chave e o ID da voz Fish Audio."
        )

    return Settings(
        provider=provider,
        api_key=api_key,
        gemini_model=get_value("GEMINI_MODEL", "gemini-4-hydrogen"),
        fish_audio_api_key=fish_api_key or None,
        fish_audio_voice_id=fish_voice_id or None,
        fish_audio_model=get_value("FISH_AUDIO_MODEL", "s3-pro-free"),
    )


def _error_message(response_body: bytes, service: str) -> str:
    try:
        response = json.loads(response_body)
    except (UnicodeDecodeError, json.JSONDecodeError):
        return f"{service} retornou um erro sem detalhes legíveis."

    if isinstance(response, dict):
        error = response.get("error")
        if isinstance(error, dict) and isinstance(error.get("message"), str):
            return error["message"]
        if isinstance(response.get("message"), str):
            return response["message"]
    return f"{service} retornou uma resposta de erro."


def _post_json(
    url: str,
    payload: dict[str, Any],
    headers: dict[str, str],
    service: str,
) -> bytes:
    request = Request(
        url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    for attempt in range(MAX_SERVICE_ATTEMPTS):
        try:
            with urlopen(request, timeout=REQUEST_TIMEOUT_SECONDS) as response:
                return response.read()
        except HTTPError as error:
            response_body = error.read()
            if error.code == 503 and attempt < MAX_SERVICE_ATTEMPTS - 1:
                error.close()
                time.sleep(2**attempt)
                continue
            attempts = (
                f" após {MAX_SERVICE_ATTEMPTS} tentativas"
                if error.code == 503
                else ""
            )
            message = _error_message(response_body, service)
            error.close()
            raise ServiceError(
                f"{service} respondeu HTTP {error.code}{attempts}: {message}"
            ) from error
        except (TimeoutError, URLError) as error:
            raise ServiceError(
                f"Não foi possível conectar ao {service}. Verifique a conexão e tente novamente."
            ) from error

    raise ServiceError(f"{service} não respondeu após {MAX_SERVICE_ATTEMPTS} tentativas.")


class GeminiClient:
    def __init__(self, settings: Settings) -> None:
        self._settings = settings

    def ask(
        self,
        prompt: str,
        history: list[dict[str, Any]],
    ) -> str:
        model = quote(self._settings.gemini_model, safe="")
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model}:generateContent"
        )
        contents = [*history, {"role": "user", "parts": [{"text": prompt}]}]
        payload = {
            "systemInstruction": {"parts": [{"text": SYSTEM_INSTRUCTION}]},
            "contents": contents,
        }
        response_body = _post_json(
            url,
            payload,
            {
                "Content-Type": "application/json",
                "x-goog-api-key": self._settings.api_key,
            },
            "Gemini",
        )

        try:
            response = json.loads(response_body)
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise ServiceError("Gemini retornou uma resposta inválida.") from error

        if not isinstance(response, dict):
            raise ServiceError("Gemini retornou uma resposta inválida.")

        candidates = response.get("candidates")
        if not isinstance(candidates, list) or not candidates:
            feedback = response.get("promptFeedback")
            reason = feedback.get("blockReason") if isinstance(feedback, dict) else None
            detail = f" Motivo informado: {reason}." if reason else ""
            raise ServiceError(f"Gemini não retornou uma resposta.{detail}")

        content = candidates[0].get("content")
        parts = content.get("parts") if isinstance(content, dict) else None
        if not isinstance(parts, list):
            raise ServiceError("Gemini retornou uma resposta sem texto.")

        text = "\n".join(
            part["text"]
            for part in parts
            if isinstance(part, dict) and isinstance(part.get("text"), str)
        ).strip()
        if not text:
            raise ServiceError("Gemini retornou uma resposta sem texto.")
        return text


class FishAudioClient:
    def __init__(self, settings: Settings) -> None:
        if not settings.fish_audio_api_key or not settings.fish_audio_voice_id:
            raise ConfigurationError("As credenciais da Fish Audio não estão completas.")
        self._api_key = settings.fish_audio_api_key
        self._voice_id = settings.fish_audio_voice_id
        self._model = settings.fish_audio_model

    def save_speech(self, text: str, destination: Path = AUDIO_FILE) -> Path:
        audio = _post_json(
            "https://api.fish.audio/v1/tts",
            {
                "text": text,
                "reference_id": self._voice_id,
                "format": "mp3",
            },
            {
                "Authorization": f"Bearer {self._api_key}",
                "Content-Type": "application/json",
                "Accept": "audio/mpeg",
                "model": self._model,
            },
            "Fish Audio",
        )
        if not audio:
            raise ServiceError("Fish Audio retornou um arquivo de áudio vazio.")

        destination.parent.mkdir(parents=True, exist_ok=True)
        temporary_path: str | None = None
        try:
            with tempfile.NamedTemporaryFile(
                dir=destination.parent,
                prefix=".resposta-",
                suffix=".mp3",
                delete=False,
            ) as audio_file:
                temporary_path = audio_file.name
                audio_file.write(audio)
            os.replace(temporary_path, destination)
        except OSError as error:
            if temporary_path is not None:
                Path(temporary_path).unlink(missing_ok=True)
            raise ServiceError("Não foi possível salvar o áudio gerado.") from error
        return destination


class AudioPreviewServer:
    def __init__(self, audio_file: Path, port: int = 8000) -> None:
        audio_path = audio_file.resolve()

        class AudioRequestHandler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                request_path = urlsplit(self.path).path
                if request_path == "/":
                    if not audio_path.is_file():
                        self.send_error(404, "Ainda nao ha audio gerado.")
                        return
                    self._send_response(
                        200,
                        "text/html; charset=utf-8",
                        AUDIO_PREVIEW_HTML,
                    )
                    return

                if request_path == "/audio/resposta.mp3":
                    try:
                        audio = audio_path.read_bytes()
                    except FileNotFoundError:
                        self.send_error(404, "Ainda nao ha audio gerado.")
                        return
                    self._send_response(200, "audio/mpeg", audio)
                    return

                self.send_error(404)

            def do_HEAD(self) -> None:
                request_path = urlsplit(self.path).path
                if request_path == "/audio/resposta.mp3" and audio_path.is_file():
                    self.send_response(200)
                    self.send_header("Content-Type", "audio/mpeg")
                    self.send_header("Content-Length", str(audio_path.stat().st_size))
                    self.send_header("Cache-Control", "no-store")
                    self.end_headers()
                    return
                self.send_error(404)

            def _send_response(self, status: int, content_type: str, body: bytes) -> None:
                self.send_response(status)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, _format: str, *_args: Any) -> None:
                del _format, _args

        try:
            self._server = ThreadingHTTPServer(("0.0.0.0", port), AudioRequestHandler)
        except OSError as error:
            raise ServiceError(
                f"Nao foi possivel abrir a porta {port} para ouvir o audio. "
                "Feche outro processo usando essa porta ou defina JARVIS_AUDIO_PORT."
            ) from error
        self._server.daemon_threads = True
        self.port = self._server.server_address[1]
        self._thread = threading.Thread(target=self._server.serve_forever, daemon=True)

    def start(self) -> None:
        self._thread.start()

    def close(self) -> None:
        self._server.shutdown()
        self._server.server_close()
        self._thread.join(timeout=2)

    def url(self) -> str:
        codespace_name = os.environ.get("CODESPACE_NAME", "").strip()
        forwarding_domain = os.environ.get(
            "GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN", ""
        ).strip()
        if codespace_name and forwarding_domain:
            return f"https://{codespace_name}-{self.port}.{forwarding_domain}/"
        return f"http://127.0.0.1:{self.port}/"


class JarvisWebServer:
    def __init__(
        self,
        gemini: GeminiClient,
        fish_audio: FishAudioClient | None,
        audio_file: Path = AUDIO_FILE,
        port: int = 8000,
    ) -> None:
        audio_path = audio_file.resolve()
        history: list[dict[str, Any]] = []
        history_lock = threading.Lock()

        class JarvisRequestHandler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                request_path = urlsplit(self.path).path
                if request_path == "/":
                    self._send_response(200, "text/html; charset=utf-8", WEB_APP_HTML)
                    return
                if request_path == "/api/status":
                    self._send_json(
                        200,
                        {"voiceAvailable": fish_audio is not None},
                    )
                    return
                if request_path == "/audio/resposta.mp3":
                    try:
                        audio = audio_path.read_bytes()
                    except FileNotFoundError:
                        self.send_error(404, "Ainda nao ha audio gerado.")
                        return
                    self._send_response(200, "audio/mpeg", audio)
                    return
                self.send_error(404)

            def do_POST(self) -> None:
                request_path = urlsplit(self.path).path
                if request_path == "/api/reset":
                    with history_lock:
                        history.clear()
                    self._send_json(200, {"ok": True})
                    return
                if request_path != "/api/chat":
                    self.send_error(404)
                    return
                if self.headers.get_content_type() != "application/json":
                    self._send_json(415, {"error": "Envie a mensagem em formato JSON."})
                    return
                try:
                    content_length = int(self.headers.get("Content-Length", "0"))
                except ValueError:
                    self._send_json(400, {"error": "Tamanho da requisição inválido."})
                    return
                if content_length <= 0 or content_length > 16_384:
                    self._send_json(413, {"error": "A mensagem excede o limite permitido."})
                    return
                try:
                    payload = json.loads(self.rfile.read(content_length))
                except (UnicodeDecodeError, json.JSONDecodeError):
                    self._send_json(400, {"error": "O corpo da mensagem não é um JSON válido."})
                    return
                if not isinstance(payload, dict):
                    self._send_json(400, {"error": "A mensagem enviada é inválida."})
                    return
                message = payload.get("message")
                voice_requested = payload.get("voice", False)
                if not isinstance(message, str) or not message.strip():
                    self._send_json(400, {"error": "Digite uma mensagem antes de enviar."})
                    return
                if len(message) > 4000:
                    self._send_json(413, {"error": "A mensagem deve ter até 4000 caracteres."})
                    return
                if not isinstance(voice_requested, bool):
                    self._send_json(400, {"error": "A opção de voz é inválida."})
                    return
                if voice_requested and fish_audio is None:
                    self._send_json(
                        400,
                        {"error": "A voz não está configurada. Confira as credenciais Fish Audio."},
                    )
                    return

                with history_lock:
                    try:
                        answer = gemini.ask(message.strip(), history)
                    except ServiceError as error:
                        self._send_json(502, {"error": str(error)})
                        return
                    history.extend(
                        [
                            {"role": "user", "parts": [{"text": message.strip()}]},
                            {"role": "model", "parts": [{"text": answer}]},
                        ]
                    )
                    del history[:-20]

                    response: dict[str, str] = {"answer": answer}
                    if voice_requested and fish_audio is not None:
                        try:
                            fish_audio.save_speech(answer, audio_path)
                        except ServiceError as error:
                            response["voiceError"] = (
                                f"A resposta chegou, mas a voz falhou: {error}"
                            )
                        else:
                            response["audioUrl"] = "/audio/resposta.mp3"
                    self._send_json(200, response)

            def _send_json(self, status: int, payload: dict[str, Any]) -> None:
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self._send_response(status, "application/json; charset=utf-8", body)

            def _send_response(self, status: int, content_type: str, body: bytes) -> None:
                self.send_response(status)
                self.send_header("Content-Type", content_type)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.send_header("Referrer-Policy", "no-referrer")
                self.send_header(
                    "Content-Security-Policy",
                    "default-src 'self'; script-src 'unsafe-inline'; "
                    "style-src 'unsafe-inline'; media-src 'self'; connect-src 'self'",
                )
                self.end_headers()
                self.wfile.write(body)

            def log_message(self, _format: str, *_args: Any) -> None:
                del _format, _args

        try:
            host = "0.0.0.0" if os.environ.get("CODESPACES") else "127.0.0.1"
            self._server = ThreadingHTTPServer((host, port), JarvisRequestHandler)
        except OSError as error:
            raise ServiceError(
                f"Não foi possível abrir a porta {port}. "
                "Feche outro processo usando essa porta ou defina JARVIS_PORT."
            ) from error
        self._server.daemon_threads = True
        self.port = self._server.server_address[1]

    def serve_forever(self) -> None:
        self._server.serve_forever()

    def close(self) -> None:
        self._server.shutdown()
        self._server.server_close()

    def url(self) -> str:
        codespace_name = os.environ.get("CODESPACE_NAME", "").strip()
        forwarding_domain = os.environ.get(
            "GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN", ""
        ).strip()
        if codespace_name and forwarding_domain:
            return f"https://{codespace_name}-{self.port}.{forwarding_domain}/"
        return f"http://127.0.0.1:{self.port}/"


def run(settings: Settings) -> int:
    gemini = GeminiClient(settings)
    fish_audio = (
        FishAudioClient(settings)
        if settings.fish_audio_api_key and settings.fish_audio_voice_id
        else None
    )
    history: list[dict[str, Any]] = []
    voice_enabled = fish_audio is not None
    preview_server: AudioPreviewServer | None = None
    if fish_audio is not None:
        try:
            port = int(os.environ.get("JARVIS_AUDIO_PORT", "8000"))
        except ValueError as error:
            raise ConfigurationError("JARVIS_AUDIO_PORT precisa ser um numero.") from error
        preview_server = AudioPreviewServer(AUDIO_FILE, port)
        preview_server.start()

    print("J.A.R.V.I.S. pronto. Digite /sair para encerrar ou /voz para alternar a voz.")
    if not voice_enabled:
        print("Voz desativada: configure as credenciais Fish Audio no arquivo .env.")
    elif preview_server is not None:
        print("O audio sera reproduzido no navegador. Mantenha este terminal aberto.")

    while True:
        try:
            prompt = input("\nVocê: ").strip()
        except EOFError:
            print("\nEncerrando.")
            if preview_server is not None:
                preview_server.close()
            return 0

        if not prompt:
            continue
        if prompt.lower() in {"/sair", "sair", "quit", "exit"}:
            print("J.A.R.V.I.S.: Até logo.")
            if preview_server is not None:
                preview_server.close()
            return 0
        if prompt.lower() == "/voz":
            if fish_audio is None:
                print("J.A.R.V.I.S.: Configure as credenciais Fish Audio para usar a voz.")
            else:
                voice_enabled = not voice_enabled
                state = "ativada" if voice_enabled else "desativada"
                print(f"J.A.R.V.I.S.: Voz {state}.")
            continue

        try:
            answer = gemini.ask(prompt, history)
        except ServiceError as error:
            print(f"J.A.R.V.I.S. (erro): {error}", file=sys.stderr)
            continue

        history.extend(
            [
                {"role": "user", "parts": [{"text": prompt}]},
                {"role": "model", "parts": [{"text": answer}]},
            ]
        )
        del history[:-20]
        print(f"J.A.R.V.I.S.: {answer}")

        if voice_enabled and fish_audio is not None:
            try:
                audio_path = fish_audio.save_speech(answer)
            except ServiceError as error:
                print(f"J.A.R.V.I.S. (voz indisponível): {error}", file=sys.stderr)
            else:
                if preview_server is not None:
                    print(f"Ouça a resposta no navegador: {preview_server.url()}")
                print(f"Arquivo de áudio: {audio_path.relative_to(PROJECT_DIR)}")


def run_web(settings: Settings) -> int:
    gemini = GeminiClient(settings)
    fish_audio = (
        FishAudioClient(settings)
        if settings.fish_audio_api_key and settings.fish_audio_voice_id
        else None
    )
    port_value = os.environ.get(
        "JARVIS_PORT",
        os.environ.get("JARVIS_AUDIO_PORT", "8000"),
    )
    try:
        port = int(port_value)
    except ValueError as error:
        raise ConfigurationError("JARVIS_PORT precisa ser um número.") from error
    if not 1 <= port <= 65535:
        raise ConfigurationError("JARVIS_PORT deve estar entre 1 e 65535.")

    server = JarvisWebServer(gemini, fish_audio, port=port)
    print(f"J.A.R.V.I.S. disponível em: {server.url()}")
    print("Mantenha este terminal aberto. Pressione Ctrl+C para encerrar.")
    if fish_audio is None:
        print("Voz desativada: configure as credenciais Fish Audio no arquivo .env.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nEncerrando o servidor.")
    finally:
        server.close()
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Assistente pessoal J.A.R.V.I.S.")
    parser.add_argument(
        "--cli",
        action="store_true",
        help="inicia a interface de terminal em vez da interface web",
    )
    arguments = parser.parse_args()
    try:
        settings = load_settings()
        return run(settings) if arguments.cli else run_web(settings)
    except ConfigurationError as error:
        print(f"Erro de configuração: {error}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\nEncerrando.")
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
