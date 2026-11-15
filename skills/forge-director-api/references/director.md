# 按项目 ID 搭建 3D 导演台

入口只接受用户从导演台顶部复制的已有项目 UUID。认证使用独立的 `FORGE_WORKBENCH_API_KEY`：用户用邮箱注册并登录工作台后，在个人的 Agent Token 页面创建。它与 Studio 的 `FORGE_API_KEY` 完全隔离，不读取或回退到 Studio 密钥。请求不需要登录 Cookie、邮箱、密码或用户 ID；服务端从工作台 Token 确定账号，只允许操作该账号已有项目。其他账号的项目即使知道 UUID 也不可访问。Agent 权限不包括列出、新建、修改项目资料或删除工作台项目。

## 读取、编辑和提交

```bash
python scripts/forge_director.py get PROJECT_ID --output scene.json
# 保留 scene.json 作为基准，把用户要求的改动写入 scene-edited.json
python scripts/forge_director.py save PROJECT_ID --revision N --file scene-edited.json
```

`get` 对应 `GET https://forgekit.cn/api/workbench/agent/projects/PROJECT_ID/scene`，返回 `{"data": {id, projectId, name, document, revision, createdAt, updatedAt}}`。编辑文件只包含 `document`；`--output` stdout 的 `data.revision` 是保存时需要的场景版本，不能使用项目版本或 document.updatedAt。

`save` 对应同一 URL 的 PATCH，JSON 为 `{"revision": N, "document": {...}}`，成功返回更新后的完整场景及新 revision。接口只控制此项目已存在的场景，不会自动创建项目或场景。

先读取现状，保留未被要求修改的元素、镜头、引用 ID 及其他字段。新增元素、镜头、关键帧和轨迹各使用新的稳定 ID（例如 Python `str(uuid.uuid4())`），之后编辑保留该 ID。不要每次重建全部对象。用户明确要求重新搭建整个场景时才替换整个布局，并仍用读取时的 revision 保存。

409 表示网页或其他 Agent 已经修改了场景。保留基准和编辑文件，重新 GET 比较；能明确合并时，将合并后的 document 与最新 revision 提交。不得只更新 revision 后覆盖当前内容。无法明确合并或再次冲突时，保留草稿并报告冲突。401 / 403 检查密钥及读写权限；404 核对项目 ID 和该接口是否已部署，不创建替代项目。网络错误后的写入状态不确定，先读取核对，不直接重试旧请求。

## 文档和坐标

场景根对象必须保留这些字段，不添加自定义顶层字段：

| 字段 | 用法 |
| --- | --- |
| `version`, `fps` | 固定为 `2`、`24` |
| `name` | 场景名，1–120 字符；不是项目资料的名称 |
| `backgroundColor`, `groundColor` | 六位 `#RRGGBB` |
| `showGround`, `showGrid` | 布尔值 |
| `elements` | 演员、群众与基础体的数组，由全部镜头共享 |
| `shots` | 至少一个镜头 |
| `activeShotId` | 必须引用 `shots` 中的真实 ID |
| `updatedAt` | 毫秒时间戳；提交时可保留原值，服务端会更新 |

采用米和 Y 向上；演员根位置通常是脚底，地面通常 `y=0`。`transform.rotation` 使用角度，不是弧度。多数基础体的 `transform.scale` 是宽/高/深的米数；演员的 scale 通常保持 `{x:1,y:1,z:1}`，身高使用 `heightM`。`capsule` 的宽和深是历史几何的两倍缩放量，避免依赖它做精确尺寸测量。

`box`、`wall`、`floor`、`platform` 的变换原点在底面中心；未倾斜且 scale 为正时，顶面高度为 `position.y + scale.y`。落地平台的根位置设为 `y=0`，演员站上平台时将演员根位置的 Y 设为平台顶面高度。

家具的变换原点在底部中心，局部 `+Z` 为正前方，围绕底部中心旋转。未倾斜且 scale 为正时，桌面顶高为 `position.y + scale.y`；椅子座面中心高为 `position.y + 0.485 * scale.y`，座面上沿为 `position.y + 0.53 * scale.y`。例如高 0.9 米的椅子，座面上沿约离根位置 0.477 米。

