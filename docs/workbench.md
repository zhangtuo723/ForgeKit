# 3D 导演台 / 预演台

独立的 3D 导演台 / 预演台模块，项目列表入口为 `/workbench`，编辑器地址为 `/workbench/:id`。工作台使用独立的邮箱和密码账户、HttpOnly 会话 Cookie、用户数据表及 Agent Token，不接受幕间 Studio 的管理员会话或 Agent 密钥。

未登录时进入 `/workbench/login`，可通过 `/workbench/register` 注册邮箱、密码和昵称，注册后自动登录。当前不发送邮件验证码，不宣称邮箱已验证，也没有邮件找回密码入口；登录后可以在个人资料中修改昵称、简介和密码，登录邮箱只读。密码复用项目内的加盐 scrypt 实现，数据库只存会话及 Token 的哈希。

账户管理页面使用左侧导航：我的项目 `/workbench`、个人资料 `/workbench/profile`、Agent Token `/workbench/integrations`。编辑器保持全屏。每个账户只能查询、编辑和删除自己的项目；身份来自服务器验证的会话或工作台 Token，不信任客户端 `userId` 或本地 UUID。

旧游客项目保留。注册或登录成功时，服务端验证当前浏览器旧游客 Cookie，只将尚未归属账户的对应项目认领到该账户，并移除项目上的旧游客引用。仅知道旧 UUID 不能认领，已经认领的项目也不能被另一账户再次认领。旧游客 Cookie 不再提供浏览和编辑权限。

支持新建、查看、编辑、删除项目，按名称及说明检索，按状态筛选，按更新时间分页。每页默认 12 项，接口最多 100 项。删除前提示确认；编辑及删除要求版本号，不会覆盖其他页面已保存的修改。

## 3D 编辑器

在项目卡片或详情中选择「进入导演台」，打开该项目的场景。场景里的元素由多个镜头共享，可以在导演视角布置场景，再切换机位视角检查构图。

- 素材库：演员、群众阵列、基础几何、墙体、地面、楼梯、门窗、桌椅等程序化白模，支持按名称搜索和分类选择。
- 场景布置：位置、旋转、缩放或尺寸调整，三轴控制器、复制、隐藏、锁定、删除，撤销与重做，以及背景、地面和网格设置。
- 角色：UE 蒙皮骨骼人物，16 种姿态、5 种体型和身高调整，包括站立/坐姿交谈与阅读、抱臂、指向、跪姿及蹲姿；可绘制和编辑 XYZ 运动路径，设置行走或跑步、时间范围及路径插值。
- 机位与预演：从导演视角新增机位，调整位置、注视目标、FOV、ROLL 和画幅，使用自由机位、注视人物或跟随人物约束；24 fps 时间线支持机位关键帧、逐帧查看和播放暂停。
- 本地导出：下载当前构图 PNG，或逐帧编码当前镜头为 WebM。视频导出需要浏览器支持 WebCodecs 和 VP8 / VP9 编码器，单次镜头最长 60 秒，可取消导出；结果直接下载到本机，不经过 Electron IPC 或媒体上传接口。

编辑后停顿 600 ms 自动保存。写入携带场景 `revision`，服务端校验文档结构、元素和镜头引用及数据边界，再同时更新场景版本与项目更新时间、版本。使用「保存并返回」会先等待保存完成，再返回项目列表。

未保存内容同时写入按账户、项目和场景区分的浏览器本地草稿。重新打开时，如果服务器版本未变化，会恢复该草稿；若服务器已更新，则先提供本地 JSON 备份下载和「使用服务器版本」选项。已认领项目首次打开时，可迁移当前浏览器对应的旧游客本地草稿。保存错误或版本冲突会显示提示，并提供工程备份下载，避免直接覆盖服务器内容。浏览器本地存储不可用时，数据库保存仍可继续。

编辑器使用按需 WebGL 渲染，开始播放、操控相机或导出时更新画面；无法创建 WebGL 场景时显示可返回列表的提示。人物从本站加载用户提供的 UE GLB，独立克隆骨架和材质，并按真实蒙皮顶点校正身高及落地。旧轻量白模场景继续兼容；截图与视频会等待模型加载。模型的独立资源许可和来源见 [角色资源说明](third-party/director-model-notes.md)。

## 数据存储

- `workbench_users`：工作台账户、唯一登录邮箱、密码哈希、昵称和简介。
- `workbench_sessions`：独立账户会话，修改密码时轮换会话并使其他会话失效。
- `workbench_agent_keys`：绑定账户的工作台 Agent Token，存哈希、只读/读写权限、有效期和最近使用时间。
- `workbench_auth_attempts`：工作台认证限流记录，与 Studio 分开。
- `workbench_visitors`：历史游客凭据，仅用于有凭据的旧项目认领，不再发放游客访问权限。
- `workbench_projects`：账户归属 `ownerId`、兼容旧项目认领的可空 `userId`、项目资料、版本和时间。
- `workbench_scenes`：所属项目、场景名称、版本和 JSON 场景文档；项目删除时通过外键级联删除。

