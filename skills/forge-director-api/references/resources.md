# 服务端人物与渲染资源

资源由 ForgeKit 服务端维护，网页与资源接口共用人物姿态、骨架控制、体型倍率和基础几何定义。skill 可在任意工作目录调用，无需 ForgeKit 源码、node_modules 或本地网站服务。API 调用只需 Python 3.10+；实际生成预览图片另需浏览器或 3D 渲染运行时。

## 获取

```bash
python scripts/forge_director.py resources --output resources.json
python scripts/forge_director.py resources --pose sit-read --body-type slim --height 1.72 --color '#336699' --output actor.json
python scripts/forge_director.py resources --pose walk --motion-phase 0.25 --output walking.json
python scripts/forge_director.py model --output mannequin.glb
```

脚本路径从本 skill 位置解析为绝对路径，不依赖当前工作目录。认证仍只读取 `FORGE_WORKBENCH_API_KEY`。

`GET https://forgekit.cn/api/workbench/agent/resources` 支持查询 `bodyType`、`poseId`、`heightM`、`color`、`motionPhase`，返回 `{"data": {...}}`。`resources --output` 保存其中的原始 `data` 到新文件，不覆盖已有输出。默认人物为标准体型、自然站立；未指定身高时使用所选体型默认身高。

`model` 先读取同一资源接口，再下载 `asset.url` 指定的当前 GLB。模型位于固定服务同站 `/models/director/` 下，下载不携带 Bearer、Cookie 或用户信息；不跟随重定向。文件必须通过 `asset.bytes`、`asset.sha256` 和 GLB 版本校验才保存。无需把模型加入 skill 安装目录。

## 返回数据

- `resourceSchemaVersion`：资源响应格式版本，目前为 1；与场景 `version:2` 分开。
- `resourceRevision`：当前查询结果的 SHA-256；不同体型、姿态、颜色或动作相位可产生不同值，不能用作保存场景的 revision。
- `asset`：模型地址、字节数、SHA-256、来源与原始署名、节点父子关系和初始变换；GLB 本身包含蒙皮、材质及纹理。
- `actorModels`、`bodyProfiles`、`poses`：网页实际提供的模型、体型和姿态目录；`bodyProfiles[].boneScales` 是原始骨骼局部轴下的倍率。
- `actorRig`：当前查询人物的模型 ID、姿态、体型、身高、材质、骨骼调整、归一化和落地规则。每个 `boneAdjustments` 项对应 GLB 加载后的骨骼名，包含旋转和缩放。
- `elements`、`primitiveGeometry`、`fixtures`：物体目录、基础几何配方及家具拆件，均与网页共用定义。
- `coordinates`、`rendering`：单位、旋转约定、相机规则、光照、步态与缓动说明。

优先使用接口返回的目录和版本，不在脚本里另存一套姿态或人体比例常量。

## 还原人物

加载 GLB 后，为每位人物独立克隆骨架和材质，保留蒙皮绑定、模型节点层级及初始变换。场景最终空间使用米、Y 向上、人物朝 +Z；GLB **原始骨骼局部平移不一定为米**，模型节点包含单位转换矩阵，不要逐个把原始骨骼坐标当作世界坐标。

记录初始骨骼四元数和缩放。将 `actorRig.boneAdjustments` 相对初始姿态应用：

```text
bone.quaternion = rest.quaternion * Quaternion(EulerXYZ(adjustment.rotation))
bone.scale = rest.scale * adjustment.scale
```

`adjustment.rotation` 为弧度；`actorRig.controls` 的角度为度。四元数顺序为 xyzw。每次换姿态都从初始骨架还原，不能在上一帧结果上累加。

身高归一化以该体型的**自然站立蒙皮顶点包围盒高度**为基准：`scale = heightM / standingHeight`。坐姿不能按坐姿高度重新拉伸。姿态应用后，刷新父子世界矩阵和骨架矩阵，以实际蒙皮顶点计算模型局部最低 Y，将模型内部上移到鞋底接触人物根平面。保留场景中人物根的 X/Z 与 transform。不能只用静态网格的初始包围盒计算坐姿落地。

动态步态按 `rendering.walk` 计算 motionPhase，再查询对应骨骼调整。走路使用 `actorRig.grounding.referenceMotionPhase` 的落地补偿以保持人物根稳定，避免逐帧把整个人上下移动。手持书本、椅子或桌子是场景道具，阅读/坐姿预设不会自动创建或吸附这些物体。

预览使用返回的模型与参数，并检查实际机位截图；只有 JSON 校验通过时，不声称已确认构图或人物与家具贴合。
