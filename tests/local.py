"""Serve locally only for the duration of the browser checks."""
import sys
import subprocess
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass
with ThreadingHTTPServer(('127.0.0.1',0),Quiet) as server:
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        subprocess.run([sys.executable,sys.argv[1] if len(sys.argv)>1 else 'tests/browser.py','http://127.0.0.1:%d/'%server.server_port],check=True)
    finally:
        server.shutdown()

