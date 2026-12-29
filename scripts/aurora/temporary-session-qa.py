#!/usr/bin/env python3
"""Temporary, operator-provisioned production QA sessions. Never provisions database access."""
from __future__ import annotations
import argparse
import base64
import hashlib
import importlib.util
import json
import os
import re
import secrets
import sys
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

SPEC = importlib.util.spec_from_file_location("aurora_session_smoke", Path(__file__).with_name("smoke-50.py"))
assert SPEC and SPEC.loader
smoke = importlib.util.module_from_spec(SPEC); sys.modules[SPEC.name] = smoke; SPEC.loader.exec_module(smoke)
PHASES = ("rh", "legal", "ui")
ORIGIN = "https://aurora.jjcrm27.com"

def read_private(path):
    if path.stat().st_mode & 0o077:
        raise ValueError("private_config_required")
    data = json.loads(path.read_text())
    if data.get("base_url") != ORIGIN or data.get("auth_mode") != "temporary_sessions":
        raise ValueError("invalid_session_config")
    return data

def write_private(path, data):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with open(path, "x", encoding="utf-8") as stream:
        os.chmod(path, 0o600); json.dump(data, stream, ensure_ascii=False, indent=2); stream.write("\n")

def prepare(folder):
    run_number = os.environ.get("GITHUB_RUN_ID", "")
    attempt = os.environ.get("GITHUB_RUN_ATTEMPT", "")
    if not re.fullmatch(r"\d+", run_number) or not re.fullmatch(r"\d+", attempt):
        raise ValueError("github_run_identity_required")
    run_id = "gh" + run_number + "a" + attempt
    expiry = (datetime.now(timezone.utc) + timedelta(minutes=30)).isoformat()
    workspaces = (str(uuid.uuid4()), str(uuid.uuid4()))
    placeholder = "qa50-session-only:" + run_id
    version = hashlib.sha256(placeholder.encode()).hexdigest()
    manifest = {"run_id": run_id, "base_url": ORIGIN, "expires_at": expiry, "password_placeholder": placeholder,
                "credential_version": version, "workspaces": [{"id": workspaces[0], "name": "QA AURORA 50 " + run_id + " principal"},
                {"id": workspaces[1], "name": "QA AURORA 50 " + run_id + " externa"}], "users": {}}
    configs = {p: {"run_id": run_id, "base_url": ORIGIN, "auth_mode": "temporary_sessions", "expires_at": expiry, "users": {}} for p in PHASES}
    for role in smoke.ROLES:
        user = {"id": str(uuid.uuid4()), "workspace_id": workspaces[1 if role == "foreign" else 0],
                "username": "qa50_" + run_id + "_" + role, "password": placeholder}
        hashes = {}
        for phase in PHASES:
            token = secrets.token_hex(32)
            print("::add-mask::" + token, flush=True)
            configs[phase]["users"][role] = {**user, "session_token": token}
            hashes[phase] = hashlib.sha256(token.encode()).hexdigest()
        manifest["users"][role] = {k: v for k, v in user.items() if k != "password"}
        manifest["users"][role]["role"] = "editor" if role == "peer" else "viewer" if role == "viewer" else "admin"
        manifest["users"][role]["token_hashes"] = hashes
    configs["legal"]["scheduled_original_ids"] = ["71895d87-2c9c-5fc2-b8b2-94d1da892f4c", "3e7f3821-8ece-5626-af63-f98b3b0bf8ca", "98bf2ea6-172b-5362-baae-0d425894299e", "6ed47eb5-eb57-522c-baa4-3213067a1708"]
    for phase, config in configs.items():
        write_private(folder / (phase + ".json"), config)
    write_private(folder / "manifest.json", manifest)
    with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as stream:
        meta = {k: manifest[k] for k in ("run_id", "expires_at", "password_placeholder", "credential_version")}
        stream.write("metadata=" + json.dumps(meta, separators=(",", ":")) + "\n")
        for role in smoke.ROLES:
            stream.write(role + "=" + json.dumps(manifest["users"][role], separators=(",", ":")) + "\n")
    print(json.dumps({"result": "awaiting_operator_provisioning", "accounts": 4, "sessions": 12, "expires_at": expiry}))

def client(user):
    value = smoke.Client(ORIGIN)
    smoke.bind_temporary_session(value, user["session_token"])
    return value

