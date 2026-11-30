from app import ai


def test_ai_numbers_must_be_spoken():
    assert ai._numbers_ok("दूसरी वाली क्लास में आज इकतीस आए", [31])
    assert not ai._numbers_ok("दूसरी वाली क्लास में आज इकतीस आए", [13])
    assert ai._numbers_ok("साढ़े सात किलो आया", [7.5])


def test_ai_disabled_without_key(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    assert ai.understand("कुछ भी", "teacher", {}) is None
    monkeypatch.setenv("GROQ_API_KEY", "your_groq_key_here")
    assert not ai.enabled()
