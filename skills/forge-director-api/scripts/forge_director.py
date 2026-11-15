#!/usr/bin/env python3
"""Operate only an existing ForgeKit director scene. Python 3.10+, standard library."""

import argparse
import hashlib
import http.client
import json
import math
import os
from pathlib import Path
import sys
from urllib import error, request
from urllib.parse import urlencode, urljoin, urlsplit
from uuid import UUID


API_BASE_URL = "https://forgekit.cn/api/workbench/agent"
KEY_ENV = "FORGE_WORKBENCH_API_KEY"
BODY_LIMIT = 2 * 1024 * 1024
MODEL_LIMIT = 20 * 1024 * 1024


class CliError(Exception):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def emit(value, stream=None):
    text = json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False)
    token = os.environ.get(KEY_ENV, "").strip()
    if token:
        text = text.replace(token, "[REDACTED]")
    print(text, file=sys.stdout if stream is None else stream)


class DirectorClient:
    def __init__(self, timeout=30):
        self.token = os.environ.get(KEY_ENV, "").strip()
        if not self.token:
            raise CliError(f"请在调用进程环境中配置 {KEY_ENV}。")
        if any(char.isspace() for char in self.token):
            raise CliError(f"{KEY_ENV} 格式无效，不能包含空白字符。")
        self.timeout = timeout
        self.opener = request.build_opener(NoRedirect())

    def scene(self, method, project_id, payload=None):
        if method not in ("GET", "PATCH"):
            raise CliError("仅支持读取或保存已有项目的场景。")
        project_id = identifier(project_id)
        return self._request(method, f"/projects/{project_id}/scene", payload)

    def resources(self, options=None):
        query = urlencode(options or {})
        return self._request("GET", "/resources" + ("?" + query if query else ""))

    def _request(self, method, path, payload=None):
        headers = {"Authorization": f"Bearer {self.token}", "Accept": "application/json"}
        data = None
        if payload is not None:
            try:
                data = json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")
            except (TypeError, ValueError) as exc:
                raise CliError("请求内容必须是有效 JSON。") from exc
            if len(data) > BODY_LIMIT:
                raise CliError("JSON 请求超过 2 MiB。")
            headers["Content-Type"] = "application/json"
        req = request.Request(f"{API_BASE_URL}{path}", data=data, headers=headers, method=method)
        try:
            with self.opener.open(req, timeout=self.timeout) as response:
                content_type = response.headers.get_content_type()
                content = response.read()
        except error.HTTPError as exc:
            with exc:
                message = f"HTTP {exc.code}"
                if 300 <= exc.code < 400:
                    message += "：固定服务地址返回重定向，已停止请求。"
                else:
                    try:
                        detail = json.loads(exc.read(65536)).get("error")
                        if isinstance(detail, str):
                            message += ": " + detail[:600]
                    except (ValueError, AttributeError):
                        pass
                raise CliError(message, exc.code) from exc
        except (error.URLError, OSError, http.client.HTTPException) as exc:
            raise CliError("网络请求失败或超时；写入结果可能不确定，请先读取核对，不要盲目重试。") from exc
        if content_type != "application/json":
            raise CliError("服务没有返回 JSON，请检查接口是否已部署。")
        try:
            return json.loads(content)
        except (ValueError, UnicodeError) as exc:
            raise CliError("服务返回的 JSON 无法解析。") from exc

    def model(self, resources):
        asset = resources.get("asset", {})
        location = asset.get("url")
        digest, expected_size = asset.get("sha256"), asset.get("bytes")
        if (not isinstance(location, str) or not isinstance(digest, str)
                or len(digest) != 64 or any(char not in "0123456789abcdef" for char in digest)
                or not isinstance(expected_size, int) or isinstance(expected_size, bool)
                or not 1 <= expected_size <= MODEL_LIMIT):
            raise CliError("资源接口没有返回有效的模型地址、大小及 SHA-256。")
        base = urlsplit(API_BASE_URL)
        url = urljoin(f"{base.scheme}://{base.netloc}/", location)
        target = urlsplit(url)
        if (target.scheme != base.scheme or target.netloc != base.netloc
                or target.username or target.password or target.query or target.fragment
                or not target.path.startswith("/models/director/") or not target.path.endswith(".glb")
                or "%" in target.path or ".." in target.path.split("/")):
            raise CliError("模型地址必须位于固定服务的 /models/director/ 下。")
        # Model assets are public: never send a Bearer header outside the Agent API.
        req = request.Request(url, headers={"Accept": "model/gltf-binary, application/octet-stream"})
        try:
            with self.opener.open(req, timeout=self.timeout) as response:
                content = response.read(MODEL_LIMIT + 1)
        except error.HTTPError as exc:
            with exc:
                raise CliError("模型下载失败；重定向不会继续跟随。", exc.code) from exc
        except (error.URLError, OSError, http.client.HTTPException) as exc:
            raise CliError("模型下载失败或超时。") from exc
        if (len(content) != expected_size or len(content) > MODEL_LIMIT
                or content[:8] != b"glTF\x02\x00\x00\x00"
                or hashlib.sha256(content).hexdigest() != digest):
            raise CliError("模型大小、格式或 SHA-256 校验不通过，未保存文件。")
        return content, url


