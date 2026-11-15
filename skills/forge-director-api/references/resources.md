# 服务端人物与渲染资源

资源由 ForgeKit 服务端维护，网页与资源接口共用人物姿态、骨架控制、体型倍率和基础几何定义。skill 可在任意工作目录调用，无需 ForgeKit 源码、node_modules 或本地网站服务。API 调用只需 Python 3.10+；实际生成预览图片另需浏览器或 3D 渲染运行时。

## 获取

```bash
python scripts/forge_director.py resources --output resources.json
python scripts/forge_director.py resources --pose sit-read --body-type slim --height 1.72 --color '#336699' --output actor.json
python scripts/forge_director.py resources --pose walk --motion-phase 0.25 --motion-speed 1.0 --motion-weight 1 --motion walk --output walking.json
python scripts/forge_director.py model --output mannequin.glb
```

脚本路径从本 skill 位置解析为绝对路径，不依赖当前工作目录。认证仍只读取 `FORGE_WORKBENCH_API_KEY`。

`GET https://forgekit.cn/api/workbench/agent/resources` 返回 `{"data": {...}}`。`resources --output` 保存其中的原始 `data` 到新文件，不覆盖已有输出。默认人物为标准体型、自然站立；未指定身高时使用所选体型默认身高。

先用无查询参数的 `resources` 核对服务版本。资源格式 1 仅支持下表前五个参数；格式 2 支持全部参数。CLI 更新不会改变线上服务版本，新版服务部署前不要发送新增参数或声称线上已使用新步态。

| 查询参数 | CLI 参数 | 含义 |
| --- | --- | --- |
| `bodyType` | `--body-type` | 服务端目录中的体型 ID |
| `poseId` | `--pose` | 静态姿态或运动过渡结束后恢复的姿态 |
| `heightM` | `--height` | 自然站立身高，0.1–10 米 |
| `color` | `--color` | 六位十六进制颜色 |
| `motionPhase` | `--motion-phase` | 完整左、右脚周期的累计相位，0–1000000；省略时使用静态姿态 |
| `motionSpeedMps` | `--motion-speed` | 人物局部移动速度，0–20 米/秒，用于步幅校准 |
| `motionStrideM` | `--motion-stride` | 可选完整周期步幅，0.01–100 米；通常由服务端校准，勿任意覆盖 |
| `motionWeight` | `--motion-weight` | 静态姿态与步态的混合权重，0–1 |
| `motion` | `--motion` | `walk` 或 `run` |

`model` 先读取同一资源接口，再下载 `asset.url` 指定的当前 GLB。模型位于固定服务同站 `/models/director/` 下，下载不携带 Bearer、Cookie 或用户信息；不跟随重定向。文件必须通过 `asset.bytes`、`asset.sha256` 和 GLB 版本校验才保存。无需把模型加入 skill 安装目录。

## 返回数据

- `resourceSchemaVersion`：资源响应格式版本；版本 2 增加按距离驱动的步态、已求解的 IK 四元数和骨盆位移。CLI 兼容版本 1 和 2；以实际服务端返回为准，与场景 `version:2` 分开。
- `resourceRevision`：当前查询结果的 SHA-256；不同体型、姿态、颜色或动作相位可产生不同值，不能用作保存场景的 revision。
- `asset`：模型地址、字节数、SHA-256、来源与原始署名、节点父子关系和初始变换；GLB 本身包含蒙皮、材质及纹理。
- `actorModels`、`bodyProfiles`、`poses`：网页实际提供的模型、体型和姿态目录；`bodyProfiles[].boneScales` 是原始骨骼局部轴下的倍率。
- `actorRig`：当前查询人物的模型 ID、姿态、体型、身高、材质、骨骼调整、归一化和落地规则。每个 `boneAdjustments` 项对应 GLB 加载后的骨骼名，包含旋转和缩放；动态步态的 IK 已在服务端求解，不需要另写一套 IK。
- `actorRig.locomotion`：当前完整周期相位、步幅、速度、权重、落脚标记及目标。脚部 `targetWeight:1` 表示完整步态目标，起停混合阶段的实际脚位会不同；最终姿态以 `boneAdjustments` 为准。`root.motionOffsetM` 是已经混合好的局部骨盆位移，单位为米。
- `elements`、`primitiveGeometry`、`fixtures`：物体目录、基础几何配方及家具拆件，均与网页共用定义。
- `coordinates`、`rendering`：单位、旋转约定、相机规则、光照、步态与缓动说明。

