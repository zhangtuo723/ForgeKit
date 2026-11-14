# 官网城市环境与摄影棚道具

下载与授权核对日期：2026-11-14。作者：Kenney（https://kenney.nl）。

本批从作者官方页面的免费入口下载，不使用第三方镜像。四个资源包及包内 `License.txt` 均标注 CC0 1.0；原始许可保存在本目录。只选用下列 16 个静态模型，未将完整资源包放入产品。

## 来源与许可

| 官方资源包 | 用途 | 原始许可 |
| --- | --- | --- |
| [Nature Kit](https://kenney.nl/assets/nature-kit) | 分叉阔叶、针叶、棕榈树 | [kenney-nature-kit-LICENSE.txt](./kenney-nature-kit-LICENSE.txt) |
| [Furniture Kit](https://kenney.nl/assets/furniture-kit) | 盆栽、木凳、垃圾桶、摄影棚家具 | [kenney-furniture-kit-LICENSE.txt](./kenney-furniture-kit-LICENSE.txt) |
| [Castle Kit](https://kenney.nl/assets/castle-kit) | 城堡影视布景 | [kenney-castle-kit-LICENSE.txt](./kenney-castle-kit-LICENSE.txt) |
| [City Kit (Roads)](https://kenney.nl/assets/city-kit-roads) | 城市路灯 | [kenney-city-kit-roads-LICENSE.txt](./kenney-city-kit-roads-LICENSE.txt) |

## 选用清单

模型位于 `public/models/city/props/`。尺寸为原始模型的世界包围盒 X × Y × Z，接入时按真实用途统一比例并将脚底归零。原始模型单位不等同于场景米制。

| 产品文件 | 原包文件 | 原始尺寸 X × Y × Z | 三角面 | 文件字节 |
| --- | --- | --- | ---: | ---: |
| `tree-oak.glb` | `tree_plateau.glb` | 0.6117 × 1.249 × 0.6549 | 215 | 16,304 |
| `tree-pine.glb` | `tree_pineRoundF.glb` | 0.532 × 1.254 × 0.532 | 214 | 16,264 |
| `tree-palm.glb` | `tree_palmDetailedTall.glb` | 1.463 × 1.423 × 1.463 | 336 | 28,204 |
| `planter-tall.glb` | `pottedPlant.glb` | 0.2121 × 0.654 × 0.2415 | 60 | 7,576 |
| `planter-small.glb` | `plantSmall1.glb` | 0.0947 × 0.14 × 0.0947 | 102 | 8,224 |
| `bench.glb` | `benchCushionLow.glb` | 0.42 × 0.2 × 0.22 | 138 | 10,268 |
| `trashcan.glb` | `trashcan.glb` | 0.2077 × 0.4279 × 0.2341 | 68 | 6,452 |
| `sofa.glb` | `loungeDesignSofa.glb` | 1.12 × 0.4 × 0.41 | 116 | 9,128 |
| `coffee-table.glb` | `tableCoffeeGlass.glb` | 0.661 × 0.23 × 0.4 | 140 | 9,428 |
| `coat-rack.glb` | `coatRackStanding.glb` | 0.2728 × 0.77 × 0.2728 | 190 | 13,288 |
| `floor-lamp.glb` | `lampRoundFloor.glb` | 0.152 × 0.86 × 0.1756 | 76 | 6,600 |
| `castle-tower.glb` | `tower-square.glb` | 1 × 1.31 × 1 | 176 | 24,152 |
| `castle-gate.glb` | `wall-narrow-gate.glb` | 0.63 × 1.31 × 1 | 192 | 24,680 |
| `castle-wall.glb` | `wall-narrow.glb` | 0.5 × 1.31 × 1 | 126 | 19,744 |
| `castle-flag.glb` | `flag-wide.glb` | 0.1064 × 0.8656 × 0.5469 | 256 | 33,040 |
| `street-light.glb` | `light-curved.glb` | 0.05 × 0.675 × 0.225 | 92 | 20,976 |

合计 **254,328 字节**（约 248.4 KiB），**2,497 三角面**，为每种模型各放一件时的几何统计；场景实例数量会另增绘制开销。

## 加工与接入说明

- 保留原始几何、材质和顶点颜色，不重新建模；仅为产品重命名文件。
- Castle Kit 的四个零件以及道路路灯原本引用各自的 `Textures/colormap.png`。已将 PNG 直接嵌入对应 GLB 的二进制 buffer，避免不同资源包同名贴图冲突；全部 16 个产品 GLB 均无外部文件依赖。
- `tree-oak.glb` 是产品沿用的槽位名，实际来源为 `tree_plateau.glb`，是分叉树干和三层展开树冠；不表示植物品种鉴定。针叶树来源为 `tree_pineRoundF.glb`，棕榈来源为 `tree_palmDetailedTall.glb`。
- `bench.glb` 选用长木凳 `benchCushionLow.glb`；非初选时的单人木椅。
- `castle-gate.glb` 是带穿行孔洞的石拱门 `wall-narrow-gate.glb`，`castle-wall.glb` 是窄长城墙 `wall-narrow.glb`，不是初选的木门扇或方塔。城堡零件供影视布景组合使用，不替换城市科技楼。
- 城堡墙和拱门的展开方向主要在原模型 Z 轴上，接入时根据布景朝向旋转。家具部分原点并不居中，须通过包围盒统一放置。

## 验证

通过本地 Three.js GLTFLoader 独立加载并渲染全部选中模型，未出现加载或页面错误；检查了树冠、石拱开洞、长墙、长木凳和材质颜色。
完整尺寸、源文件及输出文件 SHA-256、格式加工记录见 [city-props-manifest.json](./city-props-manifest.json)。
原始下载包、筛选脚本及模型联系表位于开发临时目录 `tmp/city-props/`，不纳入线上静态资源。
