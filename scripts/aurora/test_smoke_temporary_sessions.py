"""Offline contracts for temporary QA credentials and artifact selection."""
import contextlib
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

SPEC = importlib.util.spec_from_file_location("temporary_session_qa", Path(__file__).with_name("temporary-session-qa.py"))
module = importlib.util.module_from_spec(SPEC); sys.modules[SPEC.name] = module; SPEC.loader.exec_module(module)

class TemporarySessionContracts(unittest.TestCase):
    def test_seed_exposes_only_hashes_and_has_distinct_short_lived_phase_tokens(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); folder = root / "private"; output = root / "output"
            with patch.dict(os.environ, {"GITHUB_RUN_ID": "12345", "GITHUB_RUN_ATTEMPT": "2", "GITHUB_OUTPUT": str(output)}), contextlib.redirect_stdout(io.StringIO()):
                module.prepare(folder)
            manifest = json.loads((folder / "manifest.json").read_text())
            public = output.read_text()
            tokens = []
            for phase in module.PHASES:
                file = folder / (phase + ".json"); self.assertEqual(file.stat().st_mode & 0o777, 0o600)
                config = module.read_private(file)
                for role in module.smoke.ROLES:
                    user = config["users"][role]; token = user["session_token"]; tokens.append(token)
                    self.assertNotIn(token, public)
                    self.assertEqual(hashlib.sha256(token.encode()).hexdigest(), manifest["users"][role]["token_hashes"][phase])
                    self.assertEqual(user["password"], manifest["password_placeholder"])
                    self.assertEqual(user["id"], manifest["users"][role]["id"])
            self.assertEqual(len(set(tokens)), 12)
            self.assertEqual(len({u["workspace_id"] for u in manifest["users"].values()}), 2)
            self.assertTrue(manifest["password_placeholder"].startswith("qa50-session-only:"))
            self.assertEqual(manifest["credential_version"], hashlib.sha256(manifest["password_placeholder"].encode()).hexdigest())

    def test_private_configuration_requires_owner_only_permissions(self):
        with tempfile.TemporaryDirectory() as temporary:
            file = Path(temporary) / "unsafe.json"
            file.write_text(json.dumps({"base_url": module.ORIGIN, "auth_mode": "temporary_sessions"})); file.chmod(0o644)
            with self.assertRaisesRegex(ValueError, "private_config_required"):
                module.read_private(file)

    def test_artifact_scan_rejects_any_opaque_token(self):
        previous = Path.cwd()
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); os.chdir(root)
            try:
                folder = root / "private"; folder.mkdir(); reports = root / "reports"; reports.mkdir()
                config = {"base_url": module.ORIGIN, "auth_mode": "temporary_sessions", "users": {"admin": {"session_token": "e" * 64}}}
                module.write_private(folder / "ui.json", config)
                (reports / "invalid.json").write_text(json.dumps({"unexpected": "e" * 64}))
                with self.assertRaisesRegex(ValueError, "artifact_contains_session_token"):
                    module.prepare_artifact(folder, reports)
                self.assertTrue((folder / "ui.json").exists())
            finally:
                os.chdir(previous)

if __name__ == "__main__":
    unittest.main()
