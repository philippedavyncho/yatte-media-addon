# Architecture

Yatte Media consists of two independent projects. `yatte-media-addon` implements the Stremio protocol and public metadata catalogs. `yatte-media-server` manages a user's media, downloads and read-only library/stream API. Each project has its own dependencies, documentation and Git history.

```text
Stremio client --HTTPS/CORS--> Addon --HTTPS--> TMDB metadata API
     |                            |
     |-- signed video URL --------+----------------> Personal Yatte Server
                                  +-- read-only API -> Personal Yatte Server
```

TMDB metadata never implies a playable source. Only items in the user's Yatte library produce streams. The server API contract is documented in this repository at [API-CONTRACT.md](API-CONTRACT.md) and copied into the server repository for standalone use.

## Network boundary

A public addon host cannot reach a server that is available only on a user's private Wi-Fi. Public mode blocks private IPs and requires HTTPS. For a hosted addon, the configured server must have a user-managed HTTPS endpoint reachable by that addon host. The media stream URL must also be reachable by the Stremio playback device.

Private-network mode is intended only for a self-hosted addon running in a network controlled by the user. Stremio requires HTTPS for non-loopback addon URLs; local HTTPS and actual playback must be checked on target clients before claiming support.

## Identifiers and resources

- TMDB items use namespaced IDs `tmdb:movie:<id>` and `tmdb:series:<id>`.
- Server library entries use `yatte:library:<sha256>`; episode IDs use `yatte:video:<sha256>`.
- The `stream` handler returns server streams only for Yatte IDs. A TMDB metadata item by itself has no video source.
- Server configuration is optional; without it, public catalogs remain available.

## Deployment and secrets

The Stremio SDK handles manifest routes, protocol responses, CORS and the installation page. A hosting provider or reverse proxy terminates HTTPS. The user's Yatte read-only token is configured separately from the server's administration token. SDK configuration data can be embedded in an installation URL, so use a scoped, revocable token and protect proxy logs.

## Limitations

TMDB responses are cached in memory for five minutes, up to 250 entries. Network availability, codecs, Android power management and access to the server determine playback behavior. Series grouping currently uses the `SxxEyy` filename convention; unusual names may be classified as movies.
