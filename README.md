# declanjones.ca

My personal website: a single playful page with a fact machine, a snack counter, draggable stickers, and a "Last played" line that pulls from Spotify.

Live at **https://declanjones.ca**, hosted on Cloudflare Pages.

## How it's built

- `public/index.html` is the whole site: plain HTML, CSS and JavaScript in one file, with no build step and no framework.
- `functions/api/now-playing.js` is a Cloudflare Pages Function at `/api/now-playing`. It returns my current or last-played Spotify track as JSON, and the "Currently" card reads it. The result is cached for 30 seconds.
- `scripts/spotify-token.py` is a one-time helper that gets a Spotify refresh token for that function. It uses only the Python standard library.
- `wrangler.toml` holds the Cloudflare Pages config. The project is `declanjones`, and it serves `public/`.

Only `public/` and `functions/` are deployed. Nothing else in this repo is served.

## Running it locally

Needs Node.js 18 or newer.

```sh
npm install
cp .dev.vars.example .dev.vars   # fill in the Spotify values (optional)
npm run dev                      # http://localhost:8788
```

Without Spotify values, everything works except the "Last played" line, which keeps its placeholder text.

## Deploying

Every push to `main` deploys automatically through GitHub Actions (`.github/workflows/deploy.yml`). The workflow needs two repository secrets:

- `CLOUDFLARE_API_TOKEN`: a Cloudflare API token with the **Account → Cloudflare Pages → Edit** permission.
- `CLOUDFLARE_ACCOUNT_ID`: the account that owns the `declanjones` Pages project.

To deploy by hand from your machine instead:

```sh
npx wrangler login    # once
npm run deploy
```

## Spotify setup

1. Create an app at https://developer.spotify.com/dashboard with the redirect URI `http://127.0.0.1:8888/callback`.
2. Run `python3 scripts/spotify-token.py` and approve access. It prints a refresh token. The script only asks for `user-read-currently-playing` and `user-read-recently-played`.
3. Add the values locally in `.dev.vars`, and for the live site:

   ```sh
   npx wrangler pages secret put SPOTIFY_CLIENT_ID --project-name declanjones
   npx wrangler pages secret put SPOTIFY_CLIENT_SECRET --project-name declanjones
   npx wrangler pages secret put SPOTIFY_REFRESH_TOKEN --project-name declanjones
   ```

The refresh token expires after the lifetime set in the Spotify app (currently 180 days). When the line stops updating, run step 2 again and replace `SPOTIFY_REFRESH_TOKEN`.

Never commit `.dev.vars`. It's in `.gitignore`.

## Editing content

Everything lives in `public/index.html`:

- **Facts:** the `FACTS` array at the top of the `<script>`.
- **"Currently" items, bio and links:** in the HTML, inside the `.sticker` cards.
- **Colours:** the CSS variables in `:root`.

Hidden extras: click anywhere for emoji bursts, drag the stickers with a mouse, and try the Konami code.
