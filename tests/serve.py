# Local test server: like `python3 -m http.server`, but with a deep listen queue. The stock server queues only 5
# connections, so with several test workers booting at once a script request could be refused, an add-on would
# silently not load, and the app would not draw (the intermittent "did not draw its first screen" failures).
import http.server, sys
class S(http.server.ThreadingHTTPServer):
    request_queue_size = 256
    daemon_threads = True
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
S(('127.0.0.1', port), H).serve_forever()
