#!/usr/bin/env python3
"""Read-only FaceID host inventory. Never prints configuration values or files."""

import json
import pathlib
import re
import shutil
import subprocess


def command_lines(command):
    """Fixed administrative reads only; never collect stderr or process arguments."""
    if not shutil.which(command[0]):
        return []
    try:
        result = subprocess.run(
            command, capture_output=True, text=True, timeout=10, check=False
        )
        return result.stdout.splitlines() if result.returncode == 0 else []
    except (OSError, subprocess.TimeoutExpired):
        return []


def web_configuration(path):
    """Return presence/ports, never headers, URLs, credentials or config text."""
    try:
        if path.stat().st_size > 1024 * 1024:
            return {"file": str(path), "read": False}
        source = path.read_text(errors="replace")
    except OSError:
        return {"file": str(path), "read": False}
    return {
        "file": str(path),
        "read": True,
        "proxy_directive_present": bool(re.search(r"\b(proxy_pass|reverse_proxy)\b", source)),
        "upstream_loopback_ports": sorted(set(
            int(port) for port in re.findall(
                r"\b(?:127\.0\.0\.1|localhost):([0-9]{1,5})\b", source
            ) if 0 < int(port) < 65536
        )),
        "basic_auth_directive_present": bool(re.search(r"\b(auth_basic|basic_auth)\b", source)),
    }


def inventory():
    service_lines = command_lines([
        "systemctl", "list-units", "--type=service", "--state=running",
        "--no-legend", "--no-pager", "--plain",
    ])
    relevant_services = []
    for line in service_lines:
        fields = line.split()
        if fields and re.fullmatch(r"[A-Za-z0-9_.@-]+\.service", fields[0]):
            if re.search(r"face|aria|nginx|caddy|uvicorn|gunicorn|supervisor", fields[0], re.I):
                relevant_services.append(fields[0])

    listening_ports = set()
    for line in command_lines(["ss", "-lntH"]):
        fields = line.split()
        if len(fields) >= 4:
            port = fields[3].rsplit(":", 1)[-1]
            if port.isdigit() and 0 < int(port) < 65536:
                listening_ports.add(int(port))

    directories = []
    for root in (pathlib.Path("/opt"), pathlib.Path("/srv"), pathlib.Path("/var/www")):
        try:
            directories.extend(str(p) for p in root.iterdir() if p.is_dir())
        except OSError:
            pass

    config_paths = []
    for directory in ("/etc/nginx/sites-enabled", "/etc/nginx/conf.d"):
        try:
            config_paths.extend(p for p in pathlib.Path(directory).iterdir() if p.is_file())
        except OSError:
            pass
    caddy = pathlib.Path("/etc/caddy/Caddyfile")
    if caddy.is_file():
        config_paths.append(caddy)

    return {
        "schema_version": 1,
        "read_only": True,
        "services": sorted(relevant_services),
        "listening_tcp_ports": sorted(listening_ports),
        "installation_directories": sorted(directories),
        "web_configuration": [web_configuration(p) for p in sorted(config_paths)],
        "not_collected": [
            "environment", "credentials", "configuration_contents", "logs",
            "database_records", "biometric_images_or_templates", "ssh_keys",
        ],
    }


if __name__ == "__main__":
    print(json.dumps(inventory(), ensure_ascii=False, indent=2))
