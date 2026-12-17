from auth.jwt_handler import issue_access_token, verify_access_token


def test_valid_token_authenticates():
    token = issue_access_token("user-1", expires_in_minutes=15)
    payload = verify_access_token(token)
    assert payload["sub"] == "user-1"
