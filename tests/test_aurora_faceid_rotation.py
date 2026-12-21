"""Offline failure-path tests for the owner-operated maintenance procedure."""
import importlib.util
import io
from pathlib import Path
import unittest
import urllib.error
from unittest.mock import patch

SOURCE = Path(__file__).parents[1] / "scripts/aurora/rotate-faceid-owner.py"
spec = importlib.util.spec_from_file_location("rotation", SOURCE)
rotation = importlib.util.module_from_spec(spec)
spec.loader.exec_module(rotation)
OLD = "11111111-1111-4111-8111-111111111111"
NEW = "22222222-2222-4222-8222-222222222222"


class Face:
    def __init__(self):
        self.key = OLD
        self.puts = 0
        self.uncertain = False
        self.no_change = False
        self.drift = False
        self.old_status = 404

    def call(self, method, path, **kwargs):
        if method == "PUT":
            self.puts += 1
            if not self.no_change:
                self.key = NEW
            if self.uncertain:
                raise rotation.SafeError("No se confirmó la respuesta.")
            return {}
        if kwargs.get("status_only"):
            return 200 if kwargs["headers"]["x-api-key"] == self.key else self.old_status
        return {"id": rotation.MODEL, "name": "FaceID27", "type": "RECOGNITION",
                "apiKey": self.key, "subjectCount": 1,
                "imageCount": 6 if self.puts and self.drift else 5}


class Aurora:
    def __init__(self):
        self.configured = False
        self.fail_save = False
        self.enabled = False
        self.writes = []

    def call(self, method, path, **kwargs):
        if method == "POST":
            self.writes.append(kwargs["payload"])
            if self.fail_save:
                raise rotation.SafeError("HTTP 503")
            self.configured = True
            return {"ok": True}
        return {"settings": {"enabled": self.enabled, "configured": self.configured,
                             "verified_at": "2026-12-21T23:00:00Z" if self.configured else None}}


class RotationTests(unittest.TestCase):
    def run_rotation(self, face=None, aurora=None, resume=False, answer=None):
        return rotation.rotate_and_save(
            face or Face(), aurora or Aurora(), "test-token", "test-password",
            resume=resume, confirm=lambda _: answer if answer is not None else ("GUARDAR" if resume else "ROTAR"),
            report=lambda _: None,
        )

    def test_rotation_preserves_collection_and_only_configures(self):
        face, aurora = Face(), Aurora()
        receipt = self.run_rotation(face, aurora)
        self.assertEqual(face.puts, 1)
        self.assertEqual([w["action"] for w in aurora.writes], ["configure"])
        self.assertEqual(receipt["old_key_http_status"], 404)
        self.assertEqual((receipt["subjects"], receipt["images"]), (1, 5))
        self.assertFalse(receipt["enabled"])
        for secret in (OLD, NEW, "test-password", "test-token"):
            self.assertNotIn(secret, str(receipt))

    def test_timeout_after_committed_put_reconciles_without_retry(self):
        face = Face()
        face.uncertain = True
        self.assertTrue(self.run_rotation(face)["configured"])
        self.assertEqual(face.puts, 1)

    def test_save_failure_then_resume_never_rotates_twice(self):
        face, aurora = Face(), Aurora()
        aurora.fail_save = True
        with self.assertRaises(rotation.SafeError):
            self.run_rotation(face, aurora)
        aurora.fail_save = False
        receipt = self.run_rotation(face, aurora, resume=True)
        self.assertEqual(face.puts, 1)
        self.assertFalse(receipt["rotated_this_run"])
        self.assertIsNone(receipt["old_key_http_status"])

    def test_cancel_has_no_writes(self):
        face, aurora = Face(), Aurora()
        with self.assertRaises(rotation.SafeError):
            self.run_rotation(face, aurora, answer="")
        self.assertEqual(face.puts, 0)
        self.assertEqual(len(aurora.writes), 0)

    def test_active_gateway_blocks_rotation(self):
        face, aurora = Face(), Aurora()
        aurora.enabled = True
        with self.assertRaises(rotation.SafeError):
            self.run_rotation(face, aurora)
        self.assertEqual(face.puts, 0)

    def test_unchanged_key_is_not_retried(self):
        face = Face()
        face.no_change = True
        with self.assertRaises(rotation.SafeError):
            self.run_rotation(face)
        self.assertEqual(face.puts, 1)

    def test_collection_drift_stops_before_vault_write(self):
        face, aurora = Face(), Aurora()
        face.drift = True
        with self.assertRaises(rotation.SafeError):
            self.run_rotation(face, aurora)
        self.assertEqual(len(aurora.writes), 0)

    def test_old_key_still_accepted_does_not_report_success(self):
        face = Face()
        face.old_status = 200
        with self.assertRaises(rotation.SafeError):
            self.run_rotation(face)

    def test_unexpected_model_rejected(self):
        data = Face().call("GET", rotation.MODEL_PATH)
        data["id"] = "unexpected"
        with self.assertRaises(rotation.SafeError):
            rotation.model_data(data)

    def test_transport_does_not_follow_redirects_or_expose_error_body(self):
        self.assertIsNone(rotation.NoRedirect().redirect_request(None, None, 307, "", {}, "https://other.invalid"))
        client = rotation.Client(rotation.FACE)
        error = urllib.error.HTTPError(rotation.FACE, 401, "private-details", {}, io.BytesIO(NEW.encode()))
        with patch.object(client.opener, "open", side_effect=error):
            with self.assertRaises(rotation.SafeError) as caught:
                client.call("GET", "/admin/test")
        self.assertNotIn(NEW, str(caught.exception))
        self.assertNotIn("private-details", str(caught.exception))

    def test_arbitrary_origin_is_rejected(self):
        with self.assertRaises(rotation.SafeError):
            rotation.Client("https://other.invalid")


if __name__ == "__main__":
    unittest.main()
