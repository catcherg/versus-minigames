# web/: invite landing site

A static site for invite links (`https://<invite host>/i/<code>`). It has no build step and no tracking.

| File | What it does |
|---|---|
| `index.html` | Landing page: the versus hero, the games and the coin and beta notes. |
| `site.css` | Styles shared by both pages. |
| `fonts/` | Self-hosted Barlow fonts (OFL, licence in `fonts/OFL.txt`), so the site makes no third-party requests. |
| `i/index.html` | Shown for any `/i/<code>` when the app does not open by itself. It has an "Open in Versus" button that uses the `versus://` scheme. |
| `.well-known/apple-app-site-association` | Tells iOS that `/i/*` on this host opens the app (universal links). |
| `_headers`, `_redirects` | Content type for the association file, and the `/i/*` rewrite. |

## What works today

Without a domain, invite links use the `versus://i/<code>` scheme. That works on the iOS simulator and on any phone with the app installed, but the link is not tappable in every messaging app.

## Human steps to turn on real links

These are steps H7 to H10 of `docs/plans/phase-1-accounts-social.md`. None of the values are secret.

1. **Pick the domain** and host this folder on a static host that supports `_headers` and `_redirects` (Cloudflare Pages or Netlify, for example). Use the `web/` folder as the publish directory, with no build command.
2. **Replace `APPLE_TEAM_ID`** in `.well-known/apple-app-site-association` with the team id of the Apple Developer account (10 characters, shown under Membership). Commit it.
3. **Check the file is served correctly:**

   ```bash
   curl -sI https://<invite host>/.well-known/apple-app-site-association
   ```

   Expect `200`, `content-type: application/json`, and no redirect.
4. **Tell the app and the API the host:**
   - App build: set `INVITE_HOST=<invite host>` in the `development` and `preview` profiles' `env` in `apps/mobile/eas.json`, then make a new build (the entitlement is added at build time).
   - API: `pnpm exec supabase secrets set INVITE_BASE_URL=https://<invite host>` on the hosted project.
5. **Test on two phones** (ROADMAP task 1.4): send an invite over iMessage or WhatsApp and check that it ends in a friendship.

Android App Links (`assetlinks.json` and the Android intent filter) are not set up: the team is building for iOS only (Catcher, 2026-11-10).