def wait_ready(folder):
    config = read_private(folder / "rh.json")
    expires = datetime.fromisoformat(config["expires_at"])
    if not 0 < (expires - datetime.now(timezone.utc)).total_seconds() <= 1800:
        raise ValueError("invalid_expiry")
    admin = client(config["users"]["admin"])
    deadline = time.monotonic() + 300
    while time.monotonic() < deadline:
        result = admin.request("GET", "/api/aurora/session")
        if result.status == 200:
            break
        if result.status not in (401, 503):
            raise ValueError("unexpected_readiness_status")
        time.sleep(10)
    else:
        raise ValueError("operator_session_provisioning_timeout")
    config["allow_temporary_sessions"] = True
    checker = smoke.Smoke(config, folder / "readiness-private.json")
    for role in smoke.ROLES:
        checker.login(role)
        if role in ("admin", "foreign"):
            response = checker.clients[role].request("GET", "/api/aurora/accounts").json()
            workspace = next((w for w in response.get("workspaces", []) if w.get("id") == config["users"][role]["workspace_id"]), {})
            if not str(workspace.get("name", "")).startswith("QA AURORA 50 " + config["run_id"] + " "):
                raise ValueError("synthetic_workspace_guard_failed")
    print(json.dumps({"result": "ready", "verified_accounts": 4, "password_login_tested": False}))

def close(folder, report):
    checks = []
    for phase in PHASES:
        path = folder / (phase + ".json")
        if not path.exists():
            continue
        config = read_private(path)
        for role in smoke.ROLES:
            try:
                connection = client(config["users"][role])
                response = connection.request("DELETE", "/api/aurora/auth")
                subsequent = connection.request("GET", "/api/aurora/session")
                checks.append({"phase": phase, "role": role, "logout_status": response.status,
                               "subsequent_session_status": subsequent.status, "result": "pass" if response.status == 200 and subsequent.status == 401 else "fail"})
            except Exception as error:
                checks.append({"phase": phase, "role": role, "result": "fail", "error_type": type(error).__name__})
    result = {"checked_at": datetime.now(timezone.utc).isoformat(), "checks": checks,
              "all_sessions_rejected": len(checks) == 12 and all(c["result"] == "pass" for c in checks),
              "account_retirement_required_by_operator": True, "records_deleted": False}
    report.parent.mkdir(parents=True, exist_ok=True)
    report.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({k: v for k, v in result.items() if k != "checks"}))
    return 0 if result["all_sessions_rejected"] else 1

