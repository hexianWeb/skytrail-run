import * as THREE from 'three'

// Original pixel tiles, written top-to-bottom. One atlas for all four stone
// cubes. The redstone and arrows are separate so they stay legible in shadow.
function texture(palette,...tiles){
  const height=tiles[0].length, stride=tiles[0][0].length
  const width=tiles.length*stride
  const data=new Uint8Array(width*height*4)
  tiles.forEach((tile,n)=>tile.forEach((row,y)=>{
    for(let x=0;x<stride;x++){
      const color=palette[row[x]]
      if(color===undefined)continue
      const i=4*((height-y-1)*width+n*stride+x)
      data[i]=color>>16
      data[i+1]=color>>8
      data[i+2]=color
      data[i+3]=255
    }
  }))
  const map=new THREE.DataTexture(data,width,height)
  map.colorSpace=THREE.SRGBColorSpace
  map.magFilter=map.minFilter=THREE.NearestFilter
  map.needsUpdate=true
  return map
}

const face=[
  '6778899887788876',
  '8bbcaaabbbbaa995',
  '8a98878887989885',
  '8973334664333795',
  '7862112552112685',
  '7963446776443685',
  '8878653223568784',
  '7986420000246794',
  '7895200000025784',
  '7984100000014784',
  '7885200000025784',
  '7986530000356884',
  '7888765445678885',
  '688779abba977885',
  '6877887888777764',
  '5444444544444443'
]

const side=[
  '6778888778898876',
  '79aa998aa998aaa5',
  '7987677887987775',
  '7874555445545574',
  '7875677666766574',
  '6875765667657574',
  '7985867755676574',
  '7885667876767574',
  '7875656777767574',
  '6875777676577584',
  '6875666566766584',
  '7885676777766584',
  '7888887977888874',
  '6987778898878784',
  '5878777767677664',
  '5444444544444443'
]

const lid=[
  '7888887998898886',
  '89aa99889baa9977',
  '8a87666577767875',
  '8985545576556875',
  '8974577557656785',
  '7864676576656785',
  '7865565577865685',
  '7986566876765684',
  '8975667765665684',
  '8984776566755684',
  '7885665677865775',
  '7876556766676775',
  '6877788877787885',
  '7989887898878885',
  '6877777677767775',
  '5555554544555554'
]

const cobble=[
  '7366645665388855',
  '54aa9845448bba95',
  '498887448ba98875',
  '49a88758a8798654',
  '5877543798775499',
  '65444894555549ba',
  '559a89874b984898',
  '4a98987548884677',
  '4988775498765444',
  '5776549987544a98',
  '644445988745a988',
  '449bb44866489877',
  '8498974443547776',
  '738776549bb97444',
  '8457754989886498',
  '9844434988774598'
]

export function stoneAtlas(base){
  const result=texture({
    0:0x09090a,1:0x151416,2:0x242326,3:0x393a40,4:0x51585e,
    5:0x696f76,6:0x797f87,7:0x828990,8:0x8f969e,9:0x9fa6ae,
    a:0xb1b8bf,b:0xbdbfc4,c:0xcac9c3
  },face,side,lid,cobble)
  if(base?.image && typeof document!=='undefined'){
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=16
    const ctx=canvas.getContext('2d')
    if(!ctx)return result
    ctx.drawImage(base.image,0,0,16,16)
    const pixels=ctx.getImageData(0,0,16,16).data
    for(let y=0;y<16;y++)result.image.data.set(pixels.subarray((15-y)*64,(16-y)*64),(y*64+48)*4)
  }
  return result
}

export function redstoneDust(){
  return texture({1:0xab0710,2:0xf5160c,3:0xff3421,4:0xff8d74},[
    '......12........',
    '......22........',
    '......2221......',
    '.......121......',
    '....1...22......',
    '....1122321.....',
    '..1122233321....',
    '2222133443232211',
    '1222234433323222',
    '.....1233321...1',
    '.....112321.1...',
    '....1..22.......',
    '.......22.......',
    '.......1221.....',
    '.........22.....',
    '.........21.....'
  ])
}

export function flightArrow(){
  // Eight pixels of fletching, eighteen of hardwood, six of chipped flint.
  const tail=['.ee.....','.wwee...','ewwwwwe.','bceeeecb',
    'aafbbbaa','feeeeef.','.eeff...','.ff.....']
  const tip=['......','.i....','.lkj..','ajllki',
    'aijkji','.jji..','.i....','......']
  const rows=tail.map((row,y)=>row+(y===3?'bbbccbbbbbbbbbcbbb':y===4?'a'.repeat(18):'.'.repeat(18))+tip[y])
  return texture({
    a:0x54331e,b:0xbb793e,c:0xe5aa62,w:0xfffcf0,e:0xe6e2d8,
    f:0x95918b,i:0x41403f,j:0x7e7d79,k:0xbdbcb7,l:0xf2efe7
  },rows)
}
