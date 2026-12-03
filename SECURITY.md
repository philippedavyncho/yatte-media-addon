# Security policy

## Reporting a vulnerability

Do not publish access tokens, server URLs that contain configuration credentials, or exploit details in a public issue. Contact the maintainers privately through the security reporting feature on the GitHub repository once it is published. Until then, contact the repository owner through a private channel.

## Security boundaries

- The addon's Yatte client only makes bounded HTTPS requests in public mode, pins the validated DNS address, rejects private/reserved ranges and does not follow redirects.
- Personal server credentials are read-only. They are passed by the Stremio SDK in the configured addon URL path and can be captured by external proxy logs; use a dedicated revocable token.
- Video URLs are signed, expire after six hours and do not include the read-only API token.
- TMDB credentials are server-side environment secrets and must never be committed.
- Report additional risks in the security section of the project's private disclosure channel.