`poseId:"sit"` 只改变白模姿态并做脚部落地补偿，不会自动吸附椅子或将臀部绑定到座面。搭建坐姿时，以演员根位置在地面、演员与椅子面向一致作为起点，再根据预演调整演员位置、椅高和间距；不要直接把演员根的 Y 设成座面高度，也不要仅凭 JSON 数值保证臀部、脚与家具精确贴合。

## 元素

每个元素都有 `id, kind, name, transform, color, visible, locked`；transform 包含 position / rotation / scale，各为 `{x,y,z}`。颜色必须是六位十六进制，数值必须有限。普通物体旋转的角度围绕其变换根；不要把摄影机混入 elements。

将下面对象加入已读取的 `elements`，并把示例 ID 换成新 ID，即可添加一个演员：

```json
{
  "id": "REPLACE_WITH_NEW_ELEMENT_ID",
  "kind": "actor",
  "name": "演员 A",
  "transform": {
    "position": {"x": -1.2, "y": 0, "z": 0},
    "rotation": {"x": 0, "y": 25, "z": 0},
    "scale": {"x": 1, "y": 1, "z": 1}
  },
  "color": "#4f8ef7",
  "visible": true,
  "locked": false,
  "poseId": "stand",
  "actorModelId": "director-rig-v1",
  "bodyType": "standard",
  "heightM": 1.72
}
```

角色姿态 `poseId`：`stand`, `walk`, `sit`, `arms-crossed`, `point`, `kneel`, `hands-on-hips`, `wave`, `hands-up`, `crouch`, `lean`, `look-back`, `stand-talk`, `read`, `sit-talk`, `sit-read`。体型 `bodyType`：`standard`, `heavy`, `slim`, `short`, `tall`。当前网页使用 `director-rig-v1` 骨骼人物，旧 `lightweight-v1` 场景继续兼容。模型、骨骼、姿态及体型以 [服务端资源接口](resources.md) 为准；不依赖当前工作目录中的网站源码。

`crowd` 可额外指定正整数 `rows`, `columns` 和正数 `spacing`；每组最多 200 人。只有 `actor` 能作为人物运动轨迹或相机跟随的目标。

| kind | 示例 scale / 说明 |
| --- | --- |
| `box`, `sphere`, `cylinder`, `cone`, `capsule` | 通用几何占位，如 box `{x:1.5,y:0.8,z:1.5}` |
| `wall`, `floor`, `platform` | 墙 `{x:4,y:2.4,z:0.15}`、地板 `{x:8,y:0.08,z:8}` |
| `stairs`, `ramp` | 默认六级楼梯或斜坡，如 `{x:2.4,y:1.5,z:3.2}` |
| `doorframe`, `windowframe`, `railing` | 有开口的门窗及栏杆，不必用实体 box 堵住开口 |
| `table`, `chair`, `sofa`, `bed`, `cabinet` | 家具白模；桌子 `{x:1.6,y:0.75,z:0.8}`，椅子 `{x:0.5,y:0.9,z:0.5}` |

基础体同样保留通用字段；没有角色字段的必要，例如 table 只需要通用字段和 `kind:"table"`。`referenceNodeId` 是可选的来源标识，普通场景搭建无需填写。

## 镜头、相机与预演

优先修改读取到的已有镜头。新增镜头可深拷贝一个已有镜头，更换镜头 ID 及其关键帧/轨迹 ID，再设置构图；要复用演员时引用共享 elements 的 ID。镜头必需字段如下：

