import { chromium } from 'playwright'
import { readFileSync,existsSync } from 'node:fs'
const dir='output/preview/game/'
const browser=await chromium.launch({executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe'})
try{
  async function board(output,items,top,h){
    const w=items.length*390+18*(items.length+1)
    const page=await browser.newPage({viewport:{width:w,height:h+102}})
    const pictures=items.map(([name,label])=>{
      const src=readFileSync(dir+name+'.png').toString('base64')
      return '<div><section><img src="data:image/png;base64,'+src+'" style="top:-'+top+'px"></section><footer>'+label+'</footer></div>'
    })
    await page.setContent('<!doctype html><meta charset="utf-8"><style>*{margin:0}body{background:#18212a;padding:18px;display:flex;gap:18px;color:#f6f6ef;font:700 25px "Microsoft YaHei",sans-serif}section{width:390px;height:'+h+'px;position:relative;overflow:hidden}footer{text-align:center;line-height:72px}img{position:absolute}em{color:#fbd25d;font-style:normal}</style>'+pictures.join(''))
    await page.screenshot({path:dir+output+'.jpg',quality:96})
    await page.close()
  }
  await board('obstacles',[['log','倒木　<em>跳跃</em>'],['arch','塌拱　<em>滑铲</em>'],['rubble','落石　<em>换道</em>'],['gate-1','活塞门　<em>走空位</em>']],130,568)
  await board('stonework',[['arch','塌拱'],['rubble','落石'],['gate-1','三路活塞门'],['dispenser-face','发射器与砖座']],130,568)
  await board('layers',[['rubble','沙砾落石'],['lava','横向岩浆池'],['channel','中央石道'],['channel-jump','起跳跨过缺口']],130,568)
  await board('islands',[['piers','三连跳　<em>断台</em>'],['pier-flight','越过峡谷'],['pier-landing','落地接跳']],96,643)
  await board('vertical',[['floorArrows-1','左侧通行'],['floorArrows0','中间通行'],['floorArrows1','右侧通行']],100,640)
  await board('mechanisms',[['jump','上推活塞'],['slide','下压活塞'],['piston','侧推活塞'],['collapse','翻板断桥']],130,568)
  await board('collision',[['stagger','撞肩失衡'],['caught','追兵前扑'],['snap','闭喙抓获']],155,560)
  await board('arrows',[['arrow-approach','横射预警'],['arrow-slide','滑铲通过'],['arrow-fall','中箭击落']],118,595)
}finally{await browser.close()}
