# Checklist

## www.isready.ai (canonical host)

Verified on 7 December 2026. Cloudflare proxies `www.isready.ai` to the apex and serves a 301 for both HTTP and HTTPS. The redirect keeps the path and query string.

### Restore the Cloudflare configuration

1. Open the Cloudflare dashboard and select the `isready.ai` zone.
2. Go to DNS, then Records, then Add record.
3. Type: CNAME. Name: `www`. Target: `isready.ai`. Proxy status: Proxied. TTL: Auto. Save.
4. In Rules → Redirect Rules, use a single redirect that matches `(http.host eq "www.isready.ai")`.
5. Set the dynamic target to `concat("https://isready.ai", http.request.uri.path)`. Choose 301, turn on Preserve query string, and deploy.

The scanner checks that requests to `www.isready.ai` land on `isready.ai`.

### Re-scan

After `dig +short www.isready.ai` returns Cloudflare addresses and `curl -sI https://www.isready.ai/` shows a 301 to `https://isready.ai/`, run a new scan:

```
npx isreadyai https://isready.ai
```

Or submit `https://isready.ai` on the site. The check fetches `https://www.isready.ai/` during that scan and looks for a redirect whose final host is `isready.ai`.

## Supabase auth email templates

The light and dark auth emails live in `packages/supabase/templates/magic-link.html` and `packages/supabase/templates/email-change.html`. `packages/supabase/config.toml` applies them to the local stack only. The hosted project keeps its own copy of each template, so production keeps sending the old dark-only emails until the new HTML is pasted in.

1. Open the production project in the Supabase dashboard and go to Authentication, then Email Templates.
2. In Magic Link, keep the subject `Your isready.ai sign-in link` and replace the body with the full contents of `packages/supabase/templates/magic-link.html`.
3. In Change Email Address, keep the subject `Confirm your new isready.ai email` and replace the body with the full contents of `packages/supabase/templates/email-change.html`.
4. Save both, then request a magic link and open it once in a light-mode and once in a dark-mode mail client.
