#!/bin/bash
# Installs or updates the Polar Frontier relay. The PC game uploads and runs this file over SSH.
# Manual use, with relay.py next to it:   sudo bash install.sh
# Removal:                                sudo bash install.sh --remove
set -euo pipefail
export LC_ALL=C PATH="$PATH:/usr/sbin:/sbin"

NAME=polar-relay
PORT="${POLAR_PORT:-34719}"
DIR=/opt/$NAME
CONF=/etc/$NAME
ENV_FILE=$CONF/relay.env
UNIT=/etc/systemd/system/$NAME.service
HERE="$(cd "$(dirname "$0")" && pwd)"

step() { echo "STEP $*"; }
fail() { echo "FAIL $*"; exit 1; }

[ "$(id -u)" = 0 ] || fail "Нужны права root (sudo)."
command -v systemctl >/dev/null && [ -d /run/systemd/system ] ||
    fail "На сервере нет systemd. Установите Ubuntu 22.04/24.04 или Debian 12."

if [ "${1:-}" = --remove ]; then
    systemctl disable --now $NAME 2>/dev/null || true
    rm -f "$UNIT" "$DIR/relay.py" "$ENV_FILE"
    rmdir "$DIR" "$CONF" 2>/dev/null || true
    systemctl daemon-reload
    step "Сервер игры удалён. Правило файрвола для TCP $PORT можно убрать вручную."
    exit 0
fi

step "Проверяю Python 3"
if ! command -v python3 >/dev/null; then
    step "Устанавливаю Python 3 (до пары минут)"
    if command -v apt-get >/dev/null; then
        export DEBIAN_FRONTEND=noninteractive
        apt-get -o DPkg::Lock::Timeout=180 update -qq >/dev/null &&
        apt-get -o DPkg::Lock::Timeout=180 install -y -qq python3 >/dev/null ||
            fail "Не удалось установить Python 3 через apt."
    elif command -v dnf >/dev/null; then
        dnf install -y -q python3 >/dev/null || fail "Не удалось установить Python 3 через dnf."
    else
        fail "Нет Python 3, и неизвестен менеджер пакетов."
    fi
fi
PYTHON="$(command -v python3)"
"$PYTHON" -c 'import sys; sys.exit(sys.version_info < (3, 8))' ||
    fail "Нужен Python 3.8 или новее. Установите Ubuntu 22.04/24.04 или Debian 12."

step "Копирую файлы сервера"
install -d -m 755 "$DIR"
install -d -m 700 "$CONF"
install -m 644 "$HERE/relay.py" "$DIR/relay.py"

# Keep the key on updates: friends may already have it.
KEY=""
if [ -f "$ENV_FILE" ]; then KEY="$(sed -n 's/^POLAR_KEY=//p' "$ENV_FILE" | head -n 1)"; fi
[[ "$KEY" =~ ^[0-9a-f]{32}$ ]] || KEY="$("$PYTHON" -c 'import secrets; print(secrets.token_hex(16))')"
(umask 077; printf 'POLAR_KEY=%s\nPOLAR_PORT=%s\n' "$KEY" "$PORT" > "$ENV_FILE")

step "Настраиваю автозапуск"
cat > "$UNIT" <<EOF
[Unit]
Description=Polar Frontier internet relay
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=0

[Service]
ExecStart=$PYTHON -I $DIR/relay.py
EnvironmentFile=$ENV_FILE
Restart=always
RestartSec=3
DynamicUser=yes
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=
LimitNOFILE=4096
MemoryMax=300M

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable $NAME >/dev/null 2>&1
systemctl restart $NAME

ready=""
for _ in 1 2 3 4 5 6 7 8 9 10; do
    sleep 1
    if "$PYTHON" - "$PORT" <<'PY' 2>/dev/null
import socket, sys
with socket.create_connection(("127.0.0.1", int(sys.argv[1])), 2) as s:
    sys.exit(not s.recv(5).startswith(b"PFR1"))
PY
    then ready=1; break; fi
done
if [ -z "$ready" ]; then
    journalctl -u $NAME -n 15 --no-pager >&2 || true
    fail "Служба не запустилась. Возможно, порт TCP $PORT занят другой программой."
fi

# Only add an allow rule. Never enable a firewall here: that could cut off SSH.
UFW="$(ufw status 2>/dev/null || true)"
RULES="$(iptables -S INPUT 2>/dev/null || true)"
if [[ "$UFW" == *"Status: active"* ]]; then
    step "Открываю TCP $PORT в ufw"
    ufw allow "$PORT/tcp" >/dev/null
elif command -v firewall-cmd >/dev/null && firewall-cmd --state >/dev/null 2>&1; then
    step "Открываю TCP $PORT в firewalld"
    firewall-cmd -q --permanent --add-port="$PORT/tcp"
    firewall-cmd -q --add-port="$PORT/tcp"
elif [[ "$RULES" == *"-P INPUT DROP"* || "$RULES" == *"-j REJECT"* || "$RULES" == *"-j DROP"* ]]; then
    step "Открываю TCP $PORT в iptables"
    iptables -C INPUT -p tcp --dport "$PORT" -j ACCEPT 2>/dev/null ||
        iptables -I INPUT 1 -p tcp --dport "$PORT" -j ACCEPT
    if command -v netfilter-persistent >/dev/null; then netfilter-persistent save >/dev/null 2>&1 || true; fi
fi

step "Сервер запущен"
echo "RESULT $PORT $KEY"
