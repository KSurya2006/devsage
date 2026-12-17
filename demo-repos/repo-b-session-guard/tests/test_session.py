from middleware.session_validator import is_session_active


def test_expired_naive_session_rejected():
    assert is_session_active("2020-01-01T00:00:00") is False
