# 2026-11-14 生成演示片与背景音乐历史记录

以下记录对应替换前的生成演示片；当前主视频及无声副屏说明见 [city-music.md](city-music.md)。

当前页面播放 `public/videos/forge-city-demo.mp4`，视频中的声音是官网唯一背景音乐。一个隐藏的 video 元素同时提供楼宇墙面画面、声音与 LED 频谱输入；右下仅保留播放/暂停和复位两个按钮，播放音量为 18%。

## 当前视频

楼宇视频使用项目现有图像及品牌资源制作的 13.5 秒视觉片段，重复覆盖完整用户音轨，并包含片尾品牌帧延展。MP4 的 AAC 音轨保留完整 **189.000 秒**音乐；容器及视频时长为 **189.083333 秒**，约 3:09。合入音轨时重采样为 48 kHz 并编码为 AAC，未截取歌曲内容。

| 项目 | 发布视频 |
| --- | --- |
| 路径 | `public/videos/forge-city-demo.mp4` |
| 大小 | 13,373,855 bytes |
| 视频 | H.264，960 × 540，24 fps，yuv420p |
| 音轨 | AAC，48,000 Hz，双声道，189.000 秒 |
| 容器时长 | 189.083333 秒 |
| SHA-256 | `df5b7830aafb5927f4d4fe0553ba0fab3bc3be8cbdcdb9a35675757f09de78ad` |
| Web 导出 | faststart；封面来自最终 MP4 实际首帧 |

可复现工程、资源来源与完整交付核验见 [PROVENANCE.md](../../demos/city-billboard/PROVENANCE.md) 和 [DELIVERY.json](../../demos/city-billboard/DELIVERY.json)。

## 保留的原始 MP3

用户指定的本地文件 `C:/Users/zhangtuo/Desktop/下载.mp3` 原样复制为 `public/audio/forge-city-music.mp3`，未转码、裁剪、调整音量或改写标签。它作为上述视频音轨的来源保留，不是当前页面的独立播放资源；页面没有 audio 节点、音乐信息面板或音量条。

| 项目 | 来源文件 |
| --- | --- |
| 原始文件名 | `下载.mp3` |
| 保存路径 | `public/audio/forge-city-music.mp3` |
| 大小 | 6,050,421 bytes |
| 格式 | MP3，44,100 Hz，双声道 |
| 容器时长 | 189.048163 秒（包含编码延迟与填充） |
| 完整解码 | 8,334,900 个双声道采样帧，即 189.000 秒 |
| SHA-256 | `6076e51a2678bd8dd69c0647d4d916ae3165044bba882dcbb0e39012affa7a51` |

此次文件没有提供曲名、作者或许可信息，音频没有 title、artist 或 copyright 标签；当前资源不继承此前曲目的名称、作者或 CC BY 4.0 许可。灯带分析实际视频音轨，不使用旧曲目的 BPM 数据。

## 当前播放验收

隔离无头 Chrome 的响应式与播放策略验收通过 22 项检查：桌面与 390/320 手机布局、严格策略阻止后显式播放与首次画布手势解锁、允许策略自动播放、实际视频时间与频谱推进、18% 增益，以及同步暂停/继续状态。页面为 0 个 audio、1 个 video、2 个控件，未请求独立 MP3，未出现浏览器错误或写请求。报告为 `artifacts/landing/wall-media-browser-report.json`；初次流媒体 `networkidle` 等待超时和后续定向复测均原样保留在独立报告中。

## 历史记录

此前《Zap Beat》素材的原始记录保存在 [city-music-zap-beat-history.md](city-music-zap-beat-history.md)，其 [CC BY 4.0 许可证文本](zap-beat-CC-BY-4.0.txt) 作为该旧素材的历史附件保留。旧独立播放器的响度、首尾信号和浏览器验收结果只适用于当时的文件及界面；`artifacts/landing/music-browser-report.json` 是历史报告，当前墙面唯一声源的验证另存为 `wall-media-browser-report.json`。
