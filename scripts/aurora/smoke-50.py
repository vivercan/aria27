#!/usr/bin/env python3
"""Authenticated, synthetic AURORA acceptance checks. Never prints credentials or API bodies.

Usage: python3 scripts/aurora/smoke-50.py --credentials-file /private/qa.json --report /private/qa-report.json
Root provisions and deactivates the synthetic workspaces/accounts. This script never deletes records.
The report distinguishes pass/fail/blocked; process exit is nonzero unless every check passed.
The same run_id resumes its known synthetic records, including originals already uploaded.
Use fresh synthetic workspaces for a new acceptance cut; the same run_id resumes its own marked settings.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import http.cookiejar
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
import zipfile
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

MAX_RESPONSE = 40 * 1024 * 1024
ROLES = ("admin", "peer", "viewer", "foreign")


class CheckFailure(Exception):
    """Only constant, non-sensitive codes are allowed in this exception."""


def require(condition: bool, code: str):
    if not condition:
        raise CheckFailure(code)


def origin_of(url: str) -> str:
    parsed = urllib.parse.urlsplit(url)
    require(not parsed.username and not parsed.password, "credentials_in_url")
    require(parsed.scheme == "https" or (parsed.scheme == "http" and parsed.hostname in ("127.0.0.1", "localhost")), "https_required")
    require(bool(parsed.hostname), "invalid_origin")
    return f"{parsed.scheme}://{parsed.netloc}"


class SameOriginRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, origin: str):
        self.origin = origin

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        destination = urllib.parse.urljoin(req.full_url, newurl)
        parsed = urllib.parse.urlsplit(destination)
        if origin_of(destination) != self.origin or not parsed.path.startswith("/api/aurora/") or req.get_method() not in ("GET", "HEAD"):
            raise CheckFailure("redirect_blocked")
        return super().redirect_request(req, fp, code, msg, headers, destination)


class SameHostCookies(http.cookiejar.DefaultCookiePolicy):
    def __init__(self, origin: str):
        super().__init__()
        self.origin = origin
        self.host = urllib.parse.urlsplit(origin).hostname

    def set_ok(self, cookie, request):
        return urllib.parse.urlsplit(request.full_url).hostname == self.host and cookie.domain.lstrip(".") == self.host and super().set_ok(cookie, request)

    def return_ok(self, cookie, request):
        return origin_of(request.full_url) == self.origin and super().return_ok(cookie, request)


class NoSignedRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise CheckFailure("signed_original_redirect_blocked")


def read_signed_original(url: str, workspace_id: str, document_id: str, expected: bytes) -> dict[str, int]:
    """Read only the synthetic original returned by Aurora; never forward app cookies."""
    parsed = urllib.parse.urlsplit(url)
    require(parsed.scheme == "https" and not parsed.username and not parsed.password and parsed.port in (None, 443), "invalid_signed_original_origin")
    require(bool(re.fullmatch(r"[a-z0-9-]+\.supabase\.co", parsed.hostname or "")), "invalid_signed_original_host")
    require(parsed.path == f"/storage/v1/object/sign/aurora-rh/documents/{workspace_id}/{document_id}.txt", "invalid_signed_original_path")
    require(bool(urllib.parse.parse_qs(parsed.query).get("token")), "signed_original_token_missing")
    request = urllib.request.Request(url, headers={"Accept": "application/octet-stream", "User-Agent": "Aurora-Synthetic-Acceptance/1"}, method="GET")
    started = time.monotonic()
    # This independent opener has no cookie jar or application authorization header.
    opener = urllib.request.build_opener(NoSignedRedirect())
    with opener.open(request, timeout=90) as response:
        data = response.read(4 * 1024 * 1024 + 1)
        require(response.status == 200, "signed_original_http_status")
        require(data == expected, "signed_original_bytes_mismatch")
    return {"status": 200, "bytes": len(data), "elapsed_ms": round((time.monotonic() - started) * 1000)}


@dataclass
class Result:
    status: int
    body: bytes
    headers: dict[str, str]
    elapsed_ms: int

    def json(self) -> dict:
        try:
            result = json.loads(self.body)
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise CheckFailure("invalid_json") from None
        require(isinstance(result, dict), "invalid_json_object")
        return result


def multipart(fields: dict[str, str], file_name: str, content: bytes) -> tuple[bytes, str]:
    boundary = "AuroraSynthetic" + uuid.uuid4().hex
    chunks: list[bytes] = []
    for key, value in fields.items():
        require(bool(re.fullmatch(r"[a-z_]+", key)), "invalid_multipart_field")
        chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"\r\n\r\n{value}\r\n'.encode())
    require(bool(re.fullmatch(r"[A-Za-z0-9_.-]+", file_name)), "invalid_synthetic_filename")
    chunks.append(f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{file_name}"\r\nContent-Type: text/plain\r\n\r\n'.encode())
    chunks.extend([content, f"\r\n--{boundary}--\r\n".encode()])
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


class Client:
    def __init__(self, base_url: str):
        self.origin = origin_of(base_url)
        self.cookies = http.cookiejar.CookieJar(policy=SameHostCookies(self.origin))
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cookies), SameOriginRedirect(self.origin))
        self.next_request = 0.0
        self.last_result: tuple[int, int, float] | None = None

    def request(self, method: str, path: str, body: Any = None, request_id: str | None = None, raw: bytes | None = None, content_type: str | None = None) -> Result:
        require(path.startswith("/api/aurora/") and not path.startswith("//") and "\r" not in path and "\n" not in path, "invalid_api_path")
        delay = self.next_request - time.monotonic()
        if delay > 0:
            time.sleep(delay)
        started = time.monotonic()
        self.next_request = started + (1.0 if method in ("GET", "HEAD") else 1.5)
        headers = {"Origin": self.origin, "Accept": "application/json", "User-Agent": "Aurora-Synthetic-Acceptance/1"}
        if raw is not None:
            payload = raw
            headers["Content-Type"] = content_type or "application/octet-stream"
        elif body is not None:
            payload = json.dumps(body, ensure_ascii=False, separators=(",", ":")).encode()
            headers["Content-Type"] = "application/json"
        else:
            payload = None
        if request_id:
            headers["X-Aurora-Request-Id"] = request_id
        request = urllib.request.Request(self.origin + path, data=payload, headers=headers, method=method)
        try:
            response = self.opener.open(request, timeout=90)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            data = response.read(MAX_RESPONSE + 1)
            require(len(data) <= MAX_RESPONSE, "response_too_large")
            elapsed = round((time.monotonic() - started) * 1000)
            self.last_result = (response.status, elapsed, started)
            return Result(response.status, data, {k.lower(): v for k, v in response.headers.items()}, elapsed)

    def upload(self, document_id: str, candidate_id: str, name: str, content: bytes, **fields) -> Result:
        data, content_type = multipart({"candidate_id": candidate_id, "category": "CV", **fields}, name, content)
        return self.request("POST", "/api/aurora/documents", request_id=document_id, raw=data, content_type=content_type)


def validate_archive(response: Result, expected: dict[str, bytes], expected_links: dict[str, str] | None = None) -> dict[str, Any]:
    require(response.status == 200, "zip_http_status")
    require("application/zip" in response.headers.get("content-type", ""), "zip_content_type")
    require("private" in response.headers.get("cache-control", "") and "no-store" in response.headers.get("cache-control", ""), "zip_private_cache")
    try:
        archive = zipfile.ZipFile(io.BytesIO(response.body))
        require(len(archive.infolist()) <= 60 and sum(item.file_size for item in archive.infolist()) <= MAX_RESPONSE, "zip_expanded_size_limit")
        require(archive.testzip() is None, "zip_crc_failure")
        names = archive.namelist()
        require(len(names) == len(set(names)), "zip_duplicate_entry")
        reports = {"informe.pdf", "informe.docx"}.intersection(names)
        require("indice.csv" in names and "LEEME.txt" in names and len(reports) == 1, "zip_report_or_index_missing")
        require(all(not n.startswith("/") and ".." not in n.split("/") for n in names), "zip_unsafe_path")
        index = list(csv.reader(io.StringIO(archive.read("indice.csv").decode("utf-8-sig"))))
        require(bool(index) and all(len(row) >= 6 for row in index), "zip_invalid_index_row")
        require(len({row[1] for row in index[1:]}) == len(index) - 1, "zip_duplicate_index_id")
        require(len({row[0] for row in index[1:]}) == len(index) - 1, "zip_duplicate_index_path")
        rows = {row[1]: row for row in index[1:]}
        require(set(rows) == set(expected), "zip_unexpected_or_missing_originals")
        require(set(names) == {"indice.csv", "LEEME.txt", *reports, *(row[0] for row in rows.values())}, "zip_unindexed_entry")
        for document_id, original in expected.items():
            require(document_id in rows, "zip_original_missing_from_index")
            row = rows[document_id]
            require(row[0].startswith("originales/") and row[0] in names, "zip_index_path_missing")
            require(archive.read(row[0]) == original, "zip_original_bytes_changed")
            require(row[3] == str(len(original)), "zip_index_bytes_mismatch")
            require(row[4] == hashlib.sha256(original).hexdigest(), "zip_hash_mismatch")
            require(row[5] == row[4], "zip_recorded_hash_mismatch")
            if expected_links is not None:
                require(row[2] == expected_links.get(document_id), "zip_dossier_link_mismatch")
        return {"status": response.status, "bytes": len(response.body), "files": len(names), "originals_verified": len(expected), "elapsed_ms": response.elapsed_ms}
    except (zipfile.BadZipFile, UnicodeDecodeError, KeyError, csv.Error):
        raise CheckFailure("invalid_zip_or_index") from None


def bind_temporary_session(client: Client, token: str):
    """Bind one opaque token only to the canonical Aurora origin; no server bypass."""
    require(client.origin == "https://aurora.jjcrm27.com", "temporary_session_origin")
    require(bool(re.fullmatch(r"[a-f0-9]{64}", token)), "temporary_session_token_format")
    host = urllib.parse.urlsplit(client.origin).hostname
    client.cookies.set_cookie(http.cookiejar.Cookie(
        version=0, name="__Host-aurora_session", value=token, port=None, port_specified=False,
        domain=host, domain_specified=False, domain_initial_dot=False,
        path="/", path_specified=True, secure=True, expires=None, discard=True,
        comment=None, comment_url=None, rest={"HttpOnly": None, "SameSite": "Strict"}, rfc2109=False))


class Smoke:
    def __init__(self, config: dict, report_path: Path):
        self.origin = origin_of(config["base_url"])
        self.run_id = config["run_id"]
        require(isinstance(self.run_id, str) and bool(re.fullmatch(r"[A-Za-z0-9_.-]{8,100}", self.run_id)), "invalid_run_id")
        self.session_mode = config.get("auth_mode") == "temporary_sessions"
        if self.session_mode:
            require(config.get("allow_temporary_sessions") is True, "temporary_sessions_need_explicit_opt_in")
            require(self.origin == "https://aurora.jjcrm27.com", "temporary_sessions_canonical_origin_required")
        self.users = config["users"]
        for role in ROLES:
            require(all(isinstance(self.users[role].get(k), str) and self.users[role][k] for k in ("username", "password", "id", "workspace_id")), "missing_test_account")
            uuid.UUID(self.users[role]["id"]); uuid.UUID(self.users[role]["workspace_id"])
        require(len({self.users[r]["id"] for r in ROLES}) == 4, "distinct_accounts_required")
        require(self.users["admin"]["workspace_id"] == self.users["peer"]["workspace_id"] == self.users["viewer"]["workspace_id"] != self.users["foreign"]["workspace_id"], "invalid_test_workspace_layout")
        self.clients = {role: Client(self.origin) for role in ROLES}
        self.authenticated: set[str] = set()
        self.items: dict[str, dict] = {}
        self.bytes: dict[str, bytes] = {}
        self.links: dict[str, str] = {}
        self.report_path = report_path
        self.report = {"run_id": self.run_id, "started_at": datetime.now(timezone.utc).isoformat(), "checks": [], "ids": {"workspaces": sorted({self.users[r]["workspace_id"] for r in ROLES}), "accounts": {r: self.users[r]["id"] for r in ROLES}}, "synthetic_records_deleted": False}
        self.report["authentication_scope"] = "server_provisioned_temporary_sessions_not_password_login" if self.session_mode else "password_login"
        self.day = datetime.now(ZoneInfo("America/Mexico_City")).date()
        self.marker = "AURORA QA " + self.run_id

    def ident(self, label: str) -> str:
        return str(uuid.uuid5(uuid.NAMESPACE_URL, "aurora:smoke50:" + self.run_id + ":" + label))

    def flush(self):
        self.report_path.parent.mkdir(parents=True, exist_ok=True)
        temp = self.report_path.with_name(self.report_path.name + ".tmp")
        with open(temp, "w", encoding="utf-8") as stream:
            os.chmod(temp, 0o600)
            json.dump(self.report, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        os.replace(temp, self.report_path)

    def check(self, name: str, callback, needed: tuple[str, ...] = ()):
        started = time.monotonic()
        missing = [n for n in needed if n not in self.authenticated and n not in self.items]
        if missing:
            self.report["checks"].append({"check": name, "result": "blocked", "dependencies": missing})
            self.flush()
            return
        try:
            facts = callback() or {}
            self.report["checks"].append({"check": name, "result": "pass", **facts, "check_ms": round((time.monotonic() - started) * 1000)})
        except Exception as error:
            # Exception messages, API bodies, request headers and config values must never enter the report.
            code = str(error) if isinstance(error, CheckFailure) else type(error).__name__
            recent = {role: {"status": client.last_result[0], "elapsed_ms": client.last_result[1]} for role, client in self.clients.items() if client.last_result and client.last_result[2] >= started}
            self.report["checks"].append({"check": name, "result": "fail", "error_code": code, "http": recent, "check_ms": round((time.monotonic() - started) * 1000)})
        self.flush()

    def login(self, role: str):
        user = self.users[role]
        if self.session_mode:
            require(bool(re.fullmatch(r"qa50_[a-z0-9._-]+", user["username"], re.I)), "qa50_session_account_required")
            bind_temporary_session(self.clients[role], user.get("session_token", ""))
            result = self.clients[role].request("GET", "/api/aurora/session")
            require(result.status == 200, "temporary_session_http_status")
        else:
            result = self.clients[role].request("POST", "/api/aurora/auth", {"username": user["username"], "password": user["password"]})
            require(result.status == 200, "login_http_status")
        session = self.clients[role].request("GET", "/api/aurora/session")
        require(session.status == 200, "session_http_status")
        actual = session.json().get("user", {})
        expected_role = "editor" if role == "peer" else "viewer" if role == "viewer" else "admin"
        require(actual.get("role") == expected_role and actual.get("individual") is True and actual.get("email") == user["username"].lower(), "unexpected_test_session")
        if role in ("admin", "foreign"):
            accounts = self.clients[role].request("GET", "/api/aurora/accounts?workspace_id=" + user["workspace_id"])
            require(accounts.status == 200 and accounts.json().get("workspace_id") == user["workspace_id"], "test_workspace_not_verified")
            listed = {item["id"]: item for item in accounts.json().get("items", [])}
            members = ("admin", "peer", "viewer") if role == "admin" else ("foreign",)
            require(all(self.users[r]["id"] in listed and listed[self.users[r]["id"]]["username"] == self.users[r]["username"].lower() and listed[self.users[r]["id"]]["active"] for r in members), "test_account_ids_not_verified")
        self.authenticated.add(role)
        return {"status": result.status}

    def create(self, key: str, resource: str, role: str, values: dict):
        client = self.clients[role]; record_id = self.ident(key)
        result = client.request("POST", "/api/aurora/" + resource, values, request_id=record_id)
        if result.status == 409:
            # Restarting the same run may encounter our own later stage/assignment changes.
            previous = client.request("GET", f"/api/aurora/{resource}?id={record_id}")
            require(previous.status == 200, "existing_synthetic_record_unavailable")
            item = previous.json().get("item", {})
            marker_field = {"candidates": "full_name", "vacancies": "title", "evaluations": "consent_reference"}.get(resource, "title")
            require(str(item.get(marker_field, "")).startswith(self.marker), "existing_record_marker_mismatch")
        else:
            require(result.status in (200, 201), "create_http_status")
            item = result.json().get("item", {})
        require(item.get("id") == record_id, "create_id_mismatch")
        require(item.get("workspace_id") == self.users[role]["workspace_id"], "create_workspace_mismatch")
        self.items[key] = item
        self.report["ids"][key] = record_id
        return {"status": result.status, "id": record_id}

    def large_original_bytes(self, number: int) -> bytes:
        pattern = (self.marker + f" synthetic large original {number}\n").encode()
        size = 3 * 1024 * 1024
        return (pattern * (size // len(pattern) + 1))[:size]

    def resume_large_originals(self):
        """Known later-step originals may exist on rerun; unknown ZIP entries still fail."""
        for number in (1, 2):
            document_id = self.ident("large_" + str(number))
            prior = self.clients["admin"].request("GET", "/api/aurora/documents?id=" + document_id + "&metadata=1")
            require(prior.status in (200, 404), "large_original_preflight_failed")
            if prior.status == 404:
                continue
            row = prior.json().get("item", {}); content = self.large_original_bytes(number)
            require(row.get("id") == document_id and row.get("candidate_id") == self.ident("candidate") and row.get("evaluation_id") is None
                    and row.get("name") == f"synthetic-large-{number}.txt" and row.get("mime_type") == "text/plain"
                    and row.get("size_bytes") == len(content) and row.get("content_sha256") == hashlib.sha256(content).hexdigest(), "existing_large_original_mismatch")
            self.bytes[document_id] = content
            self.links[document_id] = "candidato:" + self.ident("candidate")

    def settings_roundtrip(self):
        """Exercise first save through the real API, only in blank or this run's marked workspaces."""
        path = "/api/aurora/settings"
        before = {}
        names = {"admin": self.marker + " principal", "foreign": self.marker + " externa"}
        for role in names:
            response = self.clients[role].request("GET", path)
            require(response.status == 200, "settings_initial_read_failed")
            require(response.headers.get("cache-control") == "private, no-store", "settings_private_cache_missing")
            body = response.json()
            require(isinstance(body.get("settings"), dict) and bool(body["settings"]) and "updated_at" in body, "settings_response_invalid")
            values = body["settings"]
            blank = all(value == "" or value == [] for value in values.values())
            own = values.get("company_name") == names[role]
            require(blank or own, "settings_workspace_not_blank_or_owned_by_run")
            require(body["updated_at"] is not None or blank, "settings_unsaved_defaults_not_empty")
            before[role] = body
        # Both companies are checked before the first PATCH, so a mismatched
        # account/configuration cannot cause a partial overwrite during preflight.
        initial_missing_rows = sum(body["updated_at"] is None for body in before.values())
        values_a = {**before["admin"]["settings"], "company_name": names["admin"], "departments": ["Pruebas sintéticas A"]}
        result_a = self.clients["admin"].request("PATCH", path, {"values": values_a, "updated_at": before["admin"]["updated_at"]})
        require(result_a.status == 200, "settings_first_save_a_failed")
        saved_a = result_a.json()
        require(saved_a.get("settings") == values_a and isinstance(saved_a.get("updated_at"), str), "settings_saved_a_mismatch")
        untouched_b = self.clients["foreign"].request("GET", path)
        require(untouched_b.status == 200 and untouched_b.json() == before["foreign"], "settings_other_company_changed")
        for role in ("peer", "viewer"):
            read = self.clients[role].request("GET", path)
            require(read.status == 200 and read.json() == saved_a, "settings_same_company_read_failed")
            denied = self.clients[role].request("PATCH", path, {"values": values_a, "updated_at": saved_a["updated_at"]})
            require(denied.status == 403, "settings_nonadmin_write_allowed")
        values_b = {**before["foreign"]["settings"], "company_name": names["foreign"], "departments": ["Pruebas sintéticas B"]}
        result_b = self.clients["foreign"].request("PATCH", path, {"values": values_b, "updated_at": before["foreign"]["updated_at"]})
        require(result_b.status == 200, "settings_first_save_b_failed")
        saved_b = result_b.json()
        require(saved_b.get("settings") == values_b and isinstance(saved_b.get("updated_at"), str), "settings_saved_b_mismatch")
        untouched_a = self.clients["admin"].request("GET", path)
        require(untouched_a.status == 200 and untouched_a.json() == saved_a, "settings_original_company_changed")
        edited_a = {**values_a, "phone": "5500000051"}
        changed = self.clients["admin"].request("PATCH", path, {"values": edited_a, "updated_at": saved_a["updated_at"]})
        require(changed.status == 200 and changed.json().get("settings") == edited_a, "settings_update_failed")
        fresh_a = changed.json()
        require(isinstance(fresh_a.get("updated_at"), str) and fresh_a["updated_at"] != saved_a["updated_at"], "settings_revision_not_advanced")
        stale = self.clients["admin"].request("PATCH", path, {"values": values_a, "updated_at": saved_a["updated_at"]})
        duplicate = self.clients["admin"].request("PATCH", path, {"values": values_a, "updated_at": None})
        require(stale.status == 409 and duplicate.status == 409, "settings_conflict_not_preserved")
        final_a = self.clients["admin"].request("GET", path)
        final_b = self.clients["foreign"].request("GET", path)
        require(final_a.status == 200 and final_a.json() == fresh_a, "settings_retry_overwrote_a")
        require(final_b.status == 200 and final_b.json() == saved_b, "settings_retry_overwrote_b")
        return {"status": 200, "initial_missing_rows": initial_missing_rows, "first_saves_verified": initial_missing_rows,
                "companies_verified": 2, "nonadmin_writes_denied": 2, "stale_and_duplicate_save_status": 409}

    def run(self):
        for role in ROLES:
            self.check(("session_" if self.session_mode else "login_") + role, lambda r=role: self.login(r))
        admin = self.clients["admin"]; viewer = self.clients["viewer"]; peer = self.clients["peer"]; foreign = self.clients["foreign"]
        self.check("workspace_settings_initial_save_and_isolation", self.settings_roundtrip, ("admin", "peer", "viewer", "foreign"))
        self.check("create_vacancy", lambda: self.create("vacancy", "vacancies", "admin", {"title": self.marker + " vacancy"}), ("admin",))
        contact = self.ident("contact").replace("-", "")[:18] + "@example.invalid"
        phone = "55" + str(uuid.UUID(self.ident("phone")).int % 100000000).zfill(8)
        formatted_phone = f"({phone[:2]}) {phone[2:6]}-{phone[6:]}"
        values = {"full_name": self.marker + " candidate", "email": contact, "phone": formatted_phone, "source": "qa:" + self.run_id, "vacancy_id": self.ident("vacancy")}
        self.check("create_candidate", lambda: self.create("candidate", "candidates", "admin", values), ("admin", "vacancy"))
        self.check("create_same_company_duplicate", lambda: self.create("duplicate", "candidates", "admin", {**values, "full_name": self.marker + " duplicate", "phone": phone}), ("admin", "vacancy"))
        self.check("create_foreign_duplicate", lambda: self.create("foreign_candidate", "candidates", "foreign", {"full_name": self.marker + " foreign", "email": contact, "phone": phone}), ("foreign",))

        def idempotency():
            current = admin.request("GET", "/api/aurora/candidates?id=" + self.ident("candidate")).json()["item"]
            body = {k: current[k] for k in ("full_name", "email", "phone", "location", "desired_role", "skills", "experience", "source", "vacancy_id", "stage", "notes")}
            response = admin.request("POST", "/api/aurora/candidates", body, request_id=self.ident("candidate"))
            require(response.status == 200 and response.json().get("item", {}).get("id") == self.ident("candidate"), "idempotent_candidate_failed")
            return {"status": response.status, "id": self.ident("candidate")}
        self.check("candidate_idempotency", idempotency, ("candidate",))

        def duplicate_isolation():
            path = "/api/aurora/duplicates?" + urllib.parse.urlencode({"email": contact, "exclude": self.ident("candidate")})
            result = admin.request("GET", path); require(result.status == 200, "duplicates_http_status")
            ids = {item["id"] for item in result.json().get("items", [])}
            require(self.ident("duplicate") in ids and self.ident("candidate") not in ids and self.ident("foreign_candidate") not in ids, "duplicate_workspace_boundary")
            other = foreign.request("GET", "/api/aurora/duplicates?" + urllib.parse.urlencode({"email": contact}))
            other_ids = {item["id"] for item in other.json().get("items", [])}
            require(other.status == 200 and other_ids == {self.ident("foreign_candidate")}, "foreign_duplicate_boundary")
            return {"status": result.status, "ids": sorted(ids), "foreign_ids": sorted(other_ids)}
        self.check("duplicate_workspace_isolation", duplicate_isolation, ("candidate", "duplicate", "foreign_candidate"))

        def duplicate_normalization():
            statuses = []
            for query in ({"email": "  " + contact.upper() + "  "}, {"phone": formatted_phone}):
                result = admin.request("GET", "/api/aurora/duplicates?" + urllib.parse.urlencode({**query, "exclude": self.ident("candidate")}))
                require(result.status == 200, "normalized_duplicates_http_status")
                require({item["id"] for item in result.json().get("items", [])} == {self.ident("duplicate")}, "normalized_duplicate_workspace_boundary")
                statuses.append(result.status)
            other = foreign.request("GET", "/api/aurora/duplicates?" + urllib.parse.urlencode({"phone": formatted_phone}))
            require(other.status == 200 and {item["id"] for item in other.json().get("items", [])} == {self.ident("foreign_candidate")}, "foreign_phone_duplicate_boundary")
            return {"statuses": statuses, "foreign_status": other.status}
        self.check("duplicates_phone_and_email_normalization", duplicate_normalization, ("candidate", "duplicate", "foreign_candidate"))

        def assignment():
            row = admin.request("GET", "/api/aurora/candidates?id=" + self.ident("candidate")).json()["item"]
            body = {"action": "candidate", "id": row["id"], "updated_at": row["updated_at"], "values": {"stage": "entrevista", "assigned_account_id": self.users["peer"]["id"], "follow_up_on": str(self.day - timedelta(days=1)), "vacancy_id": self.ident("vacancy")}}
            rejected = admin.request("POST", "/api/aurora/operations", {**body, "values": {**body["values"], "assigned_account_id": self.users["foreign"]["id"]}})
            require(rejected.status == 400, "foreign_assignee_not_rejected")
            saved = admin.request("POST", "/api/aurora/operations", body); require(saved.status == 200, "assignment_http_status")
            updated = saved.json()["item"]; require(updated.get("assigned_account_id") == self.users["peer"]["id"] and bool(updated.get("stage_entered_at")), "assignment_not_persisted")
            stale = admin.request("POST", "/api/aurora/operations", body); require(stale.status == 409, "stale_operation_not_rejected")
            self.items["candidate"] = updated
            return {"status": saved.status, "foreign_status": rejected.status, "stale_status": stale.status}
        self.check("responsibility_stage_and_conflict", assignment, ("candidate", "peer", "foreign"))

        def requirements():
            row = admin.request("GET", "/api/aurora/vacancies?id=" + self.ident("vacancy")).json()["item"]
            result = admin.request("POST", "/api/aurora/operations", {"action": "vacancy", "id": row["id"], "updated_at": row["updated_at"], "values": {"assigned_account_id": self.users["peer"]["id"], "document_checklist": ["CV", "Autorización"]}})
            require(result.status == 200 and result.json()["item"]["document_checklist"] == ["CV", "Autorización"], "requirements_not_saved")
            return {"status": result.status}
        self.check("vacancy_requirements", requirements, ("vacancy", "peer"))

        def agenda():
            body = {"action": "agenda", "id": self.ident("agenda"), "updated_at": None, "values": {"title": self.marker + " interview", "kind": "entrevista", "starts_at": str(self.day) + "T10:00:00-06:00", "ends_at": str(self.day) + "T10:30:00-06:00", "status": "programado", "candidate_id": self.ident("candidate"), "vacancy_id": self.ident("vacancy"), "assigned_account_id": self.users["peer"]["id"], "notes": "Synthetic acceptance only"}}
            result = admin.request("POST", "/api/aurora/operations", body)
            resumed = result.status == 409
            if resumed:
                # A run resumed on another Mexico City day keeps its IDs. Only
                # its own marked appointment can be rescheduled for today's check.
                previous = None
                for offset in range(0, 1000, 100):
                    query = admin.request("GET", "/api/aurora/operations?" + urllib.parse.urlencode({"mode": "agenda", "from": str(self.day - timedelta(days=365)), "until": str(self.day + timedelta(days=1)), "offset": offset}))
                    require(query.status == 200, "resume_agenda_list_status")
                    previous = next((item for item in query.json().get("items", []) if item["id"] == body["id"]), None)
                    if previous or query.json().get("next") is None:
                        break
                require(bool(previous) and previous.get("title") == body["values"]["title"] and previous.get("candidate_id") == self.ident("candidate")
                        and previous.get("vacancy_id") == self.ident("vacancy") and previous.get("created_by") == self.users["admin"]["username"].lower(), "resume_agenda_marker_mismatch")
                result = admin.request("POST", "/api/aurora/operations", {**body, "updated_at": previous["updated_at"]})
            require(result.status in (200, 201), "agenda_create_status")
            again = admin.request("POST", "/api/aurora/operations", body); require(again.status == 200 and again.json()["item"]["id"] == body["id"], "agenda_idempotency_failed")
            self.items["agenda"] = result.json()["item"]; self.report["ids"]["agenda"] = body["id"]
            query = admin.request("GET", "/api/aurora/operations?" + urllib.parse.urlencode({"mode": "agenda", "from": str(self.day), "until": str(self.day + timedelta(days=7))}))
            require(query.status == 200 and body["id"] in {i["id"] for i in query.json()["items"]}, "agenda_not_visible")
            return {"status": result.status, "repeated_status": again.status, "id": body["id"], "resumed_existing": resumed}
        self.check("agenda_create_repeat_and_list", agenda, ("candidate", "vacancy", "peer"))

        def private_draft():
            path = "/api/aurora/drafts?resource=candidates&record_id=" + self.ident("candidate")
            prior = admin.request("GET", path); require(prior.status == 200, "draft_initial_status")
            existing = prior.json().get("item")
            peer_prior = peer.request("GET", path); require(peer_prior.status == 200, "peer_draft_initial_status")
            peer_existing = peer_prior.json().get("item")
            body = {"action": "save", "resource": "candidates", "record_id": self.ident("candidate"), "record_version": self.items["candidate"]["updated_at"], "request_id": self.ident("draft_request"), "revision": existing["revision"] if existing else 0, "payload": {"full_name": self.marker + " unfinished", "email": "incomplete"}}
            result = admin.request("POST", "/api/aurora/drafts", body); require(result.status == 200, "draft_save_status")
            own = admin.request("GET", path); require(own.status == 200 and own.json().get("item", {}).get("payload") == body["payload"], "draft_not_recovered")
            peer_before_save = peer.request("GET", path)
            require(peer_before_save.status == 200 and peer_before_save.json().get("item") == peer_existing, "admin_write_changed_peer_draft")
            for role in ("foreign", "viewer"):
                other = self.clients[role].request("GET", path); require(other.status == 200 and other.json().get("item") is None, "draft_leaked_to_other_principal")
            peer_body = {**body, "request_id": self.ident("peer_draft_request"), "revision": peer_existing["revision"] if peer_existing else 0, "payload": {"full_name": self.marker + " peer unfinished", "email": "peer-incomplete"}}
            peer_saved = peer.request("POST", "/api/aurora/drafts", peer_body); require(peer_saved.status == 200, "peer_draft_save_status")
            peer_own = peer.request("GET", path); require(peer_own.status == 200 and peer_own.json().get("item", {}).get("payload") == peer_body["payload"], "peer_draft_not_recovered")
            unchanged = admin.request("GET", path)
            require(unchanged.status == 200 and unchanged.json().get("item") == own.json()["item"], "peer_write_changed_admin_draft")
            require(peer_own.json()["item"]["id"] != own.json()["item"]["id"], "draft_principals_share_record")
            stale = admin.request("POST", "/api/aurora/drafts", body); require(stale.status == 409, "draft_stale_revision_accepted")
            denied = viewer.request("POST", "/api/aurora/drafts", body); require(denied.status == 403, "viewer_saved_draft")
            foreign_write = foreign.request("POST", "/api/aurora/drafts", body); require(foreign_write.status == 404, "foreign_saved_linked_draft")
            latest = own.json()["item"]
            cleared = admin.request("POST", "/api/aurora/drafts", {**body, "action": "clear", "payload": {}, "revision": latest["revision"]})
            require(cleared.status == 200, "draft_clear_status")
            after_clear = admin.request("GET", path)
            require(after_clear.status == 200 and after_clear.json()["item"]["payload"] == {} and bool(after_clear.json()["item"]["cleared_at"]), "draft_clear_not_confirmed")
            peer_unchanged = peer.request("GET", path)
            require(peer_unchanged.status == 200 and peer_unchanged.json().get("item") == peer_own.json()["item"], "admin_clear_changed_peer_draft")
            peer_cleared = peer.request("POST", "/api/aurora/drafts", {**peer_body, "action": "clear", "payload": {}, "revision": peer_own.json()["item"]["revision"]})
            require(peer_cleared.status == 200, "peer_draft_clear_status")
            return {"status": result.status, "peer_status": peer_saved.status, "stale_status": stale.status, "viewer_status": denied.status, "foreign_status": foreign_write.status, "revision": latest["revision"]}
        self.check("draft_privacy_recovery_and_conflict", private_draft, ("candidate", "peer", "viewer", "foreign"))

        def upload_original():
            data = (self.marker + " original v1\n").encode(); document_id = self.ident("document")
            prior = admin.request("GET", "/api/aurora/documents?id=" + document_id + "&metadata=1")
            require(prior.status in (200, 404), "original_preflight_failed")
            expiry = str(self.day - timedelta(days=2))
            if prior.status == 200:
                previous = prior.json()["item"]
                require(previous.get("content_sha256") == hashlib.sha256(data).hexdigest() and previous.get("candidate_id") == self.ident("candidate"), "existing_original_mismatch")
                expiry = previous.get("expires_on") or ""
            result = admin.upload(document_id, self.ident("candidate"), "synthetic-original.txt", data, expires_on=expiry)
            require(result.status in (200, 201), "original_upload_status")
            again = admin.upload(document_id, self.ident("candidate"), "synthetic-original.txt", data, expires_on=expiry)
            require(again.status == 200 and again.json()["item"]["id"] == document_id, "original_retry_duplicated")
            self.items["document"] = result.json()["item"]; self.bytes[document_id] = data; self.report["ids"]["document"] = document_id
            self.links[document_id] = "candidato:" + self.ident("candidate")
            return {"status": result.status, "repeated_status": again.status, "id": document_id, "bytes": len(data)}
        self.check("original_upload_and_idempotency", upload_original, ("candidate",))

        def versions():
            data = (self.marker + " original v2\n").encode(); document_id = self.ident("document_version")
            prior = admin.request("GET", "/api/aurora/documents?id=" + document_id + "&metadata=1")
            require(prior.status in (200, 404), "version_preflight_failed")
            expiry = str(self.day + timedelta(days=2))
            if prior.status == 200:
                previous = prior.json()["item"]
                require(previous.get("content_sha256") == hashlib.sha256(data).hexdigest() and previous.get("candidate_id") == self.ident("candidate") and previous.get("supersedes_id") == self.ident("document"), "existing_version_mismatch")
                expiry = previous.get("expires_on") or ""
            result = admin.upload(document_id, self.ident("candidate"), "synthetic-version.txt", data, supersedes_id=self.ident("document"), expires_on=expiry)
            require(result.status in (200, 201), "version_upload_status")
            history = admin.request("GET", "/api/aurora/documents?history=" + document_id)
            require(history.status == 200 and {i["id"] for i in history.json()["items"]} == {self.ident("document"), document_id}, "version_history_incomplete")
            metadata = admin.request("GET", "/api/aurora/documents?id=" + document_id + "&metadata=1").json()["item"]
            updated = admin.request("POST", "/api/aurora/operations", {"action": "document", "id": document_id, "updated_at": metadata["updated_at"], "values": {"expires_on": str(self.day + timedelta(days=3))}})
            require(updated.status == 200, "expiry_update_failed")
            self.items["document_version"] = result.json()["item"]; self.bytes[document_id] = data; self.report["ids"]["document_version"] = document_id
            self.links[document_id] = "candidato:" + self.ident("candidate")
            return {"status": result.status, "id": document_id, "versions": 2, "expiry_status": updated.status}
        self.check("document_versions_and_expiry", versions, ("document",))

        def viewer_versions():
            expected_ids = {self.ident("document"), self.ident("document_version")}
            for version_id in expected_ids:
                result = viewer.request("GET", "/api/aurora/documents?history=" + version_id)
                require(result.status == 200 and {item["id"] for item in result.json().get("items", [])} == expected_ids, "viewer_version_history_incomplete")
            signed = viewer.request("GET", "/api/aurora/documents?id=" + self.ident("document"))
            require(signed.status == 200 and isinstance(signed.json().get("url"), str), "viewer_original_url_missing")
            facts = read_signed_original(signed.json()["url"], self.users["viewer"]["workspace_id"], self.ident("document"), self.bytes[self.ident("document")])
            return {**facts, "versions": 2, "signed_url_status": signed.status}
        self.check("viewer_version_history_and_original_download", viewer_versions, ("document", "document_version", "viewer"))

        self.check("create_synthetic_study", lambda: self.create("study", "evaluations", "admin", {
            "candidate_id": self.ident("candidate"), "type": "referencias_laborales", "responsible": self.marker,
            "consent_reference": self.marker + " synthetic authorization", "consent_date": str(self.day),
        }), ("candidate",))

        def study_original():
            document_id = self.ident("study_document"); data = (self.marker + " synthetic study original\n").encode()
            result = admin.upload(document_id, "", "synthetic-study.txt", data, evaluation_id=self.ident("study"), category="Informe sintético")
            require(result.status in (200, 201), "study_original_upload_status")
            metadata = admin.request("GET", "/api/aurora/documents?id=" + document_id + "&metadata=1")
            require(metadata.status == 200 and metadata.json().get("item", {}).get("evaluation_id") == self.ident("study") and metadata.json()["item"].get("candidate_id") is None, "study_original_link_incorrect")
            self.items["study_document"] = result.json()["item"]; self.bytes[document_id] = data
            self.links[document_id] = "evaluacion:" + self.ident("study"); self.report["ids"]["study_document"] = document_id
            return {"status": result.status, "id": document_id, "bytes": len(data)}
        self.check("study_original_in_dossier", study_original, ("study",))

        def attention():
            response = admin.request("GET", "/api/aurora/operations"); require(response.status == 200, "attention_http_status")
            items = response.json().get("items", []); ids = {i["record_id"] for i in items}
            require(self.ident("candidate") in ids and self.ident("agenda") in ids and self.ident("document_version") in ids and self.ident("document") not in ids, "attention_or_superseded_expiry_incorrect")
            require(any(i["record_id"] == self.ident("candidate") and i["overdue"] for i in items), "overdue_notice_missing")
            return {"status": response.status, "items": len(items)}
        self.check("today_week_and_overdue_notices", attention, ("candidate", "agenda", "document_version"))

        def isolation():
            results = [foreign.request("GET", "/api/aurora/candidates?id=" + self.ident("candidate")), foreign.request("GET", "/api/aurora/documents?id=" + self.ident("document") + "&metadata=1"), foreign.request("GET", "/api/aurora/documents?id=" + self.ident("document")), foreign.request("POST", "/api/aurora/dossier/archive", {"candidate_id": self.ident("candidate")})]
            require(all(r.status == 404 for r in results), "foreign_record_or_export_accessible")
            histories = foreign.request("GET", "/api/aurora/documents?history=" + self.ident("document"))
            require(histories.status == 200 and histories.json().get("items") == [], "foreign_version_history_leaked")
            return {"statuses": [r.status for r in results], "history_status": histories.status}
        self.check("foreign_read_export_and_history_denied", isolation, ("candidate", "document", "foreign"))

        def viewer_rules():
            row = self.items["candidate"]
            operation = {"action": "candidate", "id": row["id"], "updated_at": row["updated_at"], "values": {"stage": "archivado", "assigned_account_id": None, "follow_up_on": None, "vacancy_id": None}}
            results = [viewer.request("POST", "/api/aurora/operations", operation), viewer.request("POST", "/api/aurora/candidates", values, request_id=self.ident("viewer_forbidden")), viewer.upload(self.ident("viewer_file"), row["id"], "synthetic-forbidden.txt", b"Synthetic denied")]
            require(all(r.status == 403 for r in results), "viewer_write_not_denied")
            return {"statuses": [r.status for r in results]}
        self.check("viewer_mutations_denied", viewer_rules, ("candidate", "viewer"))

        def first_zip():
            self.resume_large_originals()
            return validate_archive(viewer.request("POST", "/api/aurora/dossier/archive", {"candidate_id": self.ident("candidate")}), self.bytes, self.links)
        self.check("viewer_zip_report_index_hashes", first_zip, ("candidate", "document", "document_version", "study_document", "viewer"))

        def large_original(number: int):
            label = "large_" + str(number); document_id = self.ident(label)
            data = self.large_original_bytes(number); size = len(data)
            result = admin.upload(document_id, self.ident("candidate"), f"synthetic-large-{number}.txt", data)
            require(result.status in (200, 201), "large_original_upload_failed")
            self.items[label] = result.json()["item"]; self.bytes[document_id] = data; self.report["ids"][label] = document_id
            self.links[document_id] = "candidato:" + self.ident("candidate")
            return {"status": result.status, "id": document_id, "bytes": size}
        for number in (1, 2):
            self.check("upload_3mb_original_" + str(number), lambda n=number: large_original(n), ("candidate",))

        def streamed_zip():
            facts = validate_archive(viewer.request("POST", "/api/aurora/dossier/archive", {"candidate_id": self.ident("candidate")}), self.bytes, self.links)
            require(facts["bytes"] > 4.5 * 1024 * 1024, "zip_below_streaming_threshold")
            return facts
        self.check("streamed_zip_over_4_5mb", streamed_zip, ("large_1", "large_2", "study_document", "viewer"))

        def health():
            visible = viewer.request("GET", "/api/aurora/health"); private = admin.request("GET", "/api/aurora/health")
            require(visible.status == private.status == 200, "health_http_status")
            require("backup" not in visible.json() and "backup" in private.json(), "health_backup_role_boundary")
            require("app" in visible.json() and "library" in visible.json(), "general_health_missing")
            return {"viewer_status": visible.status, "admin_status": private.status, "viewer_backup_present": False}
        self.check("health_role_privacy", health, ("admin", "viewer"))
        for role in tuple(self.authenticated):
            def logout(r=role):
                response = self.clients[r].request("DELETE", "/api/aurora/auth"); require(response.status == 200, "logout_http_status")
                return {"status": response.status}
            self.check("logout_" + role, logout)
        self.report["completed_at"] = datetime.now(timezone.utc).isoformat()
        self.report["summary"] = {state: sum(c["result"] == state for c in self.report["checks"]) for state in ("pass", "fail", "blocked")}
        self.flush()
        return not self.report["summary"]["fail"] and not self.report["summary"]["blocked"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--credentials-file", required=True, type=Path)
    parser.add_argument("--report", type=Path, default=Path("docs/evidence/aurora-50/smoke-rh-production.json"))
    parser.add_argument("--allow-temporary-sessions", action="store_true")
    args = parser.parse_args()
    try:
        require(args.credentials_file.stat().st_mode & 0o077 == 0, "private_credentials_file_required")
        config = json.loads(args.credentials_file.read_text(encoding="utf-8"))
        config["allow_temporary_sessions"] = args.allow_temporary_sessions
        smoke = Smoke(config, args.report)
        success = smoke.run()
        print(json.dumps({"result": "pass" if success else "incomplete", "summary": smoke.report["summary"]}))
        return 0 if success else 1
    except Exception as error:
        print(json.dumps({"result": "blocked", "error_type": type(error).__name__}), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
