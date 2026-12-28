#!/usr/bin/env python3
"""Polar Frontier internet relay. Python 3.8+, standard library only.

Players never connect to each other: everybody opens an outgoing TCP connection to this
server, so neither side needs a public address or port forwarding. The battle itself is
simulated on the room owner's device; the relay only pairs connections and copies bytes.

Handshake (ASCII lines), after which a connection becomes a transparent pipe:
  server -> any     PFR1 <nonce>
  owner  -> server  HOST <hmac>      -> ROOM <code>, then GUEST <ticket> for every guest
  guest  -> server  JOIN <code>      -> OK once the owner has answered
  owner  -> server  LINK <ticket>    -> OK (a separate connection for each guest)
  anyone -> server  CHECK <hmac>     -> OK (used by the installer to test the port and key)
Errors are "ERR <reason>". <hmac> is HMAC-SHA256(server key, nonce) in hex, so the key
itself never crosses the network.
"""
import argparse
import asyncio
import hashlib
import hmac
import os
import secrets
import signal
import sys
import time

ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # No 0/O, 1/I/L lookalikes.
CODE_LENGTH = 6
LINE = 256
HANDSHAKE = 10       # Seconds to send the first line.
ANSWER = 12          # Seconds for the room owner to pick up a guest.
IDLE = 30            # The game sends a heartbeat every 2 seconds.
KEEPALIVE = 5
CHUNK = 32 * 1024
MAX_ROOMS = 100
MAX_PER_IP = 40      # Several players can share one home address.
MAX_CONNECTIONS = 600
MAX_WAITING = 8
FAIL_WINDOW = 60
MAX_FAILS = 20       # Wrong keys or room codes per address per minute.


class Refused(Exception):
    pass


class Room:
    def __init__(self, code, writer):
        self.code = code
        self.writer = writer
        self.waiting = {}


