# Security Policy

## Supported Versions

Only the latest commit on the `main` branch of CitePatch is actively maintained and receives security fixes.

## Reporting a Vulnerability

If you discover a security vulnerability in CitePatch, please do not open a public GitHub issue.

1. Use GitHub's private vulnerability reporting via the **Security** tab (`Report a vulnerability`), or contact the maintainer through [tanmaynargas.com/contact](https://tanmaynargas.com/contact).
2. Include a clear description of the issue, reproduction steps, and potential impact.
3. You can expect an initial acknowledgement within 72 hours.

## Security Practices for Self-Hosting

- **API keys:** Store `GEMINI_API_KEY` in `.env` (gitignored) or in your container secret manager. Never commit keys to source control. Keys entered in the UI are kept in browser `sessionStorage` only.
- **No auto-publishing:** CitePatch writes patches to isolated local run directories (`runs/<runId>/`) and never pushes or deploys changes to target websites automatically.
- **URL and path validation:** Crawler and preview/export routes validate URLs, reject `..` path traversal, and block local/tunnel hosts (`localhost`, `127.0.0.1`, `.ngrok`, `.pinggy`) from being forwarded to Gemini URL Context.
- **GCS preview bucket:** If you configure `PREVIEW_GCS_BUCKET`, use a dedicated bucket with no sensitive data, since staged patched HTML files must be publicly readable for Gemini URL Context grading.