def collect_playwright_attachments(data, reports, output):
    """Recover explicit JSON/PNG evidence from Playwright's body or owned output paths."""
    files, index = [], []
    total_bytes = 0
    root = output.resolve()
    def visit(suite, prefix=""):
        nonlocal total_bytes
        title = prefix + str(suite.get("title", ""))
        for spec in suite.get("specs", []):
            for test in spec.get("tests", []):
                for result in test.get("results", []):
                    for attachment in result.get("attachments", []):
                        content_type = attachment.get("contentType")
                        if content_type not in ("application/json", "image/png"):
                            continue
                        if attachment.get("body") is not None:
                            content = base64.b64decode(attachment["body"], validate=True)
                        elif attachment.get("path"):
                            path = Path(attachment["path"])
                            resolved = path.resolve()
                            if not resolved.is_relative_to(root) or path.is_symlink() or not resolved.is_file():
                                raise ValueError("unsafe_attachment_path")
                            content = resolved.read_bytes()
                        else:
                            continue
                        total_bytes += len(content)
                        if len(content) > 16 * 1024 * 1024 or total_bytes > 64 * 1024 * 1024:
                            raise ValueError("attachment_size_limit")
                        if content_type == "application/json":
                            json.loads(content.decode("utf-8"))
                        elif not content.startswith(b"\x89PNG\r\n\x1a\n"):
                            raise ValueError("invalid_png_attachment")
                        suffix = ".json" if content_type == "application/json" else ".png"
                        name = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(attachment.get("name", "evidence")))[:100]
                        target = reports / "ui-attachments" / ("attachment-%03d-%s%s" % (len(files) + 1, name, suffix))
                        target.parent.mkdir(parents=True, exist_ok=True)
                        target.write_bytes(content)
                        files.append(target)
                        index.append({"file": str(target.relative_to(reports)), "name": attachment.get("name"),
                                      "test": title + " " + str(spec.get("title", "")), "project": test.get("projectName"),
                                      "result": result.get("status"), "content_type": content_type,
                                      "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest()})
        for child in suite.get("suites", []):
            visit(child, title + " / ")
    for suite in data.get("suites", []):
        visit(suite)
    return files, index

def prepare_artifact(folder, reports):
    tokens = []
    for phase in PHASES:
        path = folder / (phase + ".json")
        if path.exists():
            tokens.extend(u["session_token"].encode() for u in read_private(path)["users"].values())
    # Only selected JSON results and PNG images are exported; never HTML traces, cookies or originals.
    playwright = Path("_local/playwright-results.json")
    output = Path("_local/playwright-output")
    attachments = []
    if playwright.exists():
        data = json.loads(playwright.read_text())
        attachments, attachment_index = collect_playwright_attachments(data, reports, output)
        tests = []
        def visit(suite, prefix=""):
            name = prefix + str(suite.get("title", ""))
            for spec in suite.get("specs", []):
                for test in spec.get("tests", []):
                    tests.append({"title": name + " " + str(spec.get("title", "")), "project": test.get("projectName"),
                                  "status": test.get("status"), "results": [{"status": r.get("status"), "duration_ms": r.get("duration"), "errors": [{"message": str(e.get("message", ""))[:3000]} for e in r.get("errors", [])]} for r in test.get("results", [])]})
            for child in suite.get("suites", []):
                visit(child, name + " / ")
        for suite in data.get("suites", []):
            visit(suite)
        reports.mkdir(parents=True, exist_ok=True)
        (reports / "ui-summary.json").write_text(json.dumps({"scope": "real_production_QA_sessions_simulated_viewports_no_physical_device",
             "password_login_tested": False, "stats": data.get("stats"), "tests": tests, "attachments": attachment_index}, ensure_ascii=False, indent=2) + "\n")
    files = list(reports.glob("*.json")) + attachments
    if output.exists():
        # Copy only screenshots and structured non-secret attachments. Raw request/trace material is excluded.
        import shutil
        for path in output.rglob("*"):
            if path.is_file() and path.suffix in (".png", ".json"):
                if path.is_symlink() or not path.resolve().is_relative_to(output.resolve()):
                    raise ValueError("unsafe_attachment_path")
                target = reports / "ui-attachments" / path.relative_to(output)
                target.parent.mkdir(parents=True, exist_ok=True); shutil.copyfile(path, target); files.append(target)
    report_payloads = []
    for path in files:
        content = path.read_bytes()
        if any(token in content for token in tokens):
            raise ValueError("artifact_contains_session_token")
        if path.suffix == ".json":
            # Read and parse only the same bytes just scanned. Do not re-read unverified output later.
            decoded = json.loads(content.decode("utf-8"))
            normalized = json.dumps(decoded, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            if any(token in normalized for token in tokens):
                raise ValueError("artifact_contains_escaped_session_token")
            report_payloads.append({"file": str(path.relative_to(reports)), "report": decoded})
    # All selected files must pass the scan before any report is emitted to logs.
    # Delete only runner-owned secret configuration after export has been checked.
    for path in folder.glob("*.json"):
        path.unlink()
    print(json.dumps({"result": "artifact_checked", "files": len(files), "secret_configs_removed": True}))
    remaining = 1024 * 1024
    per_file_limit = 64 * 1024
    for payload in report_payloads:
        serialized = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        size = len(serialized.encode("utf-8"))
        if size > per_file_limit or size > remaining:
            report = payload["report"]
            summary = report.get("summary", report.get("stats")) if isinstance(report, dict) else None
            print("AURORA_QA_REPORT_LIMIT " + json.dumps({"file": payload["file"], "status": "not_printed_size_limit",
                  "bytes": size, "per_file_limit": per_file_limit, "remaining_total_bytes": remaining,
                  "full_report_preserved_in_artifact": True, "summary": summary}, ensure_ascii=False, separators=(",", ":")))
            continue
        print("AURORA_QA_REPORT " + serialized)
        remaining -= size

def assess(reports):
    facts = {}
    failed = False
    for name in ("rh-production.json", "legal-production.json"):
        path = reports / name
        if not path.exists():
            facts[name] = {"missing": True}; failed = True; continue
        data = json.loads(path.read_text()); summary = data.get("summary", {})
        facts[name] = summary; failed = failed or bool(summary.get("fail")) or not summary
    path = reports / "ui-summary.json"
    if not path.exists():
        facts["ui"] = {"missing": True}; failed = True
    else:
        data = json.loads(path.read_text()); stats = data.get("stats", {})
        facts["ui"] = stats; failed = failed or bool(stats.get("unexpected")) or not data.get("tests")
    path = reports / "session-cleanup.json"
    if not path.exists() or not json.loads(path.read_text()).get("all_sessions_rejected"):
        failed = True; facts["session_cleanup"] = "incomplete"
    print(json.dumps({"result": "failed" if failed else "completed_with_explicit_coverage_limits", "results": facts}))
    return 1 if failed else 0

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("prepare", "wait", "close", "artifact", "assess"))
    parser.add_argument("--private-dir", type=Path, required=True)
    parser.add_argument("--reports", type=Path, default=Path("_local/aurora-acceptance"))
    args = parser.parse_args()
    try:
        if args.command == "prepare": prepare(args.private_dir)
        elif args.command == "wait": wait_ready(args.private_dir)
        elif args.command == "close": return close(args.private_dir, args.reports / "session-cleanup.json")
        elif args.command == "artifact": prepare_artifact(args.private_dir, args.reports)
        else: return assess(args.reports)
        return 0
    except Exception as error:
        print(json.dumps({"result": "blocked", "error_type": type(error).__name__}), file=sys.stderr)
        return 2
if __name__ == "__main__": sys.exit(main())