def identifier(value):
    try:
        return str(UUID(value))
    except (ValueError, TypeError, AttributeError) as exc:
        raise argparse.ArgumentTypeError("请使用导演台顶部复制的项目 UUID。") from exc


def positive_int(value):
    number = int(value)
    if number < 1:
        raise argparse.ArgumentTypeError("必须为正整数。")
    return number


def positive_timeout(value):
    number = float(value)
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("超时必须为有限的正数。")
    return number


def actor_height(value):
    number = positive_timeout(value)
    if not .1 <= number <= 10:
        raise argparse.ArgumentTypeError("身高须在 0.1 到 10 米之间。")
    return number


def actor_color(value):
    if len(value) != 7 or value[0] != "#" or any(char not in "0123456789abcdefABCDEF" for char in value[1:]):
        raise argparse.ArgumentTypeError("颜色须为六位十六进制颜色。")
    return value


def resource_data(result):
    data = result.get("data") if isinstance(result, dict) else None
    if (not isinstance(data, dict) or data.get("resourceSchemaVersion") not in (1, 2)
            or not isinstance(data.get("resourceRevision"), str) or not data["resourceRevision"]
            or not isinstance(data.get("actorRig"), dict) or not isinstance(data.get("asset"), dict)
            or not isinstance(data.get("bodyProfiles"), list) or not isinstance(data.get("poses"), list)):
        raise CliError("资源接口响应格式不支持，请检查接口是否已部署及 skill 版本。")
    return data


def director_document(path):
    try:
        if path == "-":
            raw = sys.stdin.read(BODY_LIMIT + 1)
        else:
            with Path(path).open("rb") as source:
                raw = source.read(BODY_LIMIT + 1)
        if isinstance(raw, bytes):
            if len(raw) > BODY_LIMIT:
                raise CliError("场景文件超过 2 MiB。")
            raw = raw.decode("utf-8-sig")
        elif len(raw.encode("utf-8")) > BODY_LIMIT:
            raise CliError("场景文件超过 2 MiB。")
        document = json.loads(raw)
        json.dumps(document, allow_nan=False)
    except (OSError, ValueError, UnicodeError) as exc:
        raise CliError("请提供有效的 UTF-8 场景 JSON 文件；--file - 可读取 stdin。") from exc
    if (not isinstance(document, dict) or document.get("version") != 2
            or document.get("fps") != 24 or not isinstance(document.get("elements"), list)
            or not isinstance(document.get("shots"), list) or not document["shots"]):
        raise CliError("请提供原始 version=2 / fps=24 场景 document；不要提交 data 或 scene 包装。")
    return document


def save_file(path, content):
    target = Path(path)
    try:
        target.parent.mkdir(parents=True, exist_ok=True)
        with target.open("xb") as stream:
            stream.write(content)
    except FileExistsError as exc:
        raise CliError("输出文件已存在，请选择新文件，避免覆盖本地草稿。") from exc
    except OSError as exc:
        raise CliError("无法保存输出文件，请检查路径和权限。") from exc
    return {"data": {"path": str(target.resolve()), "bytes": len(content)}}


