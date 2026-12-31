# Hoang.xyz API

A small Node.js service that fetches QuantumOnyx event logs, decodes each QuantumOnyx `jobId`, and republishes rows through a simple API.

## Routes

- `GET /API/name=mirage`
- `GET /API/name=fullmoon`
- `GET /API/name=kitsune`
- `GET /Admin` — protected admin page (HTTP Basic Auth)
- `GET /Admin/status` — protected service status

Event names are case-insensitive and spaces, `_`, and `-` are ignored. Supported names are listed in the 404 response and in the admin status.

## Run locally

Requires Node.js 20 or newer.

```bash
cp .env.example .env
```

Set a strong `ADMIN_PASSWORD` in `.env`, then:

```bash
npm start
```

Open `http://localhost:3000/API/name=mirage` and `http://localhost:3000/Admin`.

## Deploy

Set the environment variables in the hosting dashboard. Do not commit `.env` or publish the admin password. For a custom domain, point its DNS records to the hosting provider after deployment.

## Important notes

- The decoder is ported from the `fn3`/`fn4` algorithm visible in the supplied QuantumOnyx source.
- Already canonical UUID values are passed through unchanged.
- Only decoded UUIDs are published; malformed or undecodable rows are counted in `rejected`.
- The response parser supports an array response or an event-keyed array / common `data` and `servers` wrappers. If the live upstream uses another shape, update `extractRows()` based on a real response sample.
- No live QuantumOnyx request is made during local tests; upstream availability and the exact live response schema must be verified after deployment.
