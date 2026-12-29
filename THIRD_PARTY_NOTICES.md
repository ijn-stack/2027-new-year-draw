# 第三方组件与素材声明

## 开源依赖

### lucky-canvas
- **锁定版本**：`1.7.27`（精确锁版，见 `package.json` 与 `package-lock.json`）
- **仓库**：https://github.com/buuing/lucky-canvas / https://github.com/LuckDraw/lucky-canvas
- **文档**：https://100px.net/
- **许可证**：`Apache-2.0`
- **版权声明**：Copyright 2021 Li Dong Qi (`ldq <ldq404@qq.com>`)
- **运行时依赖**：无（`dependencies: {}`）
- **核验备注（2026-12-29）**：
  - 安装包 `package.json` 标注 `"version": "1.7.27"`、`"license": "Apache-2.0"`、`"types": "types/index.d.ts"`、`"module": "dist/index.esm.js"`。
  - 编译产物 `dist/index.esm.js` 内置静态字符串仍为 `1.7.26`（上游发版未同步更新内部常量，API 正常）。
  - `LuckyWheel` 未提供 `destroy()` 方法，且构造时会向 `window` 注册 `resize` 监听和 `MutationObserver`；业务层仅初始化单个 `LuckyWheel` 实例并复用更新配置。

> 本项目完整保留 `lucky-canvas` 的 Apache-2.0 许可声明；完整许可证全文见 `node_modules/lucky-canvas/LICENSE`。

### vite
- **锁定版本**：`6.4.1`（仅 `devDependencies`，用于本地开发与静态构建，不打包至浏览器运行时）
- **许可证**：MIT

## 视觉素材与音效

- **小羊插画 / 灯笼 / 祥云 / 元宝图标**：全部为本项目原创内联 SVG（无外部素材、无版权争议）。
- **烟花 / 彩带效果**：原创轻量 CSS / Canvas 动画。
- **提示音效**：可选 Web Audio API 本地合成短音（无外部音频文件，默认可静音，浏览器阻止播放时静默降级）。
- **字体**：使用系统字体栈（iOS PingFang SC / macOS / 通用 sans-serif），无外部字体 CDN。
