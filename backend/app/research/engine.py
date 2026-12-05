from __future__ import annotations

import ipaddress
import socket
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


MAX_RESPONSE_BYTES = 1_000_000
MAX_TEXT_CHARS = 20_000


class ResearchError(Exception):
    pass


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self.in_ignored = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag.lower() in {"script", "style", "noscript"}:
            self.in_ignored = True

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() in {"script", "style", "noscript"}:
            self.in_ignored = False

    def handle_data(self, data: str) -> None:
        if not self.in_ignored:
            text = " ".join(data.split())
            if text:
                self.parts.append(text)


class ResearchEngine:
    def fetch(self, url: str) -> dict[str, object]:
        parsed = urlsplit(url)
        if parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ResearchError("URL deve usar HTTP ou HTTPS.")
        if parsed.username or parsed.password:
            raise ResearchError("URLs com credenciais não são permitidas.")
        if parsed.hostname.lower() in {"localhost", "127.0.0.1", "::1"}:
            raise ResearchError("Hosts privados ou locais não são permitidos.")
        try:
            addresses = socket.getaddrinfo(parsed.hostname, None)
        except socket.gaierror as error:
            raise ResearchError("Não foi possível resolver o domínio informado.") from error
        for address in addresses:
            ip = address[4][0]
            try:
                parsed_ip = ipaddress.ip_address(ip)
            except ValueError:
                continue
            if (
                parsed_ip.is_private
                or parsed_ip.is_loopback
                or parsed_ip.is_link_local
                or parsed_ip.is_reserved
            ):
                raise ResearchError("A URL aponta para uma rede privada ou local.")

        request = Request(url, headers={"User-Agent": "JARVIS-Research/1.0"}, method="GET")
        try:
            with urlopen(request, timeout=10) as response:
                content_type = response.headers.get("Content-Type", "")
                body = response.read(MAX_RESPONSE_BYTES + 1)
        except (HTTPError, URLError, TimeoutError, OSError) as error:
            raise ResearchError("Não foi possível consultar a URL.") from error
        if len(body) > MAX_RESPONSE_BYTES:
            raise ResearchError("A resposta excede o limite de 1 MB.")
        if "text/html" not in content_type.lower():
            raise ResearchError("A fonte não devolveu HTML para extração textual.")
        try:
            html = body.decode("utf-8", errors="replace")
            parser = _TextExtractor()
            parser.feed(html)
            text = "\n".join(parser.parts)
        except Exception as error:
            raise ResearchError("Não foi possível interpretar o conteúdo HTML.") from error
        return {
            "url": url,
            "source": "external",
            "content_type": content_type,
            "text": text[:MAX_TEXT_CHARS],
            "truncated": len(text) > MAX_TEXT_CHARS,
            "untrusted": True,
        }
