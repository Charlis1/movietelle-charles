# Production authentication

Movietelle uses **Neon Auth** on the Next.js app for staff sign-in and **Bearer JWTs** on the Express API for admin reads and writes. Guest routes stay public.

## Required environment variables

Enable these together for a protected staff deployment:

| Variable                        | Workspace                            | Purpose                                                                                   |
| ------------------------------- | ------------------------------------ | ----------------------------------------------------------------------------------------- |
| `NEON_AUTH_BASE_URL`            | client + server (from `neon deploy`) | Auth service URL for cookies and JWT `iss`/`aud`                                          |
| `NEON_AUTH_COOKIE_SECRET`       | client                               | 32+ character secret for session cookies (`openssl rand -base64 32`)                      |
| `NEXT_PUBLIC_NEON_AUTH_ENABLED` | client                               | `true` — staff middleware, sign-in UI, access-token route                                 |
| `NEON_AUTH_JWKS_URL`            | server (from `neon deploy`)          | JWKS endpoint for API token verification                                                  |
| `ADMIN_AUTH_REQUIRED`           | server                               | `true` — gate `/api/snapshot`, `/api/staff/*`, `/api/admin/*` (lists, CRUD, stay `PATCH`) |
| `CORS_ORIGIN`                   | server                               | Deployed Next.js origin (scheme + host, no trailing slash)                                |

Templates: `client/.env.example`, `server/.env.example`.

### Production API behavior

When `NODE_ENV=production`:

- If `ADMIN_AUTH_REQUIRED` is unset, the API **requires** admin JWTs (same as `ADMIN_AUTH_REQUIRED=true`).
- To run a public admin API in production (non-production only), set `ALLOW_UNAUTHENTICATED_ADMIN_API=true` explicitly.

In development, admin routes stay open unless `ADMIN_AUTH_REQUIRED=true`.

## Trusted domains (Neon Auth)

Auth only redirects to origins on the branch allowlist. Register every app URL before staff use it:

```sh
cd server
neon neon-auth domain list
neon neon-auth domain add https://app.example.com
neon neon-auth domain add https://staging.example.com
```

- Include `https://` and omit a trailing slash.
- Add **each** Vercel/host preview origin you use for staff sign-in.
- Localhost ports are allowed by default on many branches; if sign-in fails locally with `invalid domain`, run `neon neon-auth domain allow-localhost get` and enable if needed.

Docs: [Configure domains](https://neon.com/docs/auth/guides/configure-domains.md)

Social OAuth redirect URIs use `{NEON_AUTH_BASE_URL}/callback/{provider}`; app landing URLs must still be trusted domains.

## Custom SMTP (production email)

Neon Auth sends verification, OTP, magic-link, and password-reset mail. Shared SMTP (`auth@mail.myneon.app`) is fine for development. **Production** requires custom SMTP so your domain sends mail and magic links work reliably.

Follow the Neon Auth production checklist: [Production checklist](https://neon.com/docs/auth/production-checklist.md)

Configure SMTP for the branch in the Neon Console (Auth → Email) or via the Neon API/CLI for your project.

## Deploy checklist

1. `cd server && neon deploy` — refresh `server/.env.local`.
2. Copy `NEON_AUTH_BASE_URL` to `client/.env.local`; set `NEON_AUTH_COOKIE_SECRET` and `NEXT_PUBLIC_NEON_AUTH_ENABLED=true`.
3. Set `ADMIN_AUTH_REQUIRED=true`, `CORS_ORIGIN` to the live client URL, `NODE_ENV=production` on the API host.
4. Register trusted domains for the client origin(s).
5. Configure custom SMTP before relying on email verification or magic links.
6. Smoke test: staff sign-in → `GET /api/snapshot` with Bearer token returns 200; without token returns 401.

## OAuth providers (optional)

Google/GitHub shared credentials are for development. Production social login needs your own OAuth app credentials. See [Setup OAuth](https://neon.com/docs/auth/guides/setup-oauth.md).
