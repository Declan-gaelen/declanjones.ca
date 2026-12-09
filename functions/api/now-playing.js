// Cloudflare Pages Function: GET /api/now-playing
//
// Returns what Declan is playing on Spotify right now, or the last track played,
// as a small JSON object the homepage reads:
//   { playing: true,  title, artist, album, image, url }
//   { playing: false, title, artist, album, image, url, playedAt }
//   { playing: false }                      (nothing in history)
//
// Needs three secrets in the Pages project (Settings → Variables and Secrets):
//   SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, SPOTIFY_REFRESH_TOKEN
// Get the refresh token once with scripts/spotify-token.py.

const CACHE_SECONDS = 30; // one Spotify lookup per 30s per data centre, however many visitors

export async function onRequestGet({ request, env, waitUntil }) {
  const cache = caches.default;
  const cacheKey = new Request(new URL("/api/now-playing", request.url).toString());
  const cached = await cache.match(cacheKey);
  if (cached) return cached;

  let body;
  try {
    body = await nowPlaying(env);
  } catch (err) {
    console.error("now-playing failed:", err.message);
    return json({ error: "unavailable" }, 502, 0);
  }

  const res = json(body, 200, CACHE_SECONDS);
  waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}

async function nowPlaying(env) {
  const token = await accessToken(env);
  const headers = { Authorization: `Bearer ${token}` };

  // 200 = something loaded in the player, 204 = nothing playing
  const now = await fetch("https://api.spotify.com/v1/me/player/currently-playing", { headers });
  if (now.status === 200) {
    const data = await now.json();
    if (data.is_playing && data.item && data.currently_playing_type === "track") {
      return { playing: true, ...track(data.item) };
    }
  } else if (now.status !== 204) {
    throw new Error(`currently-playing returned ${now.status}`);
  }

  // Not playing (or a podcast/ad): fall back to the last track played
  const recent = await fetch("https://api.spotify.com/v1/me/player/recently-played?limit=1", { headers });
  if (!recent.ok) throw new Error(`recently-played returned ${recent.status}`);
  const item = (await recent.json()).items?.[0];
  return item ? { playing: false, playedAt: item.played_at, ...track(item.track) } : { playing: false };
}

// Only the fields the page shows; nothing else about the account leaves this function
function track(t) {
  return {
    title: t.name,
    artist: t.artists.map((a) => a.name).join(", "),
    album: t.album?.name,
    image: t.album?.images?.[0]?.url, // Spotify lists the largest (640px) first: crisp on retina
    url: t.external_urls?.spotify,
  };
}

async function accessToken(env) {
  const { SPOTIFY_CLIENT_ID: id, SPOTIFY_CLIENT_SECRET: secret, SPOTIFY_REFRESH_TOKEN: refresh } = env;
  if (!id || !secret || !refresh) throw new Error("Spotify secrets are not set");

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(`${id}:${secret}`),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: refresh }),
  });
  if (!res.ok) throw new Error(`token refresh returned ${res.status}`);
  return (await res.json()).access_token;
}

function json(body, status, maxAge) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}