class Relay:
    def __init__(self, key):
        self.key = key.encode()
        self.rooms = {}
        self.tickets = {}
        self.per_ip = {}
        self.total = 0
        self.fails = {}

    def authorized(self, nonce, proof):
        want = hmac.new(self.key, nonce.encode(), hashlib.sha256).hexdigest()
        return hmac.compare_digest(want.encode(), proof.encode())

    def throttled(self, ip):
        now = time.monotonic()
        recent = [t for t in self.fails.get(ip, ()) if now - t < FAIL_WINDOW]
        if recent:
            self.fails[ip] = recent
        else:
            self.fails.pop(ip, None)
        return len(recent) >= MAX_FAILS

    def failed(self, ip, reason):
        if len(self.fails) > 10000:
            self.fails.clear()
        self.fails.setdefault(ip, []).append(time.monotonic())
        raise Refused(reason)

    async def serve(self, reader, writer):
        ip = (writer.get_extra_info("peername") or ("?",))[0]
        if self.total >= MAX_CONNECTIONS or self.per_ip.get(ip, 0) >= MAX_PER_IP:
            writer.close()
            return
        self.total += 1
        self.per_ip[ip] = self.per_ip.get(ip, 0) + 1
        writer.transport.set_write_buffer_limits(high=64 * 1024)
        try:
            await self.greet(ip, reader, writer)
        except Refused as reason:
            await self.say(writer, "ERR %s" % reason, quiet=True)
        except (OSError, asyncio.TimeoutError, asyncio.IncompleteReadError, ValueError):
            pass
        finally:
            self.total -= 1
            left = self.per_ip[ip] - 1
            if left:
                self.per_ip[ip] = left
            else:
                del self.per_ip[ip]
            writer.close()

    @staticmethod
    async def say(writer, text, quiet=False):
        try:
            writer.write((text + "\n").encode())
            await asyncio.wait_for(writer.drain(), HANDSHAKE)
        except (OSError, asyncio.TimeoutError):
            if not quiet:
                raise

    async def greet(self, ip, reader, writer):
        nonce = secrets.token_hex(16)
        await self.say(writer, "PFR1 " + nonce)
        line = await asyncio.wait_for(reader.readline(), HANDSHAKE)
        words = line.decode("ascii").split()
        if not line.endswith(b"\n") or len(words) != 2:
            raise Refused("protocol")
        command, value = words
        if command == "LINK":
            await self.link(value, reader, writer)
            return
        if self.throttled(ip):
            raise Refused("busy")
        if command == "JOIN":
            await self.join(ip, value.upper(), reader, writer)
        elif command in ("HOST", "CHECK"):
            if not self.authorized(nonce, value):
                self.failed(ip, "key")
            if command == "CHECK":
                await self.say(writer, "OK")
            else:
                await self.host(reader, writer)
        else:
            raise Refused("protocol")

    async def host(self, reader, writer):
        if len(self.rooms) >= MAX_ROOMS:
            raise Refused("busy")
        while True:
            code = "".join(secrets.choice(ALPHABET) for _ in range(CODE_LENGTH))
            if code not in self.rooms:
                break
        room = self.rooms[code] = Room(code, writer)
        beat = asyncio.ensure_future(self.keepalive(writer))
        try:
            await self.say(writer, "ROOM " + code)
            # The owner answers every PING. Silence means a lost connection.
            while await asyncio.wait_for(reader.readline(), IDLE):
                pass
        finally:
            beat.cancel()
            del self.rooms[code]
            for ticket, answer in room.waiting.items():
                self.tickets.pop(ticket, None)
                if not answer.done():
                    answer.set_exception(Refused("room"))

    async def keepalive(self, writer):
        try:
            while True:
                await asyncio.sleep(KEEPALIVE)
                await self.say(writer, "PING")
        except (OSError, asyncio.TimeoutError):
            writer.close()

    async def join(self, ip, code, reader, writer):
        room = self.rooms.get(code)
        if room is None:
            self.failed(ip, "room")
        if len(room.waiting) >= MAX_WAITING:
            raise Refused("busy")
        ticket = secrets.token_hex(16)
        answer = asyncio.get_running_loop().create_future()
        room.waiting[ticket] = self.tickets[ticket] = answer
        try:
            await self.say(room.writer, "GUEST " + ticket)
            other_reader, other_writer, done = await asyncio.wait_for(answer, ANSWER)
        except asyncio.TimeoutError:
            raise Refused("silent")
        finally:
            room.waiting.pop(ticket, None)
            self.tickets.pop(ticket, None)
        try:
            await self.say(other_writer, "OK")
            await self.say(writer, "OK")
            await self.splice(reader, writer, other_reader, other_writer)
        finally:
            if not done.done():
                done.set_result(None)

    async def link(self, ticket, reader, writer):
        answer = self.tickets.pop(ticket, None)
        if answer is None or answer.done():
            raise Refused("ticket")
        done = asyncio.get_running_loop().create_future()
        answer.set_result((reader, writer, done))
        await done  # The guest's coroutine owns both sockets from now on.

    @staticmethod
    async def splice(a_reader, a_writer, b_reader, b_writer):
        async def pipe(source, target):
            while True:
                data = await asyncio.wait_for(source.read(CHUNK), IDLE)
                if not data:
                    return
                target.write(data)
                await asyncio.wait_for(target.drain(), IDLE)

        tasks = [asyncio.ensure_future(pipe(a_reader, b_writer)),
                 asyncio.ensure_future(pipe(b_reader, a_writer))]
        try:
            await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)
            # close() still delivers bytes which are already buffered, such as "room is full".
            a_writer.close()
            b_writer.close()


async def main():
    cli = argparse.ArgumentParser(description="Polar Frontier internet relay")
    cli.add_argument("--host", default="0.0.0.0")
    cli.add_argument("--port", type=int, default=int(os.environ.get("POLAR_PORT", "34719")))
    args = cli.parse_args()
    key = os.environ.get("POLAR_KEY", "")
    if len(key) < 16:
        sys.exit("POLAR_KEY must contain at least 16 characters")
    server = await asyncio.start_server(Relay(key).serve, args.host, args.port, limit=LINE)
    print("Relay is listening on TCP %d" % args.port, flush=True)
    stop = asyncio.Event()
    try:
        for sig in (signal.SIGTERM, signal.SIGINT):
            asyncio.get_running_loop().add_signal_handler(sig, stop.set)
    except NotImplementedError:  # Windows, used only in tests.
        pass
    await stop.wait()
    server.close()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
