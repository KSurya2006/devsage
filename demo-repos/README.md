# DevSage Demo Repositories

These two tiny public-ready FastAPI services share the **same bug family** (comparing a timezone-naive `datetime` with a timezone-aware `datetime`), planted in different codebases so you can demonstrate cross-repository Hindsight memory transfer in DevSage.

## 1. `repo-a-jwt-auth`
- **Planted bug**: `auth/jwt_handler.py` parses a timezone-aware `exp_iso` timestamp and compares it against `datetime.utcnow()` (naive), throwing `TypeError: can't compare offset-naive and offset-aware datetimes` and randomly logging users out of `GET /me`.
- **Demo bug report**:
  > Users are randomly logged out when calling `GET /me`. `verify_access_token` crashes with `TypeError: can't compare offset-naive and offset-aware datetimes`.

## 2. `repo-b-session-guard`
- **Planted bug**: `middleware/session_validator.py` compares a potentially naive ISO `expires_at` timestamp against `current_utc()` (aware), catches `TypeError`, and mistakenly returns `True`, accepting expired sessions!
- **Demo bug report**:
  > Expired sessions with naive ISO timestamps like `2020-01-01T00:00:00` are accepted as active by `is_session_active` in `middleware/session_validator.py`.

## Pushing Both Repos to GitHub (Public)

1. Create two empty **public** repositories on GitHub, e.g.:
   - `devsage-demo-repo-a`
   - `devsage-demo-repo-b`
2. Run the helper script from `c:\DevSage\demo-repos` (PowerShell):
   ```powershell
   .\push_demo_repos.ps1 -GitHubUser "<your-github-username>"
   ```
   Or manually initialize git in each folder, commit, and push to `origin main`.