```json
{
  "id": "REPLACE_WITH_NEW_SHOT_ID",
  "name": "门口全景",
  "durationSec": 5,
  "aspectRatio": "16:9",
  "position": {"x": 0, "y": 2.3, "z": 7.5},
  "target": {"x": 0, "y": 1, "z": 0},
  "fov": 45,
  "rollDeg": 0,
  "cameraMove": "static",
  "cameraKeyframes": [{
    "id": "REPLACE_WITH_NEW_KEYFRAME_ID",
    "frame": 0,
    "position": {"x": 0, "y": 2.3, "z": 7.5},
    "target": {"x": 0, "y": 1, "z": 0},
    "fov": 45,
    "interpolation": "smooth"
  }],
  "actorTracks": [],
  "cameraConstraint": {
    "mode": "free",
    "targetOffset": {"x": 0, "y": 1.45, "z": 0},
    "followOffset": {"x": 0, "y": 1.8, "z": -4}
  },
  "locked": false
}
```

`position` 是相机世界位置，`target` 是注视的世界位置，FOV 为 10–120°，表示 Three.js 透视相机的**垂直视角**，不是水平视角；ROLL 使用角度。画幅支持 `16:9`, `9:16`, `4:3`, `1:1`，输出由渲染画布中心裁切得到，所以最终构图以机位视角的目标画框或截图为准。每个镜头必须保留第 0 帧相机关键帧，且镜头基础 position / target / fov 与第 0 帧构图保持一致。

镜头帧范围是 `0` 到 `ceil(durationSec * 24) - 1`，5 秒为 `0..119`。要做明确的推拉或横移，添加不同帧的 `cameraKeyframes`，设置每帧 position / target / fov；帧不能重复。插值可为 `hold`, `linear`, `smooth`, `ease-in`, `ease-out`。`locked` 为可选关键帧字段。

`cameraMove` 可为 `static`, `push`, `pull`, `truck-left`, `truck-right`, `pan-left`, `pan-right`, `orbit`, `follow`, `handheld`。需要精确运镜时使用关键帧，不只修改这个标签。

`cameraConstraint.mode` 为 `free` / `look-at` / `follow`。后两者必须用 `targetElementId` 指向一个已有 actor；targetOffset 是世界坐标偏移，followOffset 是演员局部坐标偏移（局部正 Z 为正前方）。

人物路径位于镜头 `actorTracks`，不会修改其他镜头的演员运动。示例：

```json
{
  "id": "REPLACE_WITH_NEW_TRACK_ID",
  "elementId": "EXISTING_ACTOR_ID",
  "startFrame": 0,
  "endFrame": 119,
  "points": [{"x": -1.2, "y": 0, "z": 0}, {"x": 1.2, "y": 0, "z": -2}],
  "interpolation": "smooth",
  "orientToPath": true,
  "motion": "walk"
}
```

points 至少两个，首尾位置必须不同；可用 Y 坐标表示上台阶/平台。`interpolation` 为 `linear` / `smooth`，motion 为 `walk` / `run`。同一镜头不能重复为同一 actor 创建多条轨迹；删除 actor 时同时移除引用它的轨迹和跟随约束。

人物步态由实际路径距离驱动：先求路径弧长和该帧累计移动距离，再按服务端标定的每周期步幅计算相位。不要固定写死每秒循环次数，也不要为了让片尾姿势对齐而改变用户要求的镜头时长。轨迹结束后的位置保持在终点，动作按服务端起停规则过渡；预览、拖动时间轴和导出应使用相同帧号采样。步幅、接触阶段、骨骼解算及新旧版本兼容说明见 [资源调用参考](resources.md)。

## 提交边界与完成核对

单场景最多 500 个元素、200 个镜头、1000 个演员/群众实例；单镜头最长 600 秒、2000 个相机关键帧、500 条轨迹，单轨迹最多 500 个点；场景总量最多 10000 个相机关键帧、2000 条轨迹、20000 个路径点。元素位置和相机坐标绝对值不超过 10000 米；scale 绝对值为 0.001–1000，身高为 0.1–10 米，spacing 为 0.01–1000 米。常规预演使用合理的米制尺寸，不要依赖上限来表达普通室内布局。

保存成功后核对返回的 document 与新 revision，报告项目 ID、场景中实际完成的角色/布置/镜头变化。不要把生成的 JSON 草稿当作已保存结果。PNG 构图和 WebM 视频当前由网页浏览器渲染并下载，不通过此 Agent 场景接口导出。
