"""Groq LLM client wrapper with timeout, bounded retries, and safe error classification."""

from dataclasses import dataclass
import json
import os
import time
from groq import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    AuthenticationError,
    Groq,
    RateLimitError,
)


class GroqClientError(RuntimeError):
    """Safe, credential-free error raised when Groq processing cannot complete."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class GroqConfig:
    enabled: bool
    api_key: str
    model: str
    timeout_seconds: int
    max_retries: int


def load_groq_config() -> GroqConfig:
    enabled = os.environ.get("AI_ENABLED", "true").strip().lower() in (
        "1",
        "true",
        "yes",
        "on",
    )
    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    model = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b").strip() or "openai/gpt-oss-120b"
    timeout_seconds = int(os.environ.get("GROQ_TIMEOUT_SECONDS", "45") or 45)
    max_retries = int(os.environ.get("GROQ_MAX_RETRIES", "2") or 2)
    return GroqConfig(
        enabled=enabled,
        api_key=api_key,
        model=model,
        timeout_seconds=max(5, timeout_seconds),
        max_retries=max(0, min(4, max_retries)),
    )


def _extract_json_payload(raw_text: str) -> dict:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        cleaned = "\n".join(lines).strip()
    data = json.loads(cleaned)
    if not isinstance(data, dict):
        raise ValueError("Expected JSON object from model.")
    return data


class GroqClient:
    """Thin wrapper around the official Groq Python SDK."""

    def __init__(self, config: GroqConfig | None = None):
        self.config = config or load_groq_config()

    def is_available(self) -> bool:
        return self.config.enabled and bool(self.config.api_key)

    def complete_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_completion_tokens: int = 2400,
    ) -> dict:
        if not self.config.enabled:
            raise GroqClientError("ai_disabled", "AI processing is disabled by configuration.")
        if not self.config.api_key:
            raise GroqClientError("missing_api_key", "Groq API key is not configured.")

        # Disable SDK-level automatic retries so application backoff does not multiply requests.
        client = Groq(
            api_key=self.config.api_key,
            timeout=self.config.timeout_seconds,
            max_retries=0,
        )

        last_exc: GroqClientError | None = None
        for attempt in range(self.config.max_retries + 1):
            try:
                response = client.chat.completions.create(
                    model=self.config.model,
                    messages=[
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                    response_format={"type": "json_object"},
                    temperature=0.2,
                    max_completion_tokens=max_completion_tokens,
                )
                content = response.choices[0].message.content if response.choices else None
                if not content or not content.strip():
                    raise GroqClientError("empty_response", "Model returned an empty response.")
                return _extract_json_payload(content)

            except AuthenticationError as exc:
                raise GroqClientError("invalid_api_key", "Groq authentication failed.") from exc

            except RateLimitError as exc:
                last_exc = GroqClientError("rate_limited", "Groq rate limit reached.")
                if attempt < self.config.max_retries:
                    time.sleep(min(4.0, 1.5 * (attempt + 1)))
                    continue
                raise last_exc from exc

            except APITimeoutError as exc:
                last_exc = GroqClientError("timeout", "Groq request timed out.")
                if attempt < self.config.max_retries:
                    time.sleep(1.0 * (attempt + 1))
                    continue
                raise last_exc from exc

            except APIConnectionError as exc:
                last_exc = GroqClientError("connection_error", "Could not connect to Groq.")
                if attempt < self.config.max_retries:
                    time.sleep(1.0 * (attempt + 1))
                    continue
                raise last_exc from exc

            except APIStatusError as exc:
                if exc.status_code >= 500 and attempt < self.config.max_retries:
                    last_exc = GroqClientError("provider_error", f"Groq server error ({exc.status_code}).")
                    time.sleep(1.5 * (attempt + 1))
                    continue
                raise GroqClientError("provider_error", f"Groq request failed ({exc.status_code}).") from exc

            except (json.JSONDecodeError, ValueError) as exc:
                raise GroqClientError("invalid_json", "Model returned malformed JSON.") from exc

        if last_exc is not None:
            raise last_exc
        raise GroqClientError("provider_error", "Groq request failed.")
