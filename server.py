#!/usr/bin/env python3
"""LaundryLog home server: serves the app and syncs data between phones.
Python standard library only. Listens on 127.0.0.1 (this Mac only); Tailscale Serve exposes it privately over HTTPS."""
import json, os, hmac, secrets, threading, time
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, 'data'); os.makedirs(DATA_DIR, exist_ok=True)
DATA, BAK, PASSF = (os.path.join(DATA_DIR, n) for n in ('laundry.json', 'laundry.bak.json', 'passcode.txt'))
PORT = int(os.environ.get('PORT', '8000'))
if not os.path.exists(PASSF):
    with open(PASSF, 'w') as f: f.write(secrets.token_urlsafe(9))
    os.chmod(PASSF, 0o600)
PASS = open(PASSF).read().strip()
STATIC = {'/': ('index.html', 'text/html; charset=utf-8'), '/index.html': ('index.html', 'text/html; charset=utf-8'),
          '/app.js': ('app.js', 'text/javascript; charset=utf-8'), '/sw.js': ('sw.js', 'text/javascript; charset=utf-8'),
          '/manifest.webmanifest': ('manifest.webmanifest', 'application/manifest+json'),
          '/icon-192.png': ('icon-192.png', 'image/png'), '/icon-512.png': ('icon-512.png', 'image/png'),
          '/apple-touch-icon.png': ('apple-touch-icon.png', 'image/png')}
lock = threading.Lock(); fails = {'n': 0, 'until': 0.0}

def load():
    try:
        with open(DATA) as f: return json.load(f)
    except Exception: return {}

def merge(a, b):
    if not a.get('cats'): base = b
    elif not b.get('cats'): base = a
    else: base = b if b.get('su', 0) > a.get('su', 0) else a
    m = {}
    for h in list(a.get('handovers', [])) + list(b.get('handovers', [])):
        o = m.get(h['id'])
        if o is None or h.get('u', 0) > o.get('u', 0): m[h['id']] = h
    return {'su': max(a.get('su', 0), b.get('su', 0)), 'cur': base.get('cur', '₹'), 'last': a.get('last', ''),
            'cats': base.get('cats', []), 'handovers': list(m.values())}

def valid(d):
    return (isinstance(d, dict) and isinstance(d.get('cats'), list) and isinstance(d.get('handovers'), list)
            and all(isinstance(h, dict) and isinstance(h.get('id'), str) and isinstance(h.get('u', 0), (int, float)) for h in d['handovers']))

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def send(self, code, body, ctype='application/json', extra=None):
        self.send_response(code)
        self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body)))
        self.send_header('X-Content-Type-Options', 'nosniff'); self.send_header('Referrer-Policy', 'no-referrer')
        for k, v in (extra or {}).items(): self.send_header(k, v)
        self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        f = STATIC.get(self.path.split('?')[0])
        if not f: return self.send(404, b'Not found', 'text/plain')
        with open(os.path.join(HERE, f[0]), 'rb') as fh: body = fh.read()
        self.send(200, body, f[1], {'Cache-Control': 'no-cache'})
    def do_POST(self):
        if self.path != '/api/sync': return self.send(404, b'Not found', 'text/plain')
        if time.time() < fails['until']: return self.send(429, b'{"error":"locked"}')
        if not hmac.compare_digest(self.headers.get('X-Pass', '').encode(), PASS.encode()):
            fails['n'] += 1
            if fails['n'] >= 10: fails['until'] = time.time() + 60; fails['n'] = 0
            time.sleep(1); return self.send(401, b'{"error":"bad passcode"}')
        fails['n'] = 0
        try:
            n = int(self.headers.get('Content-Length', '0'))
            if n > 5_000_000: raise ValueError
            d = json.loads(self.rfile.read(n))
            if not valid(d): raise ValueError
        except Exception: return self.send(400, b'{"error":"bad data"}')
        with lock:
            cur = load(); out = merge(cur, d) if cur else merge({}, d)
            if os.path.exists(DATA): os.replace(DATA, BAK)
            with open(DATA + '.tmp', 'w') as f: json.dump(out, f)
            os.replace(DATA + '.tmp', DATA)
        self.send(200, json.dumps(out).encode(), extra={'Cache-Control': 'no-store'})

if __name__ == '__main__':
    print(f'\nLaundryLog server running on http://localhost:{PORT}  (this Mac only)')
    print(f'Household passcode: {PASS}\n(Also saved in data/passcode.txt.) Press Control+C to stop.\n')
    ThreadingHTTPServer(('127.0.0.1', PORT), H).serve_forever()