工作台表由 `src/lib/mysql-schema.json` 声明，服务进程首次连接数据库时执行幂等建表。项目索引以 `ownerId` 开头，列表、详情、修改、删除及 Agent 操作均在 SQL 中校验账户归属。剧本、人物和 Studio 账户等现有业务表无需修改。

升级已有数据库时先运行 `npm run db:workbench`。脚本使用当前环境配置和数据库隧道创建工作台账户表，并为原项目表补充可空账户归属、账户索引和外键，将旧游客归属列改为可空；不会删除历史项目、场景、游客或修改 Studio 表，也不会给旧项目指定任意默认账户。原项目归属仅在用户成功登录并验证旧 Cookie 后认领。

创建项目和初始场景在同一事务内完成。初始场景为空，含一个 5 秒镜头、首帧相机关键帧和自由相机约束，使用新项目选择的画幅。项目列表仅返回元数据及场景/镜头计数，场景文档在项目或场景详情接口中读取。修改项目的默认画幅不会改写已有镜头。

## HTTP 接口

浏览器的项目管理、个人资料和 Token 管理使用工作台账户 Cookie，写入验证 Origin，响应不缓存。Studio 管理员会话不能代替工作台账户。Agent 使用账户单独创建的工作台 Token，只能按明确项目 ID 操作自己账户的已有场景。

| 方法 | 地址 | 内容 |
| --- | --- | --- |
| POST | `/api/workbench/auth/register` | 邮箱、密码、昵称注册，自动登录，并认领当前浏览器可验证的未归属旧项目 |
| POST | `/api/workbench/auth/login` | 邮箱和密码登录，可选择保持登录 |
| POST | `/api/workbench/auth/logout` | 退出当前工作台会话，不影响 Studio 登录 |
| GET | `/api/workbench/auth/me` | 当前工作台账户，未登录返回 401 |
| POST | `/api/workbench/auth/password` | 验证当前密码后设置新密码，轮换当前会话并退出其他会话 |
| GET / PATCH | `/api/workbench/profile` | 查看账户资料，修改昵称与简介 |
| GET / POST | `/api/workbench/agent-keys` | 查看当前账户 Token 或创建只读/读写 Token，完整 Token 只在创建时返回一次 |
| DELETE | `/api/workbench/agent-keys/:id` | 撤销当前账户的 Token，不能操作其他账户 Token |
| GET | `/api/workbench/projects?page=1&pageSize=12&q=&status=` | 返回 `{data, pagination}`；状态为 `draft` / `active` / `archived` |
| POST | `/api/workbench/projects` | 接收 `name`、可选的 `description`、`status`、`aspectRatio`，创建项目及初始场景，返回 201 |
| GET | `/api/workbench/projects/:id` | 返回 `{data: {...project, scenes}}` |
| PATCH | `/api/workbench/projects/:id` | 接收 `revision` 和待修改的项目字段 |
| DELETE | `/api/workbench/projects/:id` | 接收 JSON `{revision}`，删除项目及场景 |
| GET | `/api/workbench/projects/:id/scenes/:sceneId` | 返回 `{data: scene}`，包含版本及完整导演场景文档 |
| PATCH | `/api/workbench/projects/:id/scenes/:sceneId` | 接收 JSON `{revision, document}`，验证并保存场景，返回更新后的场景和版本 |

项目名称限 120 字符、说明限 2000 字符；画幅支持 `16:9` / `9:16` / `4:3` / `1:1`。版本冲突为 409，记录不存在或不属于当前账户为 404。场景写入限制请求体大小，并验证 version 2 / 24 fps 文档结构、元素及镜头 ID、首帧、相机关键帧范围、人物路径和约束引用；客户端不能通过场景内容改变项目所属用户。

## Agent 连接导演台

导演台顶部显示完整项目 ID，并提供复制按钮。用户先注册登录，在侧栏 Agent Token 页面创建自己的工作台 Token，然后创建项目并将项目 ID 告诉 Agent。导演台 CLI 只读取 `FORGE_WORKBENCH_API_KEY`，不回退到 Studio 的 `FORGE_API_KEY`；不需要向 Agent 提供邮箱、密码或浏览器 Cookie。

| 方法 | 地址 | 能力 |
| --- | --- | --- |
| GET | `/api/workbench/agent/resources` | 获取共享 GLB 地址、哈希、骨骼、体型、姿态和基础几何定义，无需项目 ID；支持 `bodyType` / `poseId` / `heightM` / `color` / `motionPhase` / `motionSpeedMps` / `motionStrideM` / `motionWeight` / `motion` |
| GET | `/api/workbench/agent/projects/:id/scene` | 读取指定项目中已有的导演场景，返回 `{data: scene}` |
| PATCH | `/api/workbench/agent/projects/:id/scene` | 提交 `{revision, document}`，搭建或修改角色、白模、机位、关键帧和人物路径 |

