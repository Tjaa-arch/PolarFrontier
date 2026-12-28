"""Test server/relay.py over real sockets. Standard library only.

python tests/relay.py                          starts a private copy of the relay
python tests/relay.py --port 34719 --key KEY   tests an installed one on this machine
"""
import argparse
import hashlib
import hmac
import os
from pathlib import Path
import socket
import subprocess
import sys
import time

RELAY = Path(__file__).resolve().parents[1] / "server/relay.py"


class Client:
    def __init__(self, port):
        self.s = socket.create_connection(("127.0.0.1", port), 5)
        self.s.settimeout(20)
        self.nonce = self.line().split()[1]

    def line(self):
        data = b""
        while not data.endswith(b"\n"):
            ch = self.s.recv(1)
            if not ch:
                return ""
            data += ch
        return data.decode().strip()

    def say(self, text):
        self.s.sendall((text + "\n").encode())

    def proof(self, command, key):
        self.say(command + " " + hmac.new(key.encode(), self.nonce.encode(), hashlib.sha256).hexdigest())
        return self.line()

    def read(self, n):
        data = b""
        while len(data) < n:
            part = self.s.recv(n - len(data))
            assert part, "closed after %d of %d" % (len(data), n)
            data += part
        return data


def ask(port, text):
    c = Client(port)
    c.say(text)
    return c.line()


def pair(port, host, code):
    guest = Client(port)
    guest.say("JOIN " + code.lower())
    while True:
        line = host.line()
        if line.startswith("GUEST "):
            break
        assert line == "PING", line
    link = Client(port)
    link.say("LINK " + line.split()[1])
    assert link.line() == guest.line() == "OK"
    return guest, link


def run(port, key):
    assert Client(port).proof("CHECK", key) == "OK"
    assert Client(port).proof("CHECK", "0" * 32) == "ERR key"
    assert Client(port).proof("HOST", "0" * 32) == "ERR key"
    assert ask(port, "JOIN ZZZZZZ") == "ERR room"
    assert ask(port, "LINK " + "0" * 32) == "ERR ticket"
    assert ask(port, "GET / HTTP/1.1") == "ERR protocol"

    host = Client(port)
    code = host.proof("HOST", key).split()[1]
    assert len(code) == 6
    pairs = [pair(port, host, code) for _ in range(3)]
    blob = os.urandom(400000)
    for i, (guest, link) in enumerate(pairs):
        guest.s.sendall(b"hello%d" % i)
        assert link.read(6) == b"hello%d" % i
        link.s.sendall(blob)
        assert guest.read(len(blob)) == blob
    print("Keys, room codes and three independent binary pipes passed.")

    # The last bytes before a close must arrive: "the room is full" depends on it.
    guest, link = pairs[0]
    link.s.sendall(b"bye")
    link.s.close()
    assert guest.read(3) == b"bye" and guest.s.recv(1) == b""

    # A battle outlives the control connection, but the code stops working.
    host.s.close()
    time.sleep(.5)
    assert ask(port, "JOIN " + code) == "ERR room"
    guest, link = pairs[1]
    guest.s.sendall(b"still here")
    assert link.read(10) == b"still here"
    print("Closing, room removal and running battles passed.")

    answers = [ask(port, "JOIN ZZZZZZ") for _ in range(25)]
    assert answers[-1] == "ERR busy", answers
    print("Guessing room codes is throttled.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("--port", type=int)
    cli.add_argument("--key", default="0123456789abcdef" * 2)
    args = cli.parse_args()
    if args.port:
        run(args.port, args.key)
        sys.exit()
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    relay = subprocess.Popen([sys.executable, str(RELAY), "--host", "127.0.0.1", "--port", str(port)],
                             env={**os.environ, "POLAR_KEY": args.key})
    try:
        for _ in range(50):
            try:
                socket.create_connection(("127.0.0.1", port), 1).close()
                break
            except OSError:
                time.sleep(.1)
        run(port, args.key)
    finally:
        relay.kill()
