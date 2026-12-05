"""A fake Anthropic client that records requests and returns a canned parsed result."""

from types import SimpleNamespace


class FakeStream:
    def __init__(self, message):
        self.message = message

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False

    def get_final_message(self):
        return self.message


class FakeClient:
    def __init__(self, parsed, stop_reason="end_turn"):
        self.calls = []
        self.parsed = parsed
        self.stop_reason = stop_reason
        self.beta = SimpleNamespace(messages=SimpleNamespace(stream=self._stream))

    def _stream(self, **kwargs):
        self.calls.append(kwargs)
        return FakeStream(SimpleNamespace(stop_reason=self.stop_reason, parsed_output=self.parsed, stop_details=None))
