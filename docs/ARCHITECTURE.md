# 架构与数据模型

## 1. 逻辑模块

- **页面层**：游戏页、管理页、中奖弹窗；只负责输入、展示和可访问状态。
- **DrawController**：校验开始条件、建立 pending、锁定交互、调用转盘、接收结束回调并提交一次结果。
- **WheelAdapter**：封装 lucky-canvas 初始化、`play()`、`stop(index)`、结束事件和奖项索引映射。业务层不依赖画布角度细节。
- **GameService**：玩家轮次、暂停、撤销、重置、配置校验和历史查询。
- **StorageRepository**：状态序列化、版本迁移、单 key 写入、导入导出及错误返回。
- **UI effects**：烟花、彩带、音效等非关键效果；失败不得影响抽奖事务。

第一版可以用原生 ES modules 分文件实现，无需框架或复杂依赖注入。

## 2. 状态形状（规范示意）

```json
{
  "schemaVersion": 1,
  "appVersion": "0.1.0",
  "updatedAt": "ISO-8601",
  "game": { "status": "ready", "firstPlayerId": "p1" },
  "players": [
    { "id": "p1", "name": "玩家A" },
    { "id": "p2", "name": "玩家B" }
  ],
  "prizes": [
    { "id": "prize-lucky", "name": "幸运奖", "color": "#D94A45", "image": null }
  ],
  "drawPlan": [
    { "sequence": 1, "playerId": "p1", "prizeId": "prize-lucky", "revealText": "喝饮料" }
  ],
  "completedDraws": [],
  "pendingDraw": null
}
```

完成记录至少保存 `drawId`、`sequence`、玩家 ID 和名称快照、奖项 ID 和名称快照、最终内容快照、完成时间。未来配置修改不能改变历史。时间使用 ISO-8601；首位玩家和计划项中玩家 ID 是事实来源。

## 3. 不变量

1. `players` 恰有两个不同 ID，名称非空且去首尾空格。
2. `prizes` 至少两个有效奖项（默认六个）；ID 唯一、名称非空，颜色有效；可选图片 URL/资源通过本地素材策略校验。
3. `drawPlan.sequence` 从 1 连续、无重复；每项玩家 ID 存在；每项奖项 ID 存在；最终揭晓内容非空。
4. 计划玩家必须按 `firstPlayerId` 轮流：奇数/偶数位置相应交替。允许计划在偶数边界结束。
5. `completedDraws` 是从序号 1 起的连续前缀，最多一条对应每个序号；不能超过计划长度。
6. 无 pending 时，下一条计划序号等于 `completedDraws.length + 1`；有 pending 时它必须正好是下一序号且包含计划快照。
7. 只有 `ready` 可开始；pending 期间不能并发抽奖、撤销、修改引用配置或开始下轮。

## 4. 轮次、玩家切换和撤销

下一轮玩家不由点击顺序计算，而是取 `drawPlan[completedDraws.length]` 的 `playerId`。UI 的当前玩家和次数由已完成数推导。每轮完成后历史长度增加一，下一玩家自然变化。撤销将最近一条完成记录移除并让下一计划重新成为当前项，故玩家同步回到被撤销轮次的玩家；不改计划或首位设置。撤销前保留记录快照用于提示，撤销提交必须一次写入成功。

## 5. 配置编辑策略

已完成记录是只读快照。计划编辑仅允许未完成后缀；如改变首位玩家，必须重新验证未完成计划，不能让当前进行中的 pending 失配。已引用奖项不可直接删除；先修改所有未完成引用后再删除。修改玩家名称不会改写历史名称快照。管理员导入完整备份可以整体替换数据，但导入先验证并可恢复旧状态。

## 6. 状态机

```text
ready --开始且 pending 写入成功--> spinning
spinning --动画结束且完成状态写入成功--> reveal
spinning --刷新/关闭--> restoring --同一结果完成保存--> reveal
spinning --完成保存失败--> save-error (保留 pending)
save-error --重试成功--> reveal
ready/reveal --暂停--> paused
paused --继续--> ready
ready/reveal --无 pending 且有记录，撤销写入成功--> ready
```

中奖弹窗关闭后回到 `ready`；计划耗尽时 `complete`。动画视觉异常不重新执行抽奖：使用 pending 恢复路径或让用户完成同一已锁定结果。
