# 2026-11-14 城市官网与全站界面发布

线上入口：[ForgeKit 官网](https://forgekit.cn/)、[创作中心](https://forgekit.cn/home)、[幕间 Studio](https://forgekit.cn/studio/login)、[3D 导演工作台](https://forgekit.cn/workbench)。

本次提交包括此前已部署但尚未提交的独立工作台、账户与 Agent skill，以及本轮全站深色界面和动态 3D 城市官网。Studio 与导演台保留各自账户和 Token；简历仅保留 `/resume` 直接访问。墙面视频提供页面唯一音轨，右下只保留统一播放/暂停及视角复位。

## 版本与来源

| 项目 | 值 |
| --- | --- |
| 应用提交 | `e25016e6e23b1ec56b8a037124983dd773ad1e56`，已推送 `origin/main` |
| Git 源码树 | `006f88d0955949be50515ddfbfa5985f7339e708` |
| Release | `20261114-e25016e6e23b` |
| 源码归档 SHA-256 | `acc235c1e17beb24a6bca9cc0282ca3f00b0a5d2ce9229c6bea9377d73d41f8e` |
| 源码归档大小 | 30,494,783 bytes |
| 前一版 | `20261114-0a6a8ee1d109` |

使用 `git archive` 直接打包已提交源码，排除了本地环境配置、测试产物、缓存和 Python 字节码。服务器 release 根目录的 `deploy-manifest.json` 记录提交、源码树、归档哈希与构建时间。此文档提交晚于应用提交，不改变已发布应用源码。

## 构建与切换

沿用本机阿里云 Workbench CLI 的 RAM 配置，以 root 上传并核对归档 SHA-256。未读取或上传本地 `.env.local`；运行配置继续来自服务器 `/etc/forgekit/studio.env`。

在新 release 目录执行 `npm ci --include=dev --no-audit --no-fund`，保留预构建所需的 Tailwind CLI。Linux 上以 768 MiB Node 堆执行生产构建，确认幂等工作台表结构检查通过，然后将 `.next/static` 和 `public` 复制到 standalone 产物。

候选进程通过回环地址 `127.0.0.1:3003` 验证后，将 PM2 `forgekit` 的 `cwd` 与绝对 `script` 同时指向 `/opt/forgekit/releases/20261114-e25016e6e23b/.next/standalone` 及其 `server.js`。正式端口仍为 `127.0.0.1:3001`，nginx 和证书配置未变。

PM2 候选配置使用专用目录下的 `ecosystem.config.cjs`，避免将普通 `.cjs` 文件误当应用入口。首轮公网全量视频下载超过脚本的 30 秒限制，保护流程自动恢复旧版；复测保留回环完整文件哈希校验，公网检查真实头尾 Range、完整长度及模型头与长度，随后切换成功。旧版与两次切换备份均保留。

## 验证

- TypeScript、本地生产构建、Linux 生产构建通过；两套 skill 的 27 项离线测试、7 项环境加载回归及演示工程 HyperFrames 检查通过。
- 候选服务 8 组只读 HTTP 检查通过：MySQL 健康、官网及创作中心、登录/注册与简历页面、匿名鉴权拒绝、23 个引用 JS/CSS、品牌和封面、完整 MP4 哈希及 Range、27 个 GLB 的完整内容。
- 正式 HTTPS 的 8 组对应检查通过，视频头尾分段与完整长度一致，27 个模型头与长度匹配经过完整校验的源文件。
- 本地当前版本的 22 项浏览器检查及场景生命周期检查通过，覆盖响应式、唯一音源、真实频谱、联动暂停、减少动态、WebGL 恢复及离页清理。公网浏览器报告另存于本次部署产物目录。
- 公网隔离 Chrome 的 29 项检查通过，覆盖桌面和 390/320 手机、全部模型、无滚动溢出、0 个 audio / 1 个 video / 2 个控件、首次交互解锁、真实音频能量与 18% 增益、暂停/继续/复位、进入 `/home` 后音频上下文关闭和媒体节点移除，以及独立登录/注册页面和匿名 API 拒绝。没有浏览器错误或写请求；表单未提交。报告和截图位于本机忽略目录 `artifacts/deployment-20261114-e25016e/`。

正式进程核对为新 release 的绝对入口，保持 online、重启计数为 0。候选进程已删除，`pm2 save` 已保存新的正式入口，生产配置与备份文件权限均为 0600。

部署检查不提交登录、注册或业务写请求，不使用生产 Agent Token，也不创建测试账户或修改项目。工作台幂等脚本只检查/补齐结构，保留 Studio、账户、历史游客项目与场景数据。

## 回退

前一版目录：`/opt/forgekit/releases/20261114-0a6a8ee1d109/`。

成功切换前备份：`/etc/forgekit/backups/20261114-e25016e6e23b-retry1/`，包含原 `ecosystem.config.cjs`、原持久化列表与受限权限的运行状态。首次切换备份另存于 `/etc/forgekit/backups/20261114-e25016e6e23b/`。

需要回退时恢复备份配置，再删除并按配置重新启动 PM2 的 `forgekit`，核对旧版绝对入口和健康检查；确认后执行 `pm2 save`。跨 release 不只修改 `cwd` 或依赖 PM2 缓存入口。备份包含进程环境，不应输出或提交到 Git。
