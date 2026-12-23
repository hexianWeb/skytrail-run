import * as T from 'three'
import {random} from './game.js'

// Original block-sized tiles. Author all faces at the same 16 texels per metre.
export function makeBlockArt(){
  const rand=random(3922422848),int=n=>Math.floor(n*rand())
  const wrap=v=>v&15
  function tile(fn){
    const pixels=new Uint8Array(16*16*4)
    for(let y=0;y<16;y++)for(let x=0;x<16;x++){
      const c=fn(x,y)
      pixels.set([c>>16,(c>>8)&255,c&255,255],4*((15-y)*16+x))
    }
    const map=new T.DataTexture(pixels,16,16)
    map.colorSpace=T.SRGBColorSpace
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.magFilter=T.NearestFilter
    map.minFilter=T.NearestMipmapLinearFilter
    map.generateMipmaps=map.needsUpdate=true
    return map
  }
  const field=(w,h,n)=>{
    const p=Array.from({length:256},()=>int(3)-1)
    for(let j=0;j<n;j++){
      const x=int(16),y=int(16),a=1+int(w),b=1+int(h),v=int(5)-2
      for(let dx=0;dx<a;dx++)for(let dy=0;dy<b;dy++)p[wrap(y+dy)*16+wrap(x+dx)]=v
    }
    return (x,y)=>p[wrap(y)*16+wrap(x)]
  }
  const color=(list,i)=>list[Math.max(0,Math.min(list.length-1,i))]
  const grain=[0x302719,0x423424,0x503e29,0x614c31,0x705938,0x806744,0x957650,0x9d8053]
  const lengthwise=field(2,7,70),bands=[0,3,4,3,1,4,5,3,2,5,4,5,2,3,5,3]
  const log=tile((x,y)=>color(grain,bands[x]+Math.round(.73*lengthwise(x,y))+(int(7)===0?-1:0)))
  const end=[0x513d27,0x735838,0x917047,0xa28151,0xb3935d,0xc4a46d,0xd5b87c,0xe2c690,0xf0d4a4]
  const log_top=tile((x,y)=>{
    const a=Math.min(x,15-x),b=Math.min(y,15-y)
    const r=Math.min(a,b)
    if(!r||a+b<4)return color(grain,2+int(3))
    const ring=[0,6,5,3,6,5,3,5][r]
    return color(end,ring+int(3)-1)
  })
  return {log,log_top}
}

// Use the same warm masonry as the deck. Moving blocks keep a solid stone
// face. The GLB parts and their baked distant poses use top-down UVs.
export function applyMasonry(models,tiles){
  const maps={}
  for(const [name,key] of Object.entries({brick:'brick',moss:'moss',rs_stone:'wall'})){
    if(!tiles[key])continue
    const map=maps[name]=tiles[key].clone()
    map.flipY=false
    map.needsUpdate=true
  }
  for(const kind of ['jump','slide','piston','collapse']){
    models[kind].scene.traverse(node=>{
      if(!node.isMesh)return
      const key=node.material.name.split(' / ').pop()
      if(maps[key])node.material.map=maps[key]
    })
  }
  return maps
}
