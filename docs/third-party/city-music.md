# 官网墙面视频与背景音乐

2026-11-15，网站的墙面视频替换为用户提供的 `asset_6c74abd81a094c973f7591ef.mp4`。视频进入页面即自动播放，自带音轨是页面唯一背景音乐；右下仍只有统一播放/暂停和视角复位，播放增益为 18%。浏览器允许时直接有声，否则先静音自动播放，首次点击场景或键盘交互后无缝开启声音，播放进度不回到开头。暂停后的继续操作也会开启声音。本次素材与三屏功能已随修复版 `af4ccdd` 部署，见 [2026-11-15 发布记录](../releases/2026-11-15-city-screens.md)。

## 当前视频

完整保留 189 秒内容，仅为网页播放缩小并压缩画面。原始比例适配到 960 × 540 显示器，极窄黑边补齐 16:9，不裁掉画面。AAC 音轨使用 stream copy，没有重新编码、裁剪或替换为旧 MP3；源文件和网页副本的音轨数据哈希一致。

| 项目 | 来源文件 | 网页副本 |
| --- | --- | --- |
| 文件 | `asset_6c74abd81a094c973f7591ef.mp4` | `public/videos/forge-city-demo.mp4` |
| 大小 | 118,072,218 bytes | 18,163,022 bytes |
| 画面 | H.264，1376 × 768，24 fps | H.264，960 × 540，24 fps，yuv420p |
| 音轨 | AAC，48 kHz，双声道 | 原 AAC 音轨直接复制 |
| 时长 | 189.000 秒 | 189.000 秒 |
| SHA-256 | `6c74abd81a094c973f7591ef537a12e39de7746671f5b0ef032f53d16cfe35ed` | `9d55e092c511b0c348ad364ead50b843d0d99ebc6fffda6da4a583ec1a8da34e` |

网页文件启用 faststart。封面 `public/videos/forge-city-demo-poster.webp` 来自新视频真实首帧，文件为 43,318 bytes。视频和封面地址包含各自的内容哈希版本，防止沿用旧演示片缓存。详细元数据见 [wall-video.json](wall-video.json)。

原视频保留在用户桌面，未改写，也未将 118 MB 原文件复制到 Git。用户提供的文件未附带作者或许可声明，不推断其拥有其他模型、字体或此前音乐的许可。

## 复现网页副本

在安装了 FFmpeg 的环境中，使用原始视频作为 `INPUT.mp4`：

```bash
ffmpeg -i INPUT.mp4 -map 0:v:0 -map 0:a:0 \
  -vf "scale=960:540:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos,pad=960:540:(ow-iw)/2:(oh-ih)/2,setsar=1" \
  -r 24 -c:v libx264 -preset slow -b:v 450k -maxrate 600k -bufsize 1200k \
  -pix_fmt yuv420p -c:a copy -sn -dn -map_metadata -1 -movflags +faststart web.mp4
ffmpeg -i web.mp4 -frames:v 1 -c:v libwebp -quality 90 poster.webp
```

替换前需验证全片解码，并确认音轨数据哈希与原文件一致。更新文件后同步更新墙面视频和封面的 URL 版本及元数据。

## 验证

全片解码通过，源文件与网页副本的 AAC 数据 SHA-256 均为 `f17a48cde93ed25415168e4378cd6d00fa8a8e5b81d2848bf6a7ce32a7ca2ac9`。换源时的本地浏览器轻量回归 6 项通过，覆盖新 URL/尺寸/时长、封面、唯一视频音源、真实频谱、播放推进及暂停/继续，无浏览器错误或独立 MP3 请求。报告保存在忽略目录 `artifacts/landing/video-replacement-20261115/report.json`。

## 历史素材

上一版生成演示片及完整 MP3 的来源、哈希和验收记录保存在 [city-music-generated-demo-history.md](city-music-generated-demo-history.md)。`demos/city-billboard/` 是该历史演示片的可复现工程，当前重新导出会写入其忽略的 `renders/`，不会覆盖新视频。保留的 `public/audio/forge-city-music.mp3` 不参与当前页面播放或新视频制作。

更早的《Zap Beat》记录及原许可证保存在 [city-music-zap-beat-history.md](city-music-zap-beat-history.md) 和 [许可证文本](zap-beat-CC-BY-4.0.txt)。历史报告描述当时的素材，不能作为新视频替换的验收结果。

自动播放将静音视频与音频解锁分开处理：AudioContext 挂起时不连接 MediaElementSource，避免画面被音频状态阻塞；启声后只连接一次。系统要求减少动态时保留静止封面并停止视觉帧回调，暂停和离页仍会停止媒体。

## 其他楼面显示器

第二块横屏使用 `public/videos/forge-city-demo-silent.mp4`，是原 ForgeKit 演示片视觉母版的网页副本，13.5 秒、960 × 540 / 24 fps、419,528 bytes，循环展示旧演示内容。该文件完全没有音轨，运行时也始终静音且不连接 Web Audio；页面声音仍只来自主屏音乐视频。封面来自无声片的真实首帧，资源使用内容哈希版本，详细信息见 `wall-video.json` 的 `secondaryDisplay`。

右侧竖屏广告牌由本地 CanvasTexture 绘制轮播文案与扫光，没有视频文件或音轨，不增加背景声音。所有显示器复用场景渲染调度；共用暂停时静止，减少动态效果时视频屏显示封面、广告牌显示静态内容。

2026-11-15 自动播放验证通过 17 项检查，另有 4 对快速暂停/继续通过。三屏整合后又通过 8 项本地增量：双视频无交互自动推进、仅主屏接入音频图并提供声音、副屏保持永久静音、共用暂停/继续、广告帧随场景冻结、减少动态时封面/回调停更，以及离页媒体和音频资源清理。均无页面错误或写请求，报告见 `artifacts/landing/muted-autoplay-20261115/` 与 `artifacts/landing/dual-wall-20261115/report.json`。无头 Chrome 未能模拟真实后台标签可见性，未将真实隐藏/恢复计为验证通过。

恢复播放的控制已与3D渲染刷新解耦，避免旧的视觉暂停状态再次停止主视频。专门回归通过 10 项，包括强制延迟全部 RAF 420 ms 时主视频仍能恢复、暂停期间原生 play 不能绕过播放器意图，以及双屏/广告联动与资源清理。报告见 `artifacts/landing/resume-owner-20261115/report.json`。

修复版 `af4ccdd` 的候选与公网各 8 组 HTTP 检查通过，公网三屏浏览器 8 项通过，0 错误、0 写请求；恢复播放、主音源隔离、无声副屏、广告轮播及静止、减少动态和离页清理均确认正常。公网报告保留于 `artifacts/deployment-20261115-af4ccdd/`，先前失败和测试窗口缓冲误判记录另存。
