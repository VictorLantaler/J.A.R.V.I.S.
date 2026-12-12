from __future__ import annotations

import io
import json
import tempfile
import threading
import unittest
from pathlib import Path
from typing import Any
from urllib.error import HTTPError
from unittest.mock import patch
from urllib.request import Request
from urllib.request import urlopen as http_urlopen

import jarvis


def make_response(body: bytes) -> io.BytesIO:
    return io.BytesIO(body)


class SettingsTests(unittest.TestCase):
    def test_reads_quoted_values_and_uses_environment_override(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            env_file = Path(directory) / ".env"
            env_file.write_text(
                'AI_PROVIDER="Gemini"\n'
                'AI_API_KEY="file-key"\n'
                'FISH_AUDIO_API_KEY="fish#key"\n'
                'FISH_AUDIO_VOICE_ID="voice-id"\n',
                encoding="utf-8",
            )
            with patch.dict("os.environ", {"AI_API_KEY": "environment-key"}):
                settings = jarvis.load_settings(env_file)

        self.assertEqual(settings.api_key, "environment-key")
        self.assertEqual(settings.fish_audio_api_key, "fish#key")
        self.assertEqual(settings.gemini_model, "gemini-4-hydrogen")

    def test_rejects_partial_fish_audio_configuration(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            env_file = Path(directory) / ".env"
            env_file.write_text(
                'AI_PROVIDER="Gemini"\nAI_API_KEY="test-key"\n'
                'FISH_AUDIO_API_KEY="fish-key"\n',
                encoding="utf-8",
            )
            with self.assertRaisesRegex(jarvis.ConfigurationError, "chave e o ID"):
                jarvis.load_settings(env_file)


class GeminiTests(unittest.TestCase):
    def test_sends_conversation_and_returns_text(self) -> None:
        settings = jarvis.Settings(
            provider="Gemini",
            api_key="test-key",
            gemini_model="gemini-test",
            fish_audio_api_key=None,
            fish_audio_voice_id=None,
            fish_audio_model="s3-pro-free",
        )
        client = jarvis.GeminiClient(settings)
        response_body = json.dumps(
            {"candidates": [{"content": {"parts": [{"text": "Olá!"}]}}]}
        ).encode()

        with patch("jarvis.urlopen", return_value=make_response(response_body)) as mocked:
            answer = client.ask(
                "Oi",
                [{"role": "user", "parts": [{"text": "Olá"}]}],
            )

        self.assertEqual(answer, "Olá!")
        request = mocked.call_args.args[0]
        self.assertIsInstance(request, Request)
        self.assertEqual(request.get_header("X-goog-api-key"), "test-key")
        payload = json.loads(request.data)
        self.assertEqual(len(payload["contents"]), 2)
        self.assertEqual(payload["contents"][-1]["parts"][0]["text"], "Oi")

    def test_reports_empty_candidate_response(self) -> None:
        settings = jarvis.Settings(
            provider="Gemini",
            api_key="test-key",
            gemini_model="gemini-test",
            fish_audio_api_key=None,
            fish_audio_voice_id=None,
            fish_audio_model="s3-pro-free",
        )
        client = jarvis.GeminiClient(settings)
        response_body = b'{"candidates": []}'
        with patch("jarvis.urlopen", return_value=make_response(response_body)):
            with self.assertRaisesRegex(jarvis.ServiceError, "não retornou"):
                client.ask("Oi", [])


class ServiceRetryTests(unittest.TestCase):
    @staticmethod
    def unavailable_response() -> HTTPError:
        return HTTPError(
            "https://example.test/generate",
            503,
            "Unavailable",
            {},
            io.BytesIO(b'{"error":{"message":"High demand"}}'),
        )

    def test_retries_http_503_and_succeeds(self) -> None:
        success = b'{"ok":true}'
        with (
            patch(
                "jarvis.urlopen",
                side_effect=[
                    self.unavailable_response(),
                    make_response(success),
                ],
            ) as mocked,
            patch("jarvis.time.sleep") as sleep,
        ):
            result = jarvis._post_json(
                "https://example.test/generate",
                {},
                {},
                "Gemini",
            )

        self.assertEqual(result, success)
        self.assertEqual(mocked.call_count, 2)
        sleep.assert_called_once_with(1)

    def test_reports_503_after_bounded_retries(self) -> None:
        with (
            patch(
                "jarvis.urlopen",
                side_effect=[self.unavailable_response() for _ in range(3)],
            ) as mocked,
            patch("jarvis.time.sleep") as sleep,
        ):
            with self.assertRaisesRegex(
                jarvis.ServiceError,
                "HTTP 503 após 3 tentativas: High demand",
            ):
                jarvis._post_json(
                    "https://example.test/generate",
                    {},
                    {},
                    "Gemini",
                )

        self.assertEqual(mocked.call_count, 3)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [1, 2])


class FishAudioTests(unittest.TestCase):
    def test_saves_audio_bytes_to_requested_file(self) -> None:
        settings = jarvis.Settings(
            provider="Gemini",
            api_key="test-key",
            gemini_model="gemini-test",
            fish_audio_api_key="test-fish-key",
            fish_audio_voice_id="test-voice-id",
            fish_audio_model="s3-pro-free",
        )
        client = jarvis.FishAudioClient(settings)
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "audio" / "resposta.mp3"
            with patch("jarvis.urlopen", return_value=make_response(b"fake-mp3")) as mocked:
                result = client.save_speech("Olá", destination)

            self.assertEqual(result, destination)
            self.assertEqual(destination.read_bytes(), b"fake-mp3")
            request = mocked.call_args.args[0]
            self.assertEqual(request.get_header("Authorization"), "Bearer test-fish-key")
            self.assertEqual(json.loads(request.data)["reference_id"], "test-voice-id")


class AudioPreviewTests(unittest.TestCase):
    def test_serves_audio_player_and_only_the_audio_file(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            audio_file = Path(directory) / "resposta.mp3"
            audio_file.write_bytes(b"fake-mp3")
            server = jarvis.AudioPreviewServer(audio_file, port=0)
            server.start()
            with patch.dict(
                "os.environ",
                {
                    "CODESPACE_NAME": "",
                    "GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN": "",
                },
            ):
                base_url = server.url()
            try:
                with http_urlopen(base_url) as response:
                    page = response.read().decode("utf-8")
                    self.assertIn('<audio controls autoplay src="/audio/resposta.mp3">', page)

                with http_urlopen(f"{base_url}audio/resposta.mp3") as response:
                    self.assertEqual(response.headers["Content-Type"], "audio/mpeg")
                    self.assertEqual(response.read(), b"fake-mp3")

                with self.assertRaises(HTTPError) as error:
                    http_urlopen(f"{base_url}secret")
                self.assertEqual(error.exception.code, 404)
                error.exception.close()
            finally:
                server.close()


class WebInterfaceTests(unittest.TestCase):
    def test_chat_voice_privacy_and_reset_use_memory_only_history(self) -> None:
        class FakeGemini(jarvis.GeminiClient):
            def __init__(self) -> None:
                self.histories: list[list[dict[str, Any]]] = []

            def ask(
                self,
                prompt: str,
                history: list[dict[str, Any]],
            ) -> str:
                self.histories.append([*history])
                return f"Resposta: {prompt}"

        class FakeFishAudio(jarvis.FishAudioClient):
            def __init__(self) -> None:
                pass

            def save_speech(
                self,
                text: str,
                destination: Path = jarvis.AUDIO_FILE,
            ) -> Path:
                destination.parent.mkdir(parents=True, exist_ok=True)
                destination.write_bytes(text.encode("utf-8"))
                return destination

        def post_json(url: str, payload: dict[str, object]):
            request = Request(
                url,
                data=json.dumps(payload).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            return http_urlopen(request)

        gemini = FakeGemini()
        with tempfile.TemporaryDirectory() as directory:
            audio_file = Path(directory) / "audio" / "resposta.mp3"
            server = jarvis.JarvisWebServer(
                gemini,
                FakeFishAudio(),
                audio_file=audio_file,
                port=0,
            )
            with patch.dict(
                "os.environ",
                {
                    "CODESPACE_NAME": "",
                    "GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN": "",
                },
            ):
                base_url = server.url()
            server_thread = threading.Thread(
                target=server.serve_forever,
                daemon=True,
            )
            server_thread.start()
            try:
                with http_urlopen(base_url) as response:
                    page = response.read().decode("utf-8")
                    self.assertIn("Privacidade:", page)
                    self.assertIn("não é gravado em arquivo", page)
                    self.assertIn("background: #050608", page)
                    self.assertIn("background: #ffb000", page)
                    self.assertIn("textarea:focus-visible", page)

                with post_json(
                    f"{base_url}api/chat",
                    {"message": "Oi", "voice": True},
                ) as response:
                    result = json.loads(response.read())
                self.assertEqual(result["answer"], "Resposta: Oi")
                self.assertEqual(result["audioUrl"], "/audio/resposta.mp3")
                self.assertEqual(audio_file.read_bytes(), "Resposta: Oi".encode())

                with post_json(
                    f"{base_url}api/chat",
                    {"message": "Como está?", "voice": False},
                ) as response:
                    response.read()
                self.assertEqual(len(gemini.histories[1]), 2)

                with post_json(f"{base_url}api/reset", {}) as response:
                    self.assertEqual(json.loads(response.read()), {"ok": True})
                with post_json(
                    f"{base_url}api/chat",
                    {"message": "Nova conversa", "voice": False},
                ) as response:
                    response.read()
                self.assertEqual(gemini.histories[2], [])
            finally:
                server.close()
                server_thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
