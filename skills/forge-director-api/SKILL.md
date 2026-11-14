---
name: forge-director-api
description: 通过个人工作台 Agent Token，按用户提供的已有项目 ID 读取和搭建 ForgeKit 3D 导演台场景，包括角色、白模、相机、关键帧和运动路径。用于导演台创作与连接排查；不管理工作台项目、账户或 Token，不操作 Studio 剧本和人物资产。
---

# ForgeKit 导演台 Agent 接入

使用随附的 [Python CLI](scripts/forge_director.py) 操作用户自己账号下已创建项目的场景。要求 Python 3.10+，只用标准库，无需安装依赖。

## 认证与目标

- 用户先用邮箱注册并登录 3D 工作台，在 `/workbench/integrations` 创建自己的 Agent Token，并配置到调用进程环境的 `FORGE_WORKBENCH_API_KEY`。完整 Token 仅显示一次，不能通过 API 找回。
- 本 skill 只读取 `FORGE_WORKBENCH_API_KEY`，不读取或回退到 Studio 的密钥。工作台 Token 不能访问 Studio 剧本、人物或图片；Studio Token 也不能代替工作台 Token。
- 地址固定为 `https://forgekit.cn/api/workbench/agent`，已写在脚本中，无需地址环境变量。Bearer 请求不需要登录 Cookie、邮箱、密码或用户 ID。只读 Token 只能 GET，读写 Token 可 PATCH，服务端始终检查 Token 与项目属于同一账号。
- 用户从导演台顶部复制已有项目 ID。Agent 只能读取和保存该场景，不能列出、新建、重命名、归档或删除项目，也不代替用户注册、登录或创建 Token。没有明确项目 ID 时请用户提供，不搜索、猜测或创建替代项目。
- 脚本拒绝重定向，不读取 `.env.local` 或服务端凭证，不接受命令行密钥。不要把 Token 写入文件、命令字面量、日志或回复，不输出整个环境。

## 读取、搭建和保存

开始搭建角色、白模、机位、关键帧或人物路径前，阅读 [场景字段与坐标说明](references/director.md)。先读取当前场景，不调用 Studio 统计或项目列表来探测连接。

```bash
python scripts/forge_director.py get PROJECT_ID --output scene.json
# 保留基准 scene.json，将用户要求的改动写入 scene-edited.json
python scripts/forge_director.py save PROJECT_ID --revision N --file scene-edited.json
```

上述路径相对于本 skill 根目录，实际执行时从本文件位置解析脚本绝对路径，不依赖用户项目当前目录。可加 `--help` 查看命令，慢速网络可在子命令前设置 `--timeout 60`。

`get` 对应 `GET /projects/{id}/scene`。`--output` 将原始 `document` 保存为新 UTF-8 JSON 文件，stdout 返回文件信息、sceneId、projectId 和场景 revision；省略 `--output` 时输出完整 `{"data": scene}`。已有文件不会覆盖。

`save` 对应同一地址的 PATCH，请求为 `{"revision": N, "document": {...}}`。`--file` 只接收原始 version 2 / 24 fps document，不能传 data 或 scene 包装；`--file -` 可从 stdin 输入。请求上限 2 MiB，revision 必须显式使用本次读取的场景版本，不用项目版本或 updatedAt 代替。保留未被要求修改的对象、镜头和稳定 ID。

409 表示浏览器或其他 Agent 已修改场景。保留基准与编辑草稿，重新读取后比较并合并，不能仅替换 revision 重发旧文档。无法明确合并或再次冲突时保留草稿并报告冲突。

## 错误与完成核对

- 401：检查是否配置了当前账号的独立工作台 Token，是否已过期或撤销；不尝试 Studio 密钥或管理员凭据。
- 403：检查是否只有读取权限，不反复重试相同写入。
- 404：核对项目 ID、Token 所属账号以及接口是否已部署；不自动创建替代项目。
- 400 / 413 / 415：根据场景说明修正字段、引用、数值、文档大小或请求格式。
- 超时或 5xx：写入结果可能不明确，先重新读取核对，不盲目重试旧请求。

保存成功后核对返回 document 与新 revision，再报告项目 ID、实际搭建内容和版本。仅生成草稿时明确尚未保存。PNG 构图和 WebM 当前通过网页浏览器渲染下载，不通过此接口导出。
