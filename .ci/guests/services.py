import json
import socketserver
import ssl
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs


def observe(value):
    with open("observations.jsonl", "a") as stream:
        print(json.dumps(value), file=stream, flush=True)


class Mailbox(socketserver.StreamRequestHandler):
    def handle(self):
        self.wfile.write(b"220 mailbox.test ESMTP\r\n")
        recipient = None
        for line in self.rfile:
            command = line.split()[0].upper()
            if command == b"RCPT":
                recipient = line.decode().split("<")[1].split(">")[0]
            elif command == b"DATA":
                self.wfile.write(b"354 Continue\r\n")
                for chunk in self.rfile:
                    if chunk == b".\r\n":
                        observe(["accepted", recipient])
                        break
                else:
                    return
            elif command == b"QUIT":
                self.wfile.write(b"221 Bye\r\n")
                return
            self.wfile.write(b"250 OK\r\n")


server = socketserver.ThreadingTCPServer(("192.0.2.4", 2525), Mailbox)
Path("ready").touch()
server.serve_forever()
