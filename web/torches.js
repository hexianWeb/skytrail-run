import * as T from 'three'

function pixelMap(rows,colors){
  const pixels=new Uint8Array(rows[0].length*rows.length*4)
  let i=0
  for(let y=rows.length-1;y>=0;y--)for(const key of rows[y]){
    const c=colors[key]
    pixels[i++]=c>>16
    pixels[i++]=c>>8
    pixels[i++]=c
    pixels[i++]=c===undefined?0:255
  }
  const tex=new T.DataTexture(pixels,rows[0].length,rows.length)
  tex.colorSpace=T.SRGBColorSpace
  tex.magFilter=tex.minFilter=T.NearestFilter
  tex.needsUpdate=true
  return tex
}

// Two texels across the shaft and ten from the deck to the bright end.
// The cap samples the two brightest rows, never a stretched wooden side.
export function torchBatch(){
  const geometry=new T.BoxGeometry(2/16,10/16,2/16)
  const {normal,uv}=geometry.attributes
  for(let i=0;i<uv.count;i++){
    const top=normal.getY(i)
    const side=Math.abs(normal.getX(i))
    const u=uv.getX(i),v=uv.getY(i)
    uv.setXY(i,.5*(side+.008+u*.984),top===1?.8+v*.2:top===-1?v*.2:v)
  }
  const map=pixelMap([
    'YWWY','OYYO','roOr','6343','5342','4532','3421','5322','4211','3210'
  ],{
    0:0x54391e,1:0x674426,2:0x81552d,3:0x916538,4:0xaa7a42,
    5:0xc18e52,6:0xd69850,r:0xd9551b,o:0xf17a16,O:0xff9a17,Y:0xffdf48,W:0xfffee5
  })
  const material=new T.MeshBasicMaterial({map})
  material.addEventListener('dispose',()=>map.dispose())
  return {geometry,material,mesh:null}
}

// Both particle types share the torch instance positions. No point lights,
// timers or per-torch scene objects. Keep just the nearest visible stretch.
export function torchEffects(root){
  const quad=new T.PlaneGeometry(1,1)
  const tmp=new T.Object3D()
  const capacity=32
  function batch(name,map,smoke){
    const mat=new T.MeshBasicMaterial({map,transparent:smoke,depthWrite:!smoke,
      alphaTest:.35,opacity:smoke ? .68 : 1,toneMapped:false})
    const mesh=new T.InstancedMesh(quad,mat,capacity)
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled=false
    mesh.name=name
    root.add(mesh)
    return mesh
  }
  const fire=batch('Wick',pixelMap([
    '...o...','..oyo..','..oyyo.','.oywyo.','.oywyo.','..oyo..','...o...'
  ],{o:0xff890c,y:0xffde34,w:0xfffee4}),false)
  const smoke=batch('Smoke',pixelMap([
    '...##.','..#.##','.####.','##.##.','.###..','..#...'
  ],{'#':0x484546}),true)
  function put(mesh,x,y,z,size){
    if(mesh.count===capacity)return
    tmp.position.set(x,y,z)
    tmp.scale.setScalar(size)
    tmp.updateMatrix()
    mesh.setMatrixAt(mesh.count++,tmp.matrix)
  }
  function update(posts,time,camera){
    if(!posts?.visible||!camera){fire.count=smoke.count=0;return}
    const {x:cx,z:cz}=camera.position
    tmp.quaternion.copy(camera.quaternion)
    const a=posts.instanceMatrix.array
    const tick=Math.floor(time*18)/18
    fire.count=smoke.count=0
    for(let i=0;i<posts.count;i++){
      const x=a[16*i+12],y=a[16*i+13]+.3125,z=a[16*i+14]
      if((x-cx)**2+(z-cz)**2>24**2)continue
      const phase=Math.abs(x*7.73+z*3.05)
      const flame=(phase+tick*2.31)%1
      const size=.15+.045*Math.sin(flame*6.283)
      put(fire,x+.018*Math.sin(7*flame+phase),y+.005+.052*flame,z,size)
      const age=(phase+tick*.92)%1
      if(age<.22||age>.91)continue
      const t=(age-.22)/.69
      put(smoke,x+.13*t*Math.sin(phase+t*3.4),y+.145+.49*t,z+.076*t*Math.cos(phase),
        .036+.087*Math.sin(Math.PI*t))
    }
    fire.instanceMatrix.needsUpdate=smoke.instanceMatrix.needsUpdate=true
  }
  function dispose(){
    for(const mesh of [fire,smoke]){
      mesh.removeFromParent()
      mesh.material.map.dispose();mesh.material.dispose();mesh.dispose()
    }
    quad.dispose()
  }
  return {update,dispose}
}