必须提供 `Authorization: Bearer <Workbench Agent Token>`，Token 前缀为 `fg_workbench_`。只读密钥只能读取，读写密钥可保存；过期或撤销后的密钥失效。Studio 的 `fg_agent_` Token 在这里返回 401，工作台 Token 在 Studio 同样无效。Token 只能访问其所属账户的项目，即使知道其他账户的项目 ID 也返回 404。专用接口不返回项目列表和项目资料，也不会在项目或场景不存在时自动创建。场景保存使用与浏览器相同的文档校验和版本锁，同时更新父项目时间及版本，不改变项目名称、状态或所属账户。

打开的页面每 2 秒检查场景版本。未变化时返回 304，并且数据库不读取场景 JSON；已有待处理远端版本也不会被重复下载。页面没有未保存修改时会同步远端场景；本地正在编辑、拖拽、控制相机、保存或导出时保留本地内容，并提示有远端更新。版本冲突不会自动提升版本重发旧文档，可以下载本地备份后再加载服务器版本。

仓库中的 [forge-director-api skill](../skills/forge-director-api/SKILL.md) 和独立的 `scripts/forge_director.py` 支持 `get PROJECT_ID` / `save PROJECT_ID --revision N --file scene.json`，以及不依赖仓库或项目 ID 的 `resources --output resources.json` / `model --output mannequin.glb`。模型下载按资源接口返回的同站 URL 获取，并验证大小和 SHA-256；详见 [资源调用参考](../skills/forge-director-api/references/resources.md)。导演台使用 `FORGE_WORKBENCH_API_KEY`；[forge-studio-api](../skills/forge-studio-api/SKILL.md) 只处理剧本业务并使用 `FORGE_API_KEY`。两套 skill、脚本和认证环境变量独立，不会回退读取另一套 Token。导演台脚本不提供项目管理命令。

人物路径使用累计路程驱动完整左右脚步态周期，按体型、身高和移动速度校准步幅；编辑器预览与导出共用绝对帧采样。起停使用姿态混合，终点保持最终位置和相位后恢复静态姿态，转角朝向平滑过渡。资源格式版本 2 返回已求解的腿部、手臂骨骼四元数、落脚信息和骨盆位移，Agent 在仓库外也可还原相同人物。网页对人物交会距离过近提供提示，不自动修改已有路径。

放松站姿和行走使用模型实际手指骨骼校准手掌方向，手掌朝身体内侧、拇指侧朝前，手腕跟随前臂；手臂目标保持在可达范围内，肘部保留弯曲。骨盆高度由支撑腿长度和落脚位置计算，避免持续压低造成蹲着走。`test:director-hands` 使用真实 GLB 检查手掌、手腕、肘部、反向摆臂和蒙皮连续性；仍需结合连续预览判断动作观感。

## 参考实现

已查看 [aigc_line 的导演台实现](https://github.com/zhangtuo723/aigc_line/tree/main/src/features/director)，重点为 `DirectorStageDialog.tsx`、`director-model.ts`、`DirectorAssetLibrary.tsx`、`RiggedActorModel.tsx`，及 `src/shared/director.types.ts`、`director-schema.ts`。

原实现作为 Electron 画布节点的弹窗工作，场景随画布快照保存，截图和视频通过 Electron 回调保存。本项目沿用其 React Three Fiber / Drei 编辑器、version 2 / 24 fps 场景结构、相机与路径采样及时间线交互，改为独立网页路由、账户私有 MySQL 场景存储和浏览器本地下载；界面样式编译后限定于导演台根节点。范围聚焦导演台和预演，不引入短剧生成与 Agent 场景分析流程。参考项目仅用于读取源码和比对功能，无需运行其 Electron 应用。

参考代码为 MIT 许可，相关版权声明见 [third-party/aigc-line-LICENSE.txt](third-party/aigc-line-LICENSE.txt)。

## 验证

`npm run test:workbench` 必须设置 `MYSQL_DATABASE=STUDIO_QA_DATABASE=forge_studio_test`、`API_BASE_URL=http://127.0.0.1:3002`，并对同一测试库启动服务。测试先用 `scripts/qa-admin.mjs` 的临时账号证明服务连接了隔离测试库，再注册独立工作台测试账户调用接口，完成后清理自己的账户、会话、Token 和项目。不会使用真实账户或生产 Token。

接口测试覆盖注册登录、个人资料、密码和会话、旧游客项目认领、账户与 Token 归属、两个模块认证互斥、Origin、初始文档、输入边界、搜索/分页/状态组合、项目与场景并发冲突、场景结构和引用验证、详情与级联删除。
