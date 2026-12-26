"""Mixed iOS C++ and Android Java transports, using private TCP sockets.

Run with ANDROID_HOME pointing at SDK 35. Requires C++17 and a JDK.
The optional game layer also needs Python Playwright and Chromium.
This tests the actual platform transports and shared game code on a desktop.
It does not simulate UIKit, WKWebView or iOS local network permissions.
"""
import argparse
from contextlib import ExitStack
from ctypes import CDLL, c_char_p, c_int, c_size_t, c_void_p
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "android" / "tests"))
sys.path.insert(0, str(ROOT / "tests"))
if not os.environ.get("ANDROID_HOME"):
    raise SystemExit("Set ANDROID_HOME to the Android SDK containing platforms/android-35.")
import lan


def build(directory):
    subprocess.run(lan.JAVA + [
        "-encoding", "UTF-8", "-cp", lan.SDK / "platforms/android-35/android.jar",
        "-d", directory, lan.ROOT / "src/ru/polarfrontier/rts/PolarLAN.java",
        lan.ROOT / "tests/LanProcess.java"
    ], check=True)
    mac = sys.platform == "darwin"
    library = directory / ("libPolarLAN.dylib" if mac else "libPolarLAN.so")
    subprocess.run([
        os.getenv("CXX", "c++"), "-std=c++17", "-O2", "-pthread", "-fPIC",
        "-dynamiclib" if mac else "-shared", ROOT / "ios/Transport/PolarLAN.cpp",
        "-o", library
    ], check=True)
    api = CDLL(str(library))
    for name, result, args in [
        ("pf_create", c_void_p, []),
        ("pf_destroy", None, [c_void_p]),
        ("pf_host", None, [c_void_p]),
        ("pf_join", None, [c_void_p, c_char_p]),
        ("pf_lock", None, [c_void_p]),
        ("pf_close", None, [c_void_p]),
        ("pf_send", None, [c_void_p, c_int, c_char_p]),
        ("pf_send_bytes", None, [c_void_p, c_int, c_char_p, c_size_t]),
        ("pf_poll", c_char_p, [c_void_p]),
    ]:
        method = getattr(api, name)
        method.restype = result
        method.argtypes = args
    return api


class IOSDevice(lan.Device):
    """Use the Android test driver's event checks with the iOS C ABI."""

    def __init__(self, api):
        self.events = []
        self.api = api
        self.handle = api.pf_create()
        assert self.handle

    def call(self, command):
        op, _, ip = command.partition(" ")
        if op == "poll":
            return json.loads(self.api.pf_poll(self.handle))
        if op == "join":
            self.api.pf_join(self.handle, ip.encode())
        else:
            assert op in ("host", "lock", "close")
            getattr(self.api, "pf_" + op)(self.handle)
        return []

    def send(self, to, message):
        data = message.encode()
        if b"\0" in data:  # Binary fixture in lan.exercise, never a JSON command.
            self.api.pf_send_bytes(self.handle, to, data, len(data))
        else:
            self.api.pf_send(self.handle, to, data)

    def finish(self):
        self.api.pf_destroy(self.handle)


def game(devices, browser):
    from lan_game import TCPRoom
    import network

    class MixedRoom(TCPRoom):
        def __init__(self, pages, errors):
            network.Room.__init__(self, pages, errors)
            self.devices = devices
            self.ip = self.shots = None

    errors = []
    with ExitStack() as stack:
        pages = []
        for i in range(len(devices)):
            page = network.device(browser, None, errors, i)
            stack.callback(page.context.close)
            network.tap(page, "act-tank")
            pages.append(page)
        room = MixedRoom(pages, errors)
        room.start()
        room.orders()
        if len(pages) == 3:
            room.balance()
            room.expansion()
            room.defeat(0, 1)
            assert pages[0].evaluate("spectating() && !game.s.result")
            room.defeat(1, 2)
            room.finish(2)
        else:
            guest, host = pages[1], pages[0]
            for action in ("pause", "leave", "confirmLeave"):
                network.tap(guest, action)
            room.until(lambda: host.evaluate("modal==='win'"), "guest quit")
            network.tap(host, "returnSolo")
            for page in pages:
                network.check_solo(page)
        assert not errors, errors
        print("OK  mixed game, orders, match result and solo restore")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", choices=("transport", "game"))
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp, ExitStack() as resources:
        directory = Path(temp)
        api = build(directory)

        def run(count, callback):
            for ios_host in (True, False):
                with ExitStack() as stack:
                    devices = []
                    for i in range(count):
                        ios = (i % 2 == 0) == ios_host
                        device = IOSDevice(api) if ios else lan.Device(directory)
                        stack.callback(device.finish)
                        devices.append(device)
                    print(" / ".join("iOS C++" if isinstance(d, IOSDevice) else "Android Java"
                                     for d in devices), "(host first)", flush=True)
                    callback(devices)

        if args.only != "game":
            # Includes two guests, a refused fourth device, heartbeat, reconnect,
            # room lock, late join, 500 KiB frames, and old-protocol rejection.
            run(4, lambda devices: lan.exercise(*devices))
        if args.only != "transport":
            from playwright.sync_api import sync_playwright
            playwright = resources.enter_context(sync_playwright())
            browser = playwright.chromium.launch(
                executable_path=shutil.which("chromium"), headless=True,
                args=["--disable-webgl"])  # Keep multi-device runs cheap on CPU-only hosts.
            resources.callback(browser.close)
            for size in (2, 3):
                run(size, lambda devices: game(devices, browser))


if __name__ == "__main__":
    main()
