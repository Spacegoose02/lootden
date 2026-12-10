# Reverse proxy

To reach LootDen from outside your home, put it behind a reverse proxy with HTTPS rather than
forwarding port 8080. The examples below assume LootDen runs on `192.168.1.10:8080` and gets its
own hostname, `games.example.com`. Serving it under a path such as `example.com/lootden` isn't
supported.

Whatever proxy you use:

- Set `LOOTDEN_PUBLIC_URL` to the address people use (`https://games.example.com`). OIDC sign-in
  and secure cookies need it. See [CONFIGURATION.md](CONFIGURATION.md).
- Don't buffer responses. Live updates (Playing now, the bell, downloads) come over a long-lived
  event stream, and games are large downloads.
- Allow large request bodies. Cover art, DAT files and manuals are uploaded in one request; the
  desktop app sends installed games in 16 MB parts.
- Keep long timeouts, so big downloads and the event stream aren't cut off.

## Caddy

Caddy gets a certificate by itself and streams by default.

```caddyfile
games.example.com {
	reverse_proxy 192.168.1.10:8080
}
```

## nginx

```nginx
server {
    listen 443 ssl;
    http2 on;
    server_name games.example.com;

    ssl_certificate     /etc/letsencrypt/live/games.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/games.example.com/privkey.pem;

    client_max_body_size 0;        # uploads: covers, DATs, manuals, installed games
    proxy_buffering off;           # live updates and big downloads
    proxy_request_buffering off;
    proxy_read_timeout 1h;
    proxy_send_timeout 1h;

    location / {
        proxy_pass http://192.168.1.10:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

## Nginx Proxy Manager (and SWAG on Unraid)

Add a proxy host for `games.example.com` that forwards to `http://192.168.1.10:8080`, request an
SSL certificate and turn on Force SSL. Under Advanced, paste:

```nginx
client_max_body_size 0;
proxy_buffering off;
proxy_request_buffering off;
proxy_read_timeout 1h;
proxy_send_timeout 1h;
```

## Sign-in at the proxy

If your proxy already signs people in (Authelia, Authentik, TinyAuth and other forward-auth
tools), LootDen can trust its headers instead of asking again. Set `LOOTDEN_AUTH_HEADER_USER` and
`LOOTDEN_TRUSTED_PROXIES` to the proxy's address, as described under Sign-in in
[CONFIGURATION.md](CONFIGURATION.md). Only the addresses in `LOOTDEN_TRUSTED_PROXIES` can send
those headers, so nobody on your network can pretend to be someone else.

## Cloudflare Tunnel

A tunnel works too: point it at `http://192.168.1.10:8080`. Cloudflare limits a single upload to
100 MB on the free plan, which is why the desktop app uploads installed games in parts. Large game
downloads through Cloudflare may be against its terms, so consider a direct connection for those.
