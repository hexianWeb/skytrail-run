import * as THREE from 'three'
import { random } from './game.js'

// Loose gravel has small, bright split faces. The larger rocks retain broad
// bands of the same grey stone, with a few pale mineral inclusions.
export function makeGravel(loose){
  const rand=random(loose?23111:84377)
  const int=n=>Math.floor(rand()*n)
  const palette=[0x76767a,0x868587,0x949397,0xa2a2a4,0xafafb0,0xbebcb8,0xd0cdc7,0xdcdad3]
  const cells=Array.from({length:256},()=>2+int(3))
  const set=(x,y,shade)=>{cells[(15-(y&15))*16+(x&15)]=shade}
  for(let i=0;i<(loose?42:28);i++){
    const x=int(16),y=int(16),w=2+int(loose?2:5),h=1+int(3)
    const base=1+int(5)
    for(let j=0;j<h;j++){
      for(let k=0;k<w;k++)set(x+k+(j>>1),y+j,base+int(2))
    }
  }
  for(let i=0;i<(loose?37:13);i++){
    const x=int(16),y=int(16),shade=3+int(4)
    set(x,y,shade+1)
    if(int(3))set(x+1,y,shade)
    set(x,y+1,shade-3)
    if(!loose||int(2))set(x+1,y+1,shade-2)
  }
  const data=new Uint8Array(16*16*4)
  cells.forEach((shade,i)=>{
    const color=palette[shade]
    data.set([color>>16,color>>8&255,color&255,255],4*i)
  })
  const texture=new THREE.DataTexture(data,16,16)
  texture.name=loose?'Gravel':'Split stone'
  texture.colorSpace=THREE.SRGBColorSpace
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.magFilter=THREE.NearestFilter
  texture.minFilter=THREE.NearestMipmapLinearFilter
  texture.generateMipmaps=texture.needsUpdate=true
  return texture
}
