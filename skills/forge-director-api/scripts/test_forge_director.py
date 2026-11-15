"""Offline CLI checks using a loopback HTTP server and synthetic credentials."""

from contextlib import redirect_stderr, redirect_stdout
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import io
import hashlib
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from urllib.parse import parse_qs, urlsplit
from unittest.mock import patch

import forge_director as cli


TEST_KEY = "fg_agent_" + "a" * 64
WORKBENCH_KEY = "fg_workbench_" + "b" * 64
RECORD_ID = "12345678-1234-4234-8234-123456789abc"
SCENE_ID = "12345678-1234-4234-8234-123456789abd"
DIRECTOR_DOCUMENT = {
    "version": 2, "fps": 24, "name": "场景 01", "backgroundColor": "#10131b",
    "groundColor": "#272a31", "showGround": True, "showGrid": True, "elements": [],
    "shots": [{
        "id": "shot-1", "name": "镜头 01", "durationSec": 5, "aspectRatio": "16:9",
        "position": {"x": 0, "y": 2.3, "z": 7.5}, "target": {"x": 0, "y": 1, "z": 0},
        "fov": 45, "rollDeg": 0, "cameraMove": "static", "cameraKeyframes": [{
            "id": "frame-1", "frame": 0, "position": {"x": 0, "y": 2.3, "z": 7.5},
            "target": {"x": 0, "y": 1, "z": 0}, "fov": 45, "interpolation": "smooth",
        }], "actorTracks": [], "cameraConstraint": {"mode": "free",
            "targetOffset": {"x": 0, "y": 1.45, "z": 0}, "followOffset": {"x": 0, "y": 1.8, "z": -4}},
        "locked": False,
    }], "activeShotId": "shot-1", "updatedAt": 1,
}
MODEL_BYTES = b"glTF\x02\x00\x00\x00" + b"model-test-content"
RESOURCES = {
    "resourceSchemaVersion": 1, "resourceRevision": "resource-test-v1",
    "actorRig": {"poseId": "stand", "bodyType": "standard"},
    "bodyProfiles": [{"id": "standard"}], "poses": [{"id": "stand"}],
    "asset": {"url": "/models/director/mannequin.glb", "bytes": len(MODEL_BYTES),
              "sha256": hashlib.sha256(MODEL_BYTES).hexdigest()},
}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def handle_request(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.server.calls.append((self.command, self.path, dict(self.headers), body))
        if self.path.startswith("/models/director/"):
            self.send_response(307 if self.server.model_redirect else 200)
            if self.server.model_redirect:
                self.send_header("Location", self.server.model_redirect)
            self.send_header("Content-Type", "model/gltf-binary")
            self.end_headers()
            self.wfile.write(self.server.model_bytes)
            return
        if self.server.redirect:
            self.send_response(307)
            self.send_header("Location", self.server.redirect)
            self.end_headers()
            return
        if self.server.status != 200:
            self.send_response(self.server.status)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": self.server.message}).encode())
            return
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        result = ({"data": self.server.resources} if self.path.startswith("/api/workbench/agent/resources") else
                  self.server.director_result or {"data": {"id": SCENE_ID, "projectId": RECORD_ID,
                  "name": "场景 01", "revision": 9, "document": DIRECTOR_DOCUMENT}})
        content = json.dumps(result).encode()
        self.end_headers()
        self.wfile.write(content)

    do_GET = do_POST = do_PATCH = do_DELETE = handle_request


class CliTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join()

    def setUp(self):
        self.server.calls = []
        self.server.status = 200
        self.server.redirect = None
        self.server.message = "failed"
        self.server.director_result = None
        self.server.resources = json.loads(json.dumps(RESOURCES))
        self.server.model_bytes = MODEL_BYTES
        self.server.model_redirect = None
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.folder = Path(self.directory.name)
        self.base = f"http://127.0.0.1:{self.server.server_port}/api/workbench/agent"
        # Only the test changes the constant; the shipped CLI has no address override.
        self.base_patch = patch.object(cli, "API_BASE_URL", self.base)
        self.base_patch.start()
        self.addCleanup(self.base_patch.stop)
        self.env_patch = patch.dict(os.environ, {"FORGE_API_KEY": TEST_KEY, "FORGE_WORKBENCH_API_KEY": WORKBENCH_KEY})
        self.env_patch.start()
        self.addCleanup(self.env_patch.stop)

    def run_cli(self, *args):
        stdout, stderr = io.StringIO(), io.StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            code = cli.main(list(args))
        return code, stdout.getvalue(), stderr.getvalue()

    def test_help_without_credentials(self):
        with patch.dict(os.environ, {"FORGE_WORKBENCH_API_KEY": "", "FORGE_API_KEY": ""}), \
                self.assertRaises(SystemExit) as raised, redirect_stdout(io.StringIO()):
            cli.main(["--help"])
        self.assertEqual(raised.exception.code, 0)

    def test_director_rejects_studio_resources(self):
        for name in ("overview", "scripts", "characters", "assets", "openapi"):
            with self.assertRaises(SystemExit) as raised, redirect_stderr(io.StringIO()):
                cli.main([name])
            self.assertEqual(raised.exception.code, 2)
        self.assertEqual(self.server.calls, [])

    def test_redirect_never_forwards_workbench_token(self):
        self.server.redirect = "https://example.com/collect"
        code, out, err = self.run_cli("get", RECORD_ID)
        self.assertEqual(code, 1)
        self.assertEqual(len(self.server.calls), 1)
        self.assertNotIn(WORKBENCH_KEY, out + err)

    def test_director_get_uses_independent_key_and_explicit_project_only(self):
        code, out, err = self.run_cli("get", RECORD_ID)
        self.assertEqual(code, 0, err)
        self.assertEqual(json.loads(out)["data"]["document"], DIRECTOR_DOCUMENT)
        method, path, headers, body = self.server.calls[0]
        self.assertEqual((method, path), ("GET", "/api/workbench/agent/projects/" + RECORD_ID + "/scene"))
        self.assertEqual(headers["Authorization"], "Bearer " + WORKBENCH_KEY)
        self.assertNotIn("Cookie", headers)
        self.assertNotIn("Origin", headers)
        self.assertEqual(body, b"")
        self.assertNotIn(WORKBENCH_KEY, out + err)

    def test_director_missing_dedicated_key_never_falls_back_to_studio(self):
        with patch.dict(os.environ, {"FORGE_WORKBENCH_API_KEY": ""}):
            code, out, err = self.run_cli("get", RECORD_ID)
        self.assertEqual(code, 1)
        self.assertIn("FORGE_WORKBENCH_API_KEY", err)
        self.assertEqual(self.server.calls, [])
        self.assertNotIn(WORKBENCH_KEY, out + err)

    def test_director_document_file_round_trip_and_no_overwrite(self):
        target = self.folder / "scene.json"
        code, out, err = self.run_cli("get", RECORD_ID, "--output", str(target))
        self.assertEqual(code, 0, err)
        self.assertEqual(json.loads(target.read_text(encoding="utf-8")), DIRECTOR_DOCUMENT)
        info = json.loads(out)["data"]
        self.assertEqual((info["projectId"], info["sceneId"], info["revision"]), (RECORD_ID, SCENE_ID, 9))
        self.assertEqual(info["bytes"], target.stat().st_size)
        document = json.loads(target.read_text(encoding="utf-8"))
        document["name"] = "保留全部场景字段与原始 ID"
        target.write_text(json.dumps(document, ensure_ascii=False), encoding="utf-8")
        code, _, err = self.run_cli("save", RECORD_ID, "--revision", "9", "--file", str(target))
        self.assertEqual(code, 0, err)
        method, path, _, body = self.server.calls[-1]
        self.assertEqual(method, "PATCH")
        self.assertEqual(path, "/api/workbench/agent/projects/" + RECORD_ID + "/scene")
        self.assertEqual(json.loads(body), {"revision": 9, "document": document})
        before = target.read_bytes()
        code, _, _ = self.run_cli("get", RECORD_ID, "--output", str(target))
        self.assertEqual(code, 1)
        self.assertEqual(target.read_bytes(), before)

    def test_director_has_no_project_management_or_address_override(self):
        for action in ("list", "create", "delete", "update"):
            with self.subTest(action=action), self.assertRaises(SystemExit) as raised, redirect_stderr(io.StringIO()):
                cli.main([action, RECORD_ID])
            self.assertEqual(raised.exception.code, 2)
        for options in (["save", RECORD_ID, "--file", "scene.json"],
                        ["get", "not-a-uuid"],
                        ["--base-url", "https://example.com", "get", RECORD_ID]):
            with self.assertRaises(SystemExit) as raised, redirect_stderr(io.StringIO()):
                cli.main(options)
            self.assertEqual(raised.exception.code, 2)
        self.assertEqual(self.server.calls, [])

    def test_director_rejects_wrappers_and_nonfinite_json_before_network(self):
        inputs = [{"data": {"document": DIRECTOR_DOCUMENT}}, {"document": DIRECTOR_DOCUMENT},
                  {**DIRECTOR_DOCUMENT, "fps": 30}, {**DIRECTOR_DOCUMENT, "shots": []},
                  {**DIRECTOR_DOCUMENT, "updatedAt": float("nan")}]
        source = self.folder / "invalid.json"
        for document in inputs:
            with self.subTest(document_keys=list(document)):
                source.write_text(json.dumps(document), encoding="utf-8")
                code, _, _ = self.run_cli("save", RECORD_ID, "--revision", "9", "--file", str(source))
                self.assertEqual(code, 1)
        self.assertEqual(self.server.calls, [])

    def test_director_uses_two_mib_bound_and_stdin(self):
        document = json.loads(json.dumps(DIRECTOR_DOCUMENT))
        document["shots"] = []
        for i in range(100):
            shot = json.loads(json.dumps(DIRECTOR_DOCUMENT["shots"][0]))
            shot["id"] = f"shot-{i}"
            shot["notes"] = "场" * 5000
            document["shots"].append(shot)
        document["activeShotId"] = "shot-0"
        with patch("sys.stdin", io.StringIO(json.dumps(document, ensure_ascii=False))):
            code, _, err = self.run_cli("save", RECORD_ID, "--revision", "9", "--file", "-")
        self.assertEqual(code, 0, err)
        self.assertGreater(len(self.server.calls[-1][3]), 1024 * 1024)
        before = len(self.server.calls)
        document["name"] = "x" * (2 * 1024 * 1024)
        with patch("sys.stdin", io.StringIO(json.dumps(document))):
            code, _, _ = self.run_cli("save", RECORD_ID, "--revision", "9", "--file", "-")
        self.assertEqual(code, 1)
        self.assertEqual(len(self.server.calls), before)

    def test_director_auth_missing_records_and_conflict_do_not_retry(self):
        source = self.folder / "draft.json"
        source.write_text(json.dumps(DIRECTOR_DOCUMENT), encoding="utf-8")
        before = source.read_bytes()
        for status in (401, 403, 404, 409, 500):
            with self.subTest(status=status):
                self.server.calls = []
                self.server.status = status
                self.server.message = "failure " + WORKBENCH_KEY
                code, out, err = self.run_cli("save", RECORD_ID, "--revision", "9", "--file", str(source))
                self.assertEqual(code, 1)
                self.assertEqual(json.loads(err)["status"], status)
                self.assertEqual(len(self.server.calls), 1)
                self.assertEqual(source.read_bytes(), before)
                self.assertNotIn(WORKBENCH_KEY, out + err)

    def test_director_get_wrong_project_is_not_written(self):
        self.server.director_result = {"data": {"projectId": SCENE_ID, "revision": 9, "document": DIRECTOR_DOCUMENT}}
        target = self.folder / "wrong.json"
        code, _, _ = self.run_cli("get", RECORD_ID, "--output", str(target))
        self.assertEqual(code, 1)
        self.assertFalse(target.exists())

    def test_resources_outside_project_with_variants_and_safe_output(self):
        target = self.folder / "resources.json"
        # Simulate calling the installed skill from an unrelated directory.
        previous = Path.cwd()
        try:
            os.chdir(self.folder)
            code, out, err = self.run_cli("resources", "--body-type", "slim", "--pose", "sit-read",
                "--height", "1.7", "--color", "#336699", "--motion-phase", "0.25", "--output", str(target))
        finally:
            os.chdir(previous)
        self.assertEqual(code, 0, err)
        self.assertEqual(json.loads(target.read_text(encoding="utf-8")), self.server.resources)
        method, path, headers, body = self.server.calls[-1]
        parsed = urlsplit(path)
        self.assertEqual((method, parsed.path, body), ("GET", "/api/workbench/agent/resources", b""))
        self.assertEqual(parse_qs(parsed.query), {"bodyType": ["slim"], "poseId": ["sit-read"], "heightM": ["1.7"], "color": ["#336699"], "motionPhase": ["0.25"]})
        self.assertEqual(headers["Authorization"], "Bearer " + WORKBENCH_KEY)
        self.assertNotIn("Cookie", headers)
        self.assertEqual(json.loads(out)["data"]["resourceRevision"], RESOURCES["resourceRevision"])
        before = target.read_bytes()
        self.assertEqual(self.run_cli("resources", "--output", str(target))[0], 1)
        self.assertEqual(before, target.read_bytes())

    def test_model_download_is_public_and_sha256_verified(self):
        target = self.folder / "person.glb"
        code, out, err = self.run_cli("model", "--output", str(target))
        self.assertEqual(code, 0, err)
        self.assertEqual(target.read_bytes(), MODEL_BYTES)
        self.assertEqual(len(self.server.calls), 2)
        self.assertEqual(self.server.calls[0][1], "/api/workbench/agent/resources")
        self.assertEqual(self.server.calls[1][1], "/models/director/mannequin.glb")
        self.assertNotIn("Authorization", self.server.calls[1][2])
        self.assertNotIn(WORKBENCH_KEY, out + err)
        self.server.model_bytes = MODEL_BYTES + b"modified"
        invalid = self.folder / "invalid.glb"
        self.assertEqual(self.run_cli("model", "--output", str(invalid))[0], 1)
        self.assertFalse(invalid.exists())

    def test_resources_distance_driven_motion_options_and_bounds(self):
        self.server.resources["resourceSchemaVersion"] = 2
        code, out, err = self.run_cli("resources", "--pose", "walk", "--motion-phase", "1.25",
            "--motion-speed", "0.95", "--motion-stride", "1.15", "--motion-weight", "0.6", "--motion", "walk")
        self.assertEqual(code, 0, err)
        self.assertEqual(json.loads(out)["data"]["resourceSchemaVersion"], 2)
        query = parse_qs(urlsplit(self.server.calls[-1][1]).query)
        self.assertEqual(query, {"poseId": ["walk"], "motionPhase": ["1.25"], "motionSpeedMps": ["0.95"],
            "motionStrideM": ["1.15"], "motionWeight": ["0.6"], "motion": ["walk"]})
        self.assertNotIn(WORKBENCH_KEY, out + err)
        self.server.calls = []
        for flag, values in (("--motion-speed", ("nan", "inf", "-0.1", "20.1")),
                             ("--motion-stride", ("nan", "0", "0.009", "100.1")),
                             ("--motion-weight", ("nan", "inf", "-0.01", "1.01"))):
            for value in values:
                self.assertEqual(self.run_cli("resources", flag, value)[0], 1)
        self.assertEqual(self.server.calls, [])

    def test_model_refuses_foreign_urls_and_redirects_without_leaking_key(self):
        target = self.folder / "unsafe.glb"
        for url in ("https://example.com/asset.glb", "/models/director/../secret.glb",
                    "/models/director/%2e%2e/secret.glb", "/other/model.glb", "/models/director/model.glb?token=x"):
            self.server.resources["asset"]["url"] = url
            self.server.calls = []
            code, out, err = self.run_cli("model", "--output", str(target))
            self.assertEqual(code, 1)
            self.assertEqual(len(self.server.calls), 1)
            self.assertFalse(target.exists())
            self.assertNotIn(WORKBENCH_KEY, out + err)
        self.server.resources = json.loads(json.dumps(RESOURCES))
        self.server.model_redirect = "https://example.com/collect"
        self.server.calls = []
        self.assertEqual(self.run_cli("model", "--output", str(target))[0], 1)
        self.assertEqual(len(self.server.calls), 2)
        self.assertNotIn("Authorization", self.server.calls[1][2])
        self.assertFalse(target.exists())

    def test_resources_missing_key_bad_response_and_invalid_phase_make_no_file(self):
        target = self.folder / "bad.json"
        with patch.dict(os.environ, {"FORGE_WORKBENCH_API_KEY": ""}):
            self.assertEqual(self.run_cli("resources")[0], 1)
        self.assertEqual(self.server.calls, [])
        for phase in ("nan", "inf", "-1", "1000001"):
            self.assertEqual(self.run_cli("resources", "--motion-phase", phase)[0], 1)
        self.assertEqual(self.server.calls, [])
        self.server.resources = {"resourceSchemaVersion": 999}
        self.assertEqual(self.run_cli("resources", "--output", str(target))[0], 1)
        self.assertFalse(target.exists())


if __name__ == "__main__":
    unittest.main()
