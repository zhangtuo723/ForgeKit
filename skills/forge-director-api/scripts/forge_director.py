#!/usr/bin/env python3
"""Operate only an existing ForgeKit director scene. Python 3.10+, standard library."""

import argparse
import http.client
import json
import math
import os
from pathlib import Path
import sys
from urllib import error, request
from uuid import UUID


API_BASE_URL = "https://forgekit.cn/api/workbench/agent"
KEY_ENV = "FORGE_WORKBENCH_API_KEY"
BODY_LIMIT = 2 * 1024 * 1024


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
        req = request.Request(f"{API_BASE_URL}/projects/{project_id}/scene", data=data, headers=headers, method=method)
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
    return parser


def execute(args):
    client = DirectorClient(args.timeout)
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
