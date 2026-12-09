#!/usr/bin/env python3
"""One-time helper: get a Spotify refresh token for the site's /api/now-playing function.

Before running:
  1. Create an app at https://developer.spotify.com/dashboard
  2. In the app's settings, add this exact Redirect URI:  http://127.0.0.1:8888/callback
  3. Copy the app's Client ID and Client Secret.

Run:  python3 scripts/spotify-token.py
It opens your browser, you approve, and it prints the refresh token.
Store that token as a Cloudflare secret; don't commit it or paste it into the page.
Uses only the Python standard library.
"""

import base64
import getpass
import http.server
import json
import os
import secrets
import urllib.parse
import urllib.request
import webbrowser

REDIRECT_URI = "http://127.0.0.1:8888/callback"
SCOPES = "user-read-currently-playing user-read-recently-played"


def main():
    client_id = os.environ.get("SPOTIFY_CLIENT_ID") or input("Spotify Client ID: ").strip()
    client_secret = os.environ.get("SPOTIFY_CLIENT_SECRET") or getpass.getpass("Spotify Client Secret (hidden): ").strip()
    state = secrets.token_urlsafe(16)
    result = {}

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            url = urllib.parse.urlparse(self.path)
            if url.path != "/callback":
                self.send_response(404)
                self.end_headers()
                return
            query = urllib.parse.parse_qs(url.query)
            ok = query.get("state", [None])[0] == state and "code" in query
            result["code"] = query["code"][0] if ok else None
            result["error"] = query.get("error", ["state mismatch"])[0] if not ok else None
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"Done. You can close this tab and go back to the terminal." if ok
                             else b"Something went wrong. Check the terminal.")

        def log_message(self, *args):
            pass

    auth_url = "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode({
        "client_id": client_id,
        "response_type": "code",
        "redirect_uri": REDIRECT_URI,
        "scope": SCOPES,
        "state": state,
    })
    server = http.server.HTTPServer(("127.0.0.1", 8888), Handler)
    print("Opening Spotify in your browser. If it doesn't open, visit:\n" + auth_url + "\n")
    webbrowser.open(auth_url)
    while "code" not in result:
        server.handle_request()
    server.server_close()

    if not result["code"]:
        raise SystemExit(f"Spotify didn't authorize: {result['error']}")

    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode({
            "grant_type": "authorization_code",
            "code": result["code"],
            "redirect_uri": REDIRECT_URI,
        }).encode(),
        headers={
            "Authorization": "Basic " + base64.b64encode(f"{client_id}:{client_secret}".encode()).decode(),
            "Content-Type": "application/x-www-form-urlencoded",
        },
    )
    with urllib.request.urlopen(req) as resp:
        tokens = json.load(resp)

    print("Your refresh token (save it as the SPOTIFY_REFRESH_TOKEN secret):\n")
    print(tokens["refresh_token"])


if __name__ == "__main__":
    main()
