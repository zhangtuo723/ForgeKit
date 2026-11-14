# 官网城市背景音乐

官网本地文件：`public/audio/forge-city-rock.mp3`。

## 曲目与许可

- 曲目：**Zap Beat**；作者：**Kevin MacLeod**（incompetech.com）。
- [官方曲目页](https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100669)，ISRC：`USUAN1100669`。
- [官方原始 MP3](https://incompetech.com/music/royalty-free/mp3-royaltyfree/Zap%20Beat.mp3)；下载日期：2026-11-14。
- 官方分类为 Rock；乐器为吉他、贝斯、鼓、合成器及风琴，无演唱。官方速度 **98 BPM**，页面标注时长 **1:58**，并说明适合循环背景播放。
- 授权：[Creative Commons Attribution 4.0 International（CC BY 4.0）](https://creativecommons.org/licenses/by/4.0/)。允许在遵守署名、许可链接及修改说明等条款时商用、复制和分发。本站采用免费 CC 授权，未购买其他许可。
- 原始许可证全文：[zap-beat-CC-BY-4.0.txt](zap-beat-CC-BY-4.0.txt)，原文来自 [Creative Commons legal code](https://creativecommons.org/licenses/by/4.0/legalcode.txt)。

播放器提供随时可展开的“音乐信息”面板，其中包含 **Zap Beat · Kevin MacLeod**（链接至官方曲目页）及独立 **CC BY 4.0** 链接，并标注“音量已调整 · 格式已转换”。本文件记录音频修改；MP3 注释同时包含作者、来源、许可及修改说明。不得移除这些署名和来源记录，亦不表示作者认可 ForgeKit。

可使用的完整署名：

> “Zap Beat” — Kevin MacLeod (incompetech.com). Licensed under CC BY 4.0. Transcoded to 192 kbps MP3 and reduced by 6.39 dB; no trimming or fades.

## 本地处理与核验

使用现有 FFmpeg / libmp3lame 转为 192 kbps、44.1 kHz、双声道 MP3，仅施加恒定 **−6.39 dB** 增益。未改变速度、未裁剪、未添加淡入淡出或拼接。源文件和输出文件均可完整解码，解码后均为 **5,186,304 个双声道采样帧（117.603265 秒）**；输出 MP3 容器含编码延迟信息，报告 117.629388 秒。

| 项目 | 官方原文件 | 本地发布文件 |
| --- | --- | --- |
| 大小 | 4,708,227 bytes | 2,824,159 bytes |
| 容器时长 | 117.603275 秒 | 117.629388 秒 |
| 编码 | MP3，约 320 kbps | MP3，192 kbps |
| 采样 | 44.1 kHz，双声道 | 44.1 kHz，双声道 |
| SHA-256 | `c3166f96a378a943bc9702aaff18af1d86e940bbebb5333f193bc0b57f99abd6` | `d6138e660d4cb93b8df4549e17e618560f64d53b24809fd21f9dd08ba1138af1` |

输出实测约 **−18.24 LUFS**、**−5.59 dBTP**。以 −50 dBFS / 100 ms 阈值检查全曲未发现静音段；结尾最后五秒 RMS 为 −19.23 dBFS，前五秒为 −18.93 dBFS，没有长淡出。循环仍使用官方完整首尾，没有为对齐节拍而硬裁。上述为文件与信号核验，不代表已验证浏览器自动播放策略或现场音量体验。

复现命令的关键音频参数：

```text
ffmpeg -i "Zap Beat.mp3" -map 0:a:0 -af volume=-6.39dB -c:a libmp3lame -b:a 192k -ar 44100 -ac 2 -write_xing 1 forge-city-rock.mp3
```

发布文件另外保留了标题、作者、98 BPM、CC BY 4.0、官方来源和上述修改说明的 ID3 元数据。楼宇灯光应取实际播放音频的频率分析；98 BPM 为来源元数据，不是浏览器节拍检测结果。