优先使用接口返回的目录和版本，不在脚本里另存一套姿态或人体比例常量。

## 还原人物

加载 GLB 后，为每位人物独立克隆骨架和材质，保留蒙皮绑定、模型节点层级及初始变换。场景最终空间使用米、Y 向上、人物朝 +Z；GLB **原始骨骼局部平移不一定为米**，模型节点包含单位转换矩阵，不要逐个把原始骨骼坐标当作世界坐标。

记录初始骨骼四元数和缩放。将 `actorRig.boneAdjustments` 相对初始姿态应用：

```text
offset = adjustment.quaternion ?? Quaternion(EulerXYZ(adjustment.rotation))
bone.quaternion = rest.quaternion * offset
bone.scale = rest.scale * adjustment.scale
```

`adjustment.rotation` 为弧度；`actorRig.controls` 的角度为度。四元数顺序为 xyzw。动态步态优先使用 `adjustment.quaternion`；对应 Euler 字段表示同一个旋转，不能重复应用。每次换姿态都从初始骨架还原，不能在上一帧结果上累加。

身高归一化以该体型的**自然站立蒙皮顶点包围盒高度**为基准：`scale = heightM / standingHeight`。坐姿不能按坐姿高度重新拉伸。姿态应用后，刷新父子世界矩阵和骨架矩阵，以实际蒙皮顶点计算模型局部最低 Y，将模型内部上移到鞋底接触人物根平面。保留场景中人物根的 X/Z 与 transform。不能只用静态网格的初始包围盒计算坐姿落地。

动态步态按 `rendering.walk` 的实时规则计算后查询对应骨骼调整。完整周期步幅与体型、身高和实际速度有关，不能固定为每秒 1.8 或 2.6 个周期。沿场景路径累计的距离除以场景步幅得到 `motionPhase`；人物 `transform.scale.z` 的绝对值同时影响局部速度和场景步幅。服务端返回校准系数、默认 `metrics` 和混合时长，优先使用这些值。

`rendering.walk.handOrientation` 与 `armMotion` 描述手臂约定：放松手掌朝身体内侧、拇指侧朝前，手腕随前臂运动，双臂与同侧腿反向摆动。手和脚使用不同的末端朝向约束，不能把脚底水平约束应用到手掌。骨盆高度随支撑腿可达距离变化；这些结果已包含在返回的四元数和 `root.motionOffsetM` 中，不再额外叠加手腕旋转或固定下蹲量。

版本 2 的落地补偿使用静态参考姿态，而非每帧动态最低点。先在同一体型下计算 `grounding.referencePoseId` 与 `stand` 的模型局部鞋底补偿，按 `grounding.locomotionStandWeight` 混合，再加入 `root.motionOffsetM / scale`；最外层统一应用身高 `scale`。省略动态步态时只用参考姿态补偿。保留人物根 X/Z 和路径，避免重新逐帧贴地把抬脚抵消或引入抖动。`referencePoseId:stand`、`referenceMotionPhase:null` 表示以静态站立为基准。

轨迹开始后平滑增加运动权重；到达 `endFrame` 时保留完整权重与最终相位，之后保持位置和相位、平滑恢复静态姿态。时间轴采样必须只由绝对帧数决定，倒放、跳帧、截图和导出应得到相同姿态。模型 GLB 本身没有走路动画片段，步态来自资源接口的骨骼调整；无需把动画或模型打包到 skill。

当前脚底接触校准针对匀速直线阶段。起停使用姿态混合，转向会随人物根旋转脚部，均不具备持续的世界空间落脚锁定；制作脚部特写时需要连续检查这些阶段，不能承诺全程无滑步。

手持书本、椅子或桌子是场景道具，阅读/坐姿预设不会自动创建或吸附这些物体。人物间距过近时应调整路径或走位；网页的距离提醒是估算提示，不能保证任意姿态和道具均无穿模。

预览使用返回的模型与参数，并检查实际机位截图；只有 JSON 校验通过时，不声称已确认构图或人物与家具贴合。
