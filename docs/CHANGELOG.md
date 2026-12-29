# 变更记录

## 2026-12-29：完成 P0 核心功能实现

- 初始化 Git 仓库与 Vite（`6.4.1`）+ 原生 ES Modules 工程，精确锁定 `lucky-canvas` `1.7.27` 并新增 `THIRD_PARTY_NOTICES.md` 记录 Apache-2.0 声明与源码核验结果（内部常量仍为 `1.7.26`、无 `destroy()` 方法）。
- 实现核心数据模型、校验与业务层：`src/core/defaults.js`、`src/core/schema.js`、`src/core/gameService.js`、`src/core/storageRepository.js`（单 key `newyear-draw:state` 原子写入、导入前自动备份、配额/禁用/损坏处理）。
- 实现 `src/core/wheelAdapter.js`（单实例复用、禁用 `range` 概率、`stopRange: 0` 正中停靠、`prefers-reduced-motion` 缩短动效、Safari 节流看门狗）与 `src/core/drawController.js`（先落盘 `pendingDraw` 再旋转、防连点、刷新恢复、保存失败重试、`drawId` 幂等去重）。
- 实现手机端游戏首页（`src/ui/gamePage.js`）、结果揭晓弹窗（`src/ui/resultModal.js`）、原创羊/灯笼/图标 SVG（`src/ui/icons.js`）及可选轻音效/彩带（`src/ui/effects.js`）。
- 实现管理页（`src/ui/adminPage.js`）：页脚低调入口、默认防误触口令 `2027`（可改、明确非保密说明）、玩家与首位设置、暂停/继续、奖项增删改与引用保护、计划未完成后缀编辑（玩家自动联动）、历史筛选、最近一次撤销、本局/完整重置分离及 JSON 导入导出。
- 添加红金主题与 iPhone Safari 适配样式（`src/styles/main.css`、`100dvh`、安全区、`16px` 输入防缩放、弹窗防穿透、减少动态效果）。
- 新增 `tests/core.test.js`、`tests/controller.test.js` 并通过 `npm test`（12/12）。
- 尚待完成：真机 iPhone Safari 验收与 GitHub Pages 部署确认。
- 更新默认 6 个转盘奖项为：一等奖、二等奖、三等奖、四等奖、惊喜奖、幸运奖；默认演示计划升级为正式 24 轮（第 20 轮为玩家B `惊喜奖` -> `专属惊喜 🎁（项链）`，补全四等奖，重复词调整为摸摸头/捏捏脸，饮料统一为喝一口饮料，一~四等奖使用红包文案）。
- 修复高清屏下 `.wheel-mount` flex 居中导致转盘偏移到左上角的渲染 bug；移除页面中“2026 · 跨年特别局”及“双人”字样，并清理 `schema.js` 内部提示词。
- 升级音效：转盘扇区 crossing 实时触发清脆“哒哒”拨动声；区分惊喜奖/大奖/幸运奖/谢谢参与 4 档庆祝音效。
- 升级视觉：转盘外圈新增 16 盏交替闪烁金色跑马灯（旋转时加速），弹窗区分惊喜奖/大奖/幸运奖/彩蛋样式并加强烟花彩带特效。
- 升级管理页：新增常用词一键点填按钮、批量加 5 轮、以及不消耗轮次的“试看”弹窗预览按钮。

## 2026-12-27：建立项目规范基线

- 新增产品需求、技术设计、架构、UI、开发计划、测试计划、AI 接管说明和 P0/P1/P2 任务清单。
- 明确抽奖按预设索引执行、奖项与最终内容分离、pending 恢复、保存成功后才推进、撤销和重置规则。
- 核对 lucky-canvas 官方 JS/TS 使用文档、LuckyWheel `play()` / `stop(index)` API 和 Apache-2.0 标注；记录文档示例版本与核验到的包版本信息，要求实现前重新核验并锁定。
- 本次未创建业务代码、未安装依赖、未运行业务测试、未部署、未提交或推送。
