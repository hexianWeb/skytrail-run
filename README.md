# 云桥疾行 · Skytrail

一款适合单手操作的 3D 体素跑酷游戏。沿雪山间的石桥和木栈道奔跑，躲开机关、收集矿物，在追兵赶上之前跑完五分半。路线按种子生成，分岔处只继续生成选中的方向。

<p align="center">
  <img src="docs/first-bridge.jpg" width="30%" alt="沿绿宝石换道避开地箭">
  <img src="docs/slide.png" width="30%" alt="滑铲躲过横射箭">
  <img src="docs/piers.png" width="30%" alt="借助金块标记连续跳上断台">
</p>

## 直接试玩

在 [山谷离线版](demo/Skytrail.html) 页面选择下载原始文件，用浏览器打开保存的 HTML。也可先看 [连续过障](demo/Skytrail-Run.mp4) 和 [失误追击](demo/Skytrail-Pursuit.mp4) 两段有声录像。

## 从源码运行

使用 Node.js 22.12 或更新版本。安装依赖后启动本地开发服务。

```sh
npm ci
npm run dev -- --port 5178
```

打开 [本机试玩页](http://127.0.0.1:5178/) 即可开始。画面需要浏览器支持 WebGL 2。声音会在点击「开始奔跑」后启用。

### 手机上玩

```sh
npm run build
node tools/phone.mjs
```

电脑与手机连接同一局域网。用手机扫描 `output/Play-Skytrail.png` 或打开终端显示的地址。工具自动选择本机以 192.168 开头的网卡，也可在命令末尾传入本机局域网 IPv4 地址。服务只向同网段提供打包后的游戏页面，按 Ctrl+C 结束。

构建也会生成可直接打开的离线文件 `output/Skytrail.html` 和静态站点目录 `dist/`。

## 操作

| 手势 | 键盘 | 用途 |
| --- | --- | --- |
| 上划 | ↑ 或 W | 跳过缺口、活塞和岩浆。断台上可在下落时预输入下一跳 |
| 下划 | ↓ 或 S | 滑过横射箭、石拱或低梁。空中下划快速落地 |
| 左右划 | ← → 或 A D | 直道换道，路口转弯。双向岔口可任选一边 |
| 点暂停 | Esc 或 P | 暂停与继续 |
| 点扬声器 | M | 切换声音 |

开局第一座桥有两道向上射箭的机关。沿绿宝石指引穿过空位。贴边再向外划会踉跄，追兵靠近时再次失误会被抓住。

## 开发与验证

- `web/` 包含路线和角色模拟、手势、渲染、音频和界面。运行 `npm test` 可独立验证操作、路线和机关。
- `public/` 已包含运行所需的模型、像素贴图和声音。常规构建无需安装 Blender 或 FFmpeg。
- [Blender 工程索引](art/README.md)列有玩家、追兵、红石机关和场景。部分制作脚本依赖历史参考图、原始皮肤或中间工程，这些输入不随项目分发。
- `npm run minerals` 重建三类矿物。安装 FFmpeg 后可用 `node tools/valley-drums.mjs` 和 `npm run audio` 重新制作鼓乐和音效库。
- 运行 `npx playwright install chromium` 安装浏览器后，可用 `npm run smoke -- --offline` 验证单文件版。运行 `npm run review` 需要本机开发服务监听 5178 端口。

[素材与声音来源](docs/credits.md)

## 下一地貌 · 苇灯泽

沼泽的[美术方案和四个视角](docs/swamp/README.md)已经可以在 Blender 里检查。当前可玩的路线仍是山谷。

[![红木栈桥、睡莲和高脚木屋](docs/swamp/Reedlight-Cover.png)](docs/swamp/README.md)