def build_parser():
    parser = argparse.ArgumentParser(description=f"ForgeKit 3D 导演台；固定地址 {API_BASE_URL}；仅从环境读取 {KEY_ENV}。")
    parser.add_argument("--timeout", type=positive_timeout, default=30)
    actions = parser.add_subparsers(dest="action", required=True)
    get = actions.add_parser("get", help="读取本人已存在项目的场景，不枚举项目")
    get.add_argument("id", type=identifier)
    get.add_argument("--output", help="将原始场景 document 写入新 UTF-8 JSON 文件")
    save = actions.add_parser("save", help="提交完整场景 document 和读取时的版本")
    save.add_argument("id", type=identifier)
    save.add_argument("--revision", type=positive_int, required=True)
    save.add_argument("--file", required=True, help="原始场景 document JSON 文件；- 表示 stdin")
    resources = actions.add_parser("resources", help="读取服务端人物骨架、姿态、体型和几何定义，无需项目 ID")
    resources.add_argument("--body-type", choices=("standard", "heavy", "slim", "short", "tall"))
    resources.add_argument("--pose", help="姿态 ID；可先读取默认资源的 poses 目录")
    resources.add_argument("--height", type=actor_height, help="人物身高（米）")
    resources.add_argument("--color", type=actor_color)
    resources.add_argument("--motion-phase", type=float, help="步态周期位置；非负有限数，由服务端校验")
    resources.add_argument("--motion-speed", type=float, help="人物局部移动速度（米/秒，0–20）；用于标定步幅")
    resources.add_argument("--motion-stride", type=float, help="完整左右步态周期的移动距离（米，0.01–100）")
    resources.add_argument("--motion-weight", type=float, help="起停混合权重（0–1）")
    resources.add_argument("--motion", choices=("walk", "run"), help="路径运动类型")
    resources.add_argument("--output", help="将资源 data 写入新的 UTF-8 JSON 文件")
    model = actions.add_parser("model", help="按资源接口的地址下载当前 GLB，校验 SHA-256，无需项目 ID")
    model.add_argument("--output", required=True, help="新的 .glb 输出文件，不覆盖已有文件")
    return parser


def execute(args):
    client = DirectorClient(args.timeout)
    if args.action in ("resources", "model"):
        options = {}
        if args.action == "resources":
            for flag, field in (("body_type", "bodyType"), ("pose", "poseId"), ("height", "heightM"),
                                ("color", "color"), ("motion_phase", "motionPhase"),
                                ("motion_speed", "motionSpeedMps"), ("motion_stride", "motionStrideM"),
                                ("motion_weight", "motionWeight"), ("motion", "motion")):
                value = getattr(args, flag)
                if value is not None:
                    options[field] = value
            for field, minimum, maximum in (("motionPhase", 0, 1000000), ("motionSpeedMps", 0, 20),
                                             ("motionStrideM", .01, 100), ("motionWeight", 0, 1)):
                if field in options and (not math.isfinite(options[field]) or not minimum <= options[field] <= maximum):
                    raise CliError(f"{field} 须为 {minimum} 到 {maximum} 的有限数。")
        result = client.resources(options)
        data = resource_data(result)
        if args.action == "model":
            content, url = client.model(data)
            saved = save_file(args.output, content)
            saved["data"].update({"url": url, "sha256": data["asset"]["sha256"], "resourceRevision": data["resourceRevision"]})
            return saved
        if args.output:
            saved = save_file(args.output, json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False).encode("utf-8"))
            saved["data"].update({"resourceRevision": data["resourceRevision"], "resourceSchemaVersion": data["resourceSchemaVersion"]})
            return saved
        return result
    if args.action == "save":
        return client.scene("PATCH", args.id, {"revision": args.revision, "document": director_document(args.file)})
    result = client.scene("GET", args.id)
    if args.output:
        scene = result.get("data") if isinstance(result, dict) else None
        if (not isinstance(scene, dict) or not isinstance(scene.get("document"), dict)
                or not isinstance(scene.get("revision"), int) or isinstance(scene["revision"], bool)
                or scene["revision"] < 1 or scene.get("projectId") != args.id):
            raise CliError("服务没有返回指定项目的有效场景，未保存文件。")
        saved = save_file(args.output, json.dumps(scene["document"], ensure_ascii=False, indent=2, allow_nan=False).encode("utf-8"))
        saved["data"].update({"projectId": args.id, "sceneId": scene.get("id"), "revision": scene["revision"]})
        return saved
    return result


def main(argv=None):
    args = build_parser().parse_args(argv)
    try:
        emit(execute(args))
        return 0
    except CliError as exc:
        result = {"error": str(exc)}
        if exc.status is not None:
            result["status"] = exc.status
        emit(result, sys.stderr)
        return 1
    except (ValueError, UnicodeError) as exc:
        emit({"error": "输入或响应中存在无效的 JSON 数值或文本编码。"}, sys.stderr)
        return 1


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    raise SystemExit(main())
