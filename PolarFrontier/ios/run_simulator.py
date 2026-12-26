#!/usr/bin/env python3
"""Build PolarFrontier with local Xcode, run in Simulator and capture a screenshot."""
import argparse
import datetime
import json
import os
from pathlib import Path
import platform
import plistlib
import re
import shlex
import subprocess
import sys
import time

IOS = Path(__file__).resolve().parent
ROOT = IOS.parent
BUILD = ROOT / "build"


def choose_device(devices, family, selected):
    options = []
    for runtime, entries in devices.items():
        match = re.search(r"\.iOS-(\d+(?:-\d+)*)$", runtime)
        if not match:
            continue
        version = tuple(int(x) for x in match[1].split("-"))
        if version < (16,):
            continue
        for d in entries:
            if not d.get("isAvailable", True):
                continue
            if selected:
                if d["udid"] != selected:
                    continue
            elif family not in d.get("deviceTypeIdentifier", "") and not d["name"].startswith(family):
                continue
            options.append((d["state"] == "Booted", version, d["name"], d["udid"]))
    if not options:
        raise RuntimeError(f"Нет доступного симулятора {selected or family} с iOS 16+. "
                           "В Xcode проверьте Settings → Components и Window → Devices and Simulators.")
    return max(options)


def verify_bundle(app):
    for name in ["Info.plist", "Bridge.js", "web/index.html", "web/engine.js", "web/network.js",
                 "web/main.js", "web/art/zone2x1.webp", "web/art/zone3x4.webp"]:
        if not (app / name).is_file():
            raise RuntimeError(f"В готовом приложении отсутствует {name}. Проверьте Copy Bundle Resources.")
    with (app / "Info.plist").open("rb") as src:
        info = plistlib.load(src)
    if not (app / info["CFBundleExecutable"]).is_file():
        raise RuntimeError("Отсутствует исполняемый файл приложения.")
    return info["CFBundleIdentifier"]


def build_and_run(options, log, output):
    def run(*args, timeout=120):
        cmd = [str(a) for a in args]
        print("+", " ".join(shlex.quote(a) for a in cmd), flush=True)
        print("+", cmd, file=log, flush=True)
        proc = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              text=True, errors="replace", timeout=timeout)
        print(proc.stdout, proc.stderr, file=log, flush=True)
        if proc.returncode:
            print((proc.stdout + proc.stderr)[-3500:], file=sys.stderr)
            raise RuntimeError(f"Не выполнена команда {cmd[0]} (код {proc.returncode}).")
        return proc.stdout.strip()

    if platform.system() != "Darwin":
        raise RuntimeError("Для сборки запустите этот файл на Mac с Xcode.")
    default = Path("/Applications/Xcode.app/Contents/Developer")
    if not os.environ.get("DEVELOPER_DIR") and default.is_dir():
        active = subprocess.run(["xcode-select", "-p"], capture_output=True, text=True)
        if active.returncode or "CommandLineTools" in active.stdout:
            os.environ["DEVELOPER_DIR"] = str(default)
    print(run("xcodebuild", "-version"))
    devices = json.loads(run("xcrun", "simctl", "list", "devices", "available", "--json"))["devices"]
    _, version, name, device = choose_device(devices, "iPad" if options.ipad else "iPhone", options.udid)
    print(name, "iOS", ".".join(map(str,version)))
    derived = BUILD / "DerivedData"
    run("xcodebuild", "-project", IOS / "PolarFrontier.xcodeproj", "-scheme", "PolarFrontier",
        "-configuration", "Debug", "-destination", "platform=iOS Simulator,id=" + device,
        "-derivedDataPath", derived, "build", timeout=900)
    app = derived / "Build/Products/Debug-iphonesimulator/PolarFrontier.app"
    bundle = verify_bundle(app)
    run("xcrun", "simctl", "bootstatus", device, "-b", timeout=300)
    if not options.headless:
        run("open", "-a", "Simulator", "--args", "-CurrentDeviceUDID", device)
    run("xcrun", "simctl", "install", device, app)
    print(run("xcrun", "simctl", "launch", "--terminate-running-process", device, bundle))
    time.sleep(options.wait)
    shot = output / "screen.png"
    run("xcrun", "simctl", "io", device, "screenshot", shot)
    if not shot.is_file() or shot.stat().st_size == 0:
        raise RuntimeError("Снимок симулятора не сохранён.")
    print("Приложение симулятора:", app)
    print("Проверьте на снимке, что видны карта, база и панель управления:", shot)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    select = parser.add_mutually_exclusive_group()
    select.add_argument("--ipad", action="store_true", help="Use an iPad simulator")
    select.add_argument("--udid", help="Use an existing simulator by UDID")
    parser.add_argument("--headless", action="store_true", help="Do not open the Simulator window")
    parser.add_argument("--wait", type=int, default=7, help="Seconds before screenshot")
    args = parser.parse_args()
    if args.wait < 0:
        parser.error("--wait cannot be negative")
    output = BUILD / datetime.datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    output.mkdir(parents=True)
    with (output / "build.log").open("w", encoding="utf-8") as log:
        print("Журнал:", log.name, flush=True)
        try:
            build_and_run(args, log, output)
        except (OSError, RuntimeError, ValueError, KeyError, subprocess.TimeoutExpired) as exc:
            print(exc, file=log)
            print(exc, file=sys.stderr)
            return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
