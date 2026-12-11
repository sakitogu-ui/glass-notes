# Glass Notes · 桌面玻璃便签

Windows 上的桌面便签小工具：复古奶油配色、单行待办、到点右下角弹窗提醒、贴边自动收起。
基于 Electron，纯本地运行，不联网、不上传任何数据。

![截图](docs/screenshot.png)

> **关于名字**：项目最早是深色玻璃风，名字沿用了下来；后来按使用习惯改成现在这套复古奶油配色，玻璃那层（半透明、噪点、顶部高光、圆角）仍然保留，只是底色从深蓝换成了纸色。所以它现在看着更像一张纸卡，但叫 Glass Notes。

## 功能

- **待办**：一行一条，写、勾、删；支持「推迟 10 分钟」。
- **日期与过期**：新建时记住当天日期；过了午夜还没完成，自动归入「已过期」分组，标红并显示原日期。
- **提醒**：可设时间，支持不重复 / 每天 / 工作日 / 每周；到点在屏幕右下角弹出提醒窗，可选「完成 / 10 分钟后再提醒 / 知道了」。
- **历史记录**：勾选完成即从列表移除，进底部历史；默认折叠，没有记录时整条隐藏。
- **贴边隐藏**：拖到屏幕任意一边会自动吸附，停 0.9 秒后滑出屏幕只留 4px；鼠标碰到边缘滑出，移开再收起。
- **窗口尺寸**：初始 303×470，可自由缩放（最小 280×320）；关掉再开恢复上次的大小和位置。
- **置顶**：右上角图钉按钮。

## 快速开始

需要 Node.js 18+。

```bash
git clone https://github.com/<你的用户名>/glass-notes.git
cd glass-notes
npm install
npm start
```

也可以直接下载仓库，双击 `start.cmd`（若存在）或执行 `npx electron .`。

## 数据与配置

| 内容 | 位置 |
| --- | --- |
| 待办数据 | `%APPDATA%\glass-notes\todos.json` |
| 上一版备份 | `%APPDATA%\glass-notes\todos.json.bak`（每次写入前自动留一份） |
| 窗口位置与大小 | `%APPDATA%\glass-notes\window.json` |

删掉 `window.json` 可以回到 303×470 的初始尺寸；删掉 `todos.json` 会清空所有待办。

数据结构（每条）：

```json
{
  "id": "唯一 id",
  "text": "待办内容",
  "done": false,
  "due": "2026-12-11T10:00:00.000Z",
  "repeat": "none | daily | weekday | weekly",
  "firedAt": 0,
  "createdAt": 1796970000000,
  "day": "2026-12-11",
  "doneAt": 0
}
```

## 目录结构

```
main.js        主进程：窗口、贴边动画、提醒调度、数据读写
preload.js     通过 contextBridge 暴露给页面的安全接口
renderer.js    列表渲染、日期与过期判定、历史记录
index.html     主界面
popup.html     右下角提醒窗
popup.js       提醒窗逻辑
styles.css     全部样式（配色、尺寸、响应式）
```

## 交互说明

- 拖动标题栏移动窗口；拖动四边四角缩放。
- 鼠标悬停在某条待办上，日期标签会让位给「推迟 / 删除」。
- 贴边收起后，鼠标移到屏幕边缘那条细线即滑出；移开 0.6 秒后重新收起。
- 收起期间窗口会临时置顶，以免边缘条被其他窗口遮住。

## 打包成 exe（可选）

仓库未内置打包配置，可以用 `electron-builder`：

```bash
npm i -D electron-builder
npx electron-builder --win portable
```

产物在 `dist/`。

## 已知限制

- 只在 Windows 上测试过（Windows 10 22H2）。
- 提醒依赖程序运行；关掉程序后不会提醒。需要常驻可自行加开机自启。
- Windows 10 没有系统级亚克力/毛玻璃接口，玻璃效果是用半透明层、噪点与高光模拟的，不会真的模糊桌面背景。
- 时间与日期按本机时区计算。

## License

MIT
