# 官网城市模型来源

核对和下载日期：2026-11-14。

官网采用本地模型文件，不热链第三方模型。人物、车辆和道具异步加载，失败时保留原有简化模型。汽车固定停放，车轮保持静止；人物与摄影设备继续动画。工作台编辑器及用户项目资产不受这些官网素材影响。

官网中的显示配色独立于原始模型调整。`src/components/landing/city-materials.ts` 集中定义树叶、树干、盆栽和沙发的显示颜色，并修正原素材中叶木全金属、布料半金属的参数。树木采用深森林绿和棕色；车辆与城堡通过 `material.color` 乘原有 atlas 加深配色，保留车身、玻璃、轮胎和石墙的纹理细节，无新增或派生纹理。调整仅作用于这些物体的局部材质，不改变人物肤色和全局光照，也不写回原始 GLB 或贴图，来源校验值保持有效。

本轮配色、欢迎标题和车辆静态停放调整的最终验证结果尚未追加。

## 人物：Quaternius Ultimate Modular Men / Women

- 官方资源页：[Men Pack](https://quaternius.com/packs/ultimatemodularcharacters.html)、[Women Pack](https://quaternius.com/packs/ultimatemodularwomen.html)。
- 授权：两套包分别附有 CC0 1.0 许可，官方页面明确允许个人和商业项目使用。
- 原始许可：[男性角色](./quaternius-men-LICENSE.txt)、[女性角色](./quaternius-women-LICENSE.txt)。
- 选用 8 款现代服装人物：男女各 4 款，覆盖西装、休闲装、连帽衫、工作服等。文件位于 `public/models/city/characters/`。
- 从官方包提供的公开文件入口下载原始自包含 glTF。离线保留骨骼和 `Idle_Neutral`、`Walk`、`Interact` 三段实际动作，剔除其他动画与西装角色附带的独立道具，导出 GLB。8 款共 5,519,384 bytes。
- 可复现本地转换脚本：`scripts/prepare-city-characters.mjs`，不联网、不自动下载资源，不需要新依赖。具体参数见脚本帮助。
- [逐个来源与校验清单](./quaternius-city-characters.json) 包含原始/输出 SHA256、体积、面数及处理说明。

## 车辆：Kenney Car Kit 3.1

- 作者与官方资源页：[Kenney — Car Kit](https://kenney.nl/assets/car-kit)。
- 授权：Creative Commons Zero（CC0 1.0），包内许可明确允许个人、教育和商业用途。
- 原始许可：[kenney-car-kit-LICENSE.txt](./kenney-car-kit-LICENSE.txt)。
- 下载：通过官方页面的免费「Continue without donating」入口获取，不使用第三方镜像。
- 官网只保留实际使用的 GLB，文件放在 `public/models/city/vehicles/`。原始 ZIP 和未使用的模型不纳入产品资源。
- 接入时统一尺寸和方向，沿用原始 atlas 并应用官网局部乘色；无模型时使用原有简化车辆。
- 使用 `sedan.glb`、`taxi.glb`、`van.glb` 三款，原模型各自包含四个车轮；三者共用的 `Textures/colormap.png` 一并本地保存。
- 所有车辆保留固定停放位置，车身和车轮均保持静止。
- 逐个体积、面数、校验值及贴图依赖见 [city-vehicles-manifest.json](./city-vehicles-manifest.json)。

## 树木、街景、棚内家具与城堡布景

从 Kenney 的 Nature Kit、Furniture Kit、Castle Kit、City Kit (Roads) 选用 16 款小型模型。城堡作为片场布景，科技城市主题保持不变。

全部资源、原始许可、源文件校验值及合并外部纹理为自包含 GLB 的处理记录见 [city-props.md](./city-props.md) 与 [city-props-manifest.json](./city-props-manifest.json)。

## Tripo 图库核对

用户指定的 [Tripo 图库](https://studio.tripo3d.ai/zh) 已查阅，但本次未从 Tripo 下载或采用人物、车辆模型。

[官方图库 FAQ](https://studio.tripo3d.ai/3d-model-gallery/) 说明：支持 GLB 等格式，下载需账户且额度依套餐，商业使用须核对各模型许可。已检查的社区模型未提供足以确认官网使用权的授权依据，不能将可预览或可下载等同于可商用。

未来替换为 Tripo 素材时，应保存对应模型的作者、详情链接、许可或作者授权及下载日期，再更新本文件。
