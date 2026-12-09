// Cloudflare Pages Function: GET /api/currently
//
// Returns the lines for the homepage's "Currently" sticker, read from Workers KV
// so they can be changed in the Cloudflare dashboard without a commit or redeploy:
//   { items: ["Working on: surviving finals", "Reading: the syllabus"] }
//
// Needs a KV namespace bound to the Pages project as SITE_KV
// (Settings → Bindings → KV namespace), holding a key named "currently":
// one item per line, blank lines ignored.

const CACHE_SECONDS = 60;
const MAX_ITEMS = 8;
const MAX_LENGTH = 200;

export async function onRequestGet({ env }) {
  if (!env.SITE_KV) return json({ error: "SITE_KV is not bound" }, 503, 0);

  let text;
  try {
    text = await env.SITE_KV.get("currently", { cacheTtl: CACHE_SECONDS });
  } catch (err) {
    console.error("currently failed:", err.message);
    return json({ error: "unavailable" }, 502, 0);
  }

  const items = (text ?? "")
    .split("\n")
    .map((line) => line.trim().slice(0, MAX_LENGTH))
    .filter(Boolean)
    .slice(0, MAX_ITEMS);

  return json({ items }, 200, CACHE_SECONDS);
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
