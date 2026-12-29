# 2027羊年大吉·双人新年惊喜抽奖

这是一个可在 iPhone Safari 打开的双人跨年抽奖 H5。两位玩家按本地预设计划轮流抽奖，转盘停在指定奖项后直接揭晓对应内容。项目使用 Vite、原生 JavaScript、lucky-canvas 和 localStorage。

## 接管前先读

1. [AGENTS.md](AGENTS.md)：协作、范围和变更规则。
2. [docs/PRD.md](docs/PRD.md)：产品行为与业务规则。
3. [docs/TECHNICAL_DESIGN.md](docs/TECHNICAL_DESIGN.md)：技术选择和故障处理。
4. [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)：模块边界及数据模型。
5. [docs/UI_DESIGN.md](docs/UI_DESIGN.md)：页面和视觉要求。
6. [docs/DEVELOPMENT_PLAN.md](docs/DEVELOPMENT_PLAN.md)、[docs/TEST_PLAN.md](docs/TEST_PLAN.md)：阶段与验收。
7. [docs/AI_HANDOFF.md](docs/AI_HANDOFF.md)：Gemini Antigravity 接管流程。
8. [docs/TASKS.md](docs/TASKS.md)：P0/P1/P2 清单。

`docs/CHANGELOG.md` 记录规范和后续实现的重要变化。

## 项目边界

- 两位玩家轮流抽取管理员预设结果。转盘奖项和最终揭晓内容是两个字段。
- 第一版本地单设备运行，使用 `localStorage` 保存；无账户、数据库、服务端或付费 API。
- 管理密码仅减少普通玩家误操作，不保护预设内容免受查看或修改。
- 本项目不是商业彩票、付费抽奖或正式营销抽奖平台。
- 本仓库的目标部署方式是 GitHub Pages 静态站点；部署及公开前仍需按接管流程确认。

## 本地运行

需要 Node.js 22 或兼容版本：

```sh
npm ci
npm run dev
```

运行检查和生产构建：

```sh
npm test
npm run build
```

构建产物位于 `dist/`。`.github/workflows/deploy.yml` 会在推送到 `main` 后运行测试、构建并部署到 GitHub Pages；在仓库 Settings → Pages 中将 Source 设为 **GitHub Actions**。

## 数据和发布说明

- 玩家改名、管理口令、历史和手机上修改的计划保存在当前设备 Safari 的 `localStorage`，不会随网页部署同步到其他设备。
- GitHub Pages 是可通过网址访问的静态网站。仓库中的默认配置会随代码公开；不要提交带个人资料的完整 JSON 备份或其他私密内容。
- 管理口令仅用于减少误操作，不保护静态代码或本机数据免受查看。

## 参考资料

- [lucky-canvas GitHub 仓库](https://github.com/buuing/lucky-canvas)
- [lucky-canvas 官方文档](https://100px.net/)
- [官方 JS/TS 使用说明](https://100px.net/usage/js.html)
- [官方 LuckyWheel API 文档](https://docs.100px.net/docs/wheel)

首次采用依赖时必须核对实际安装版本、API 和许可证，锁定精确版本并记录在依赖锁文件中；不得直接把 `latest` 当作可复现版本。核验日期及方案见 [技术设计](docs/TECHNICAL_DESIGN.md)。
