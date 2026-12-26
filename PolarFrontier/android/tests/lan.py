"""Integration test with four JVMs using real TCP sockets on one private interface."""
import base64
import json
import os
import pathlib
import shutil
import socket
import subprocess
import tempfile
import time

ROOT = pathlib.Path(__file__).resolve().parents[1]
SDK = pathlib.Path(os.environ['ANDROID_HOME'])
JAVA = ['javac'] if shutil.which('javac') else ['java', '-m', 'jdk.compiler/com.sun.tools.javac.Main']


class Device:
    def __init__(self, directory):
        self.proc = subprocess.Popen(
            ['java', '-cp', directory, 'ru.polarfrontier.rts.LanProcess'],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding='utf8')
        self.events = []

    def call(self, method):
        self.proc.stdin.write(method + '\n')
        self.proc.stdin.flush()
        return json.loads(self.proc.stdout.readline())

    def event(self, expected, **params):
        deadline = time.monotonic() + 6
        while not self.events:
            self.events.extend(self.call('poll'))
            assert time.monotonic() < deadline, (expected, params)
            time.sleep(.008)
        result = self.events.pop(0)
        assert result['type'] == expected, result
        for key, value in params.items():
            assert result[key] == value, (key, str(result)[:128])
        return result

    def send(self, to, message):
        raw = base64.b64encode(message.encode()).decode()
        self.call(f'send {to} {raw}')

    def finish(self):
        self.proc.stdin.close()
        assert self.proc.wait(timeout=8) == 0


def exercise(host, one, two, third):
    host.call('host')
    ip = host.event('host')['ip']
    for invalid in ('127.0.0.1', 'localhost', '1.1.1.1', '192.168.1.300', '172.32.0.1'):
        third.call('join ' + invalid)
        assert 'IPv4' in third.event('error')['message']
    print('OK  private IPv4 only')
    for seat, guest in enumerate([one, two], 1):
        guest.call('join ' + ip)
        guest.event('joined', id=seat)
        host.event('join', id=seat)
    third.call('join ' + ip)
    assert 'мест' in third.event('error')['message']
    print('OK  three concurrent players, fourth refused')
    value = json.dumps({'msg': 'Флаг "А"\\Б', 'units': [3, 5]}, ensure_ascii=False) + '\n\t\0🚀'
    one.send(0, value)
    host.event('data', id=1, data=value)
    two.send(0, 'move')
    host.event('data', id=2, data='move')
    host.send(1, 'specific')
    one.event('data', id=0, data='specific')
    host.send(-1, 'start')
    one.event('data', id=0, data='start')
    two.event('data', id=0, data='start')
    print('OK  UTF-8, JSON escaping, targeted and broadcast messages')
    for i in range(8):
        frame = f'{i}:' + 'a' * (500 * 1024 - 2)
        host.send(-1, frame)
        time.sleep(.125)
    host.send(-1, 'sync')
    time.sleep(.2)
    for guest in [one, two]:
        guest.event('data', id=0, data=frame)
        guest.event('data', id=0, data='sync')
    print('OK  500 KiB x 8 Hz x 2, newest state retained')
    one.call('close')
    host.event('left', id=1)
    one.call('join ' + ip)
    one.event('joined', id=1)
    host.event('join', id=1)
    two.call('close')
    host.event('left', id=2)
    two.call('join ' + ip)
    two.event('joined', id=2)
    host.call('lock')  # This guest has not appeared in a host poll yet.
    two.event('error')
    assert host.call('poll') == []
    third.call('join ' + ip)
    assert 'начался' in third.event('error')['message']
    print('OK  leave, rejoin, lock, guest racing with the start')
    time.sleep(11)
    host.send(-1, 'alive')
    one.event('data', id=0, data='alive')
    host.call('close')
    one.event('error')
    assert host.call('poll') == []
    print('OK  heartbeat and host disconnect')
    host.call('host')
    assert host.event('host')['ip'] == ip
    with socket.create_connection((ip, 34719), timeout=3) as raw:
        raw.sendall(b'PFR\x05')
        assert raw.recv(1) == b''
        assert host.call('poll') == []
    print('OK  1.5 client rejected without using a slot')
    with socket.create_connection((ip, 34719), timeout=3) as raw:
        raw.sendall(b'PFR\x06')
        assert raw.recv(8, socket.MSG_WAITALL) == b'PFR\x06\x00\x00\x00\x01'
        host.event('join', id=1)
        raw.sendall((1025).to_bytes(4, 'big'))
        host.event('left', id=1)
    third.call('join ' + ip)
    third.event('joined', id=1)
    host.event('join', id=1)
    third.send(0, 'old')
    time.sleep(.08)
    host.call('close')
    assert host.call('poll') == []
    print('OK  room reuse, oversized command, old events cleared')


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(dir=ROOT.parents[1]) as directory:
        subprocess.run(JAVA + ['-encoding', 'UTF-8', '-cp', SDK / 'platforms/android-35/android.jar',
                               '-d', directory, ROOT / 'src/ru/polarfrontier/rts/PolarLAN.java',
                               ROOT / 'tests/LanProcess.java'], check=True)
        devices = [Device(directory) for _ in range(4)]
        try:
            exercise(*devices)
        finally:
            for device in devices:
                device.finish()
