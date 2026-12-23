# 《云桥疾行》素材与声音来源

## 配乐与音效

游戏循环播放的 `valley.mp3` 由[山谷鼓乐脚本](../tools/valley-drums.mjs)合成，共 32 小节，每分钟 122 拍。心跳由 [Web Audio](../web/sound.js) 实时生成。配乐未采样参考视频的音轨。

下表列出本版采用的外部录音。原作者均以 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布这些素材。项目将选段剪辑、混音后，用[音效打包脚本](../tools/audio-pack.mjs)生成游戏音效库。

| 用途 | 作者与原始资源页 |
|---|---|
| 石桥与木桥脚步、碰撞、机关撞击 | Kenney Vleugels · [Impact Sounds](https://kenney.nl/assets/impact-sounds) |
| 脚步、衣料摩擦、金属卡扣与飞箭掠过 | Kenney Vleugels · [RPG Audio](https://kenney.nl/assets/rpg-audio) |
| 矿物拾取 | Kenney Vleugels · [Interface Sounds](https://kenney.nl/assets/interface-sounds) |
| 跳跃、滑铲发力声与坠落惊叫 | Brandon Song（wolfwoot）· [Voice Clip Pack – Male Adventurer RPG](https://opengameart.org/content/voice-clip-pack-male-adventurer-rpg) |
| 追兵远吼、逼近与扑咬 | Breviceps · [龙吼](https://freesound.org/people/Breviceps/sounds/479380/)、abhisheky948 · [犬吼](https://freesound.org/people/abhisheky948/sounds/625500/)、Bidone · [渡鸦](https://freesound.org/people/Bidone/sounds/66763/)，另叠加上表中的木材撞击声 |

## 美术与运行库

[美术制作脚本](../art/)涵盖角色、追兵、场景和动画。部分桥面、岩土和植被纹理在[制作时](../art/ref/closeup.py)混合了项目参考视频的画面取样。木材纹理和矿物图形分别由[方块贴图脚本](../web/block-art.js)和[矿物生成脚本](../tools/minerals.mjs)绘制。角色皮肤已嵌入玩家模型。

游戏使用 [Three.js](https://github.com/mrdoob/three.js)（MIT，Copyright © 2010–2026 three.js authors）。上表的 CC0 声明仅适用于列出的原始录音。游戏代码、配乐、角色皮肤、模型、动画及其他美术素材的许可范围需分别确认。
