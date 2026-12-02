"""Cria ou reutiliza dois estudantes fictícios por HTTP local."""

import argparse
import json
import os
import secrets
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from setup_env import ROOT

DEMO_EMAILS = ("linguahub-aluno-a@example.org", "linguahub-aluno-b@example.org")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(
        self, req: Request, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> None:
        return None


class LocalApi:
    def __init__(self, base_url: str) -> None:
        parts = urlsplit(base_url)
        if (
            parts.scheme != "http"
            or parts.hostname not in {"127.0.0.1", "localhost", "::1"}
            or parts.username is not None
            or parts.path not in {"", "/"}
            or parts.query
            or parts.fragment
        ):
            raise ValueError(
                "Informe apenas o endereço HTTP de loopback da API de teste."
            )
        self.base_url = base_url.rstrip("/")
        self.opener = build_opener(ProxyHandler({}), NoRedirect())

    def request(
        self,
        method: str,
        path: str,
        expected: int | tuple[int, ...],
        *,
        payload: dict[str, Any] | None = None,
        token: str | None = None,
        idempotency_key: str | None = None,
        timeout: float = 15,
    ) -> tuple[int, Any]:
        headers = {"Accept": "application/json"}
        body = None
        if payload is not None:
            headers["Content-Type"] = "application/json"
            body = json.dumps(payload).encode("utf-8")
        if token is not None:
            headers["Authorization"] = f"Bearer {token}"
        if idempotency_key is not None:
            headers["Idempotency-Key"] = idempotency_key
        req = Request(
            f"{self.base_url}/api{path}", data=body, headers=headers, method=method
        )
        try:
            response = self.opener.open(req, timeout=timeout)
        except HTTPError as error:
            response = error
        with response:
            allowed = (expected,) if isinstance(expected, int) else expected
            if response.code not in allowed:
                request_id = response.headers.get("X-Request-ID", "ausente")
                raise RuntimeError(
                    f"{method} {path}: HTTP {response.code}, esperado {allowed} "
                    f"(request-id={request_id})."
                )
            raw = response.read()
            return response.code, json.loads(raw) if raw else None


@dataclass(frozen=True)
class DemoAccount:
    id: str
    email: str
    token: str


def demo_passwords() -> tuple[str, str]:
    return secrets.token_urlsafe(24), secrets.token_urlsafe(24)


def seed(api: LocalApi, passwords: tuple[str, str]) -> tuple[DemoAccount, DemoAccount]:
    accounts: list[DemoAccount] = []
    for index, (email, password) in enumerate(zip(DEMO_EMAILS, passwords, strict=True)):
        credentials = {"email": email, "password": password}
        api.request("POST", "/auth/register", (201, 409), payload=credentials)
        _, session = api.request("POST", "/auth/login", 200, payload=credentials)
        token = session["access_token"]
        _, profile = api.request("GET", "/me", 200, token=token)
        api.request(
            "POST",
            "/study-languages",
            (201, 409),
            token=token,
            payload={
                "language_code": "de",
                "initial_level": ("A1", "A2")[index],
                "goal": f"Objetivo fictício {index + 1} de estudo",
            },
        )
        accounts.append(DemoAccount(profile["id"], email, token))
    return accounts[0], accounts[1]


def stored_passwords(path: Path) -> tuple[str, str]:
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        descriptor = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        values = json.loads(path.read_text(encoding="utf-8"))
        return str(values[0]), str(values[1])
    passwords = demo_passwords()
    with os.fdopen(descriptor, "w", encoding="utf-8", newline="\n") as output:
        json.dump(passwords, output)
        output.write("\n")
    return passwords


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:8000")
    args = parser.parse_args()
    path = ROOT / ".secrets" / "etapa-02-demo.json"
    api = LocalApi(args.url)
    for account in seed(api, stored_passwords(path)):
        api.request("POST", "/auth/logout", 204, token=account.token)
    print(f"Duas contas fictícias preparadas. Senhas locais em {path}.")


if __name__ == "__main__":
    main()
