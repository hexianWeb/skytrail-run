import * as THREE from 'three'

// One repeating patch of exposed voxel faces. Each tree wraps as a unit, out of
// sight beneath the foothills. No chunks, buffers or textures change while running.
const COUNT = 72, STEP = 1.5, PERIOD = STEP * COUNT
const maps = ['grass_top', 'grass_side', 'dirt', 'rock', 'snow', 'leaves', 'spruce', 'log', 'water']
const dirs = [[1, 0, .86], [-1, 0, .66], [0, 1, .75], [0, -1, .92]]
const { sin, cos, round, min, max, abs, hypot, PI } = Math

function landscape() {
  const positions = [], uvs = [], data = [], indices = []
  let ax, az, distant = false, seed = 829452
  const rnd = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296

  function face(x, y, z, ux, uz, rise, vz, tex, light) {
    const n = positions.length / 3
    const du = abs(ux) + abs(uz), dv = rise || abs(vz)
    positions.push(x,y,z, x+ux,y,z+uz, x+ux,y+rise,z+uz+vz, x,y+rise,z+vz)
    uvs.push(0,0, du,0, du,dv, 0,dv)
    for (let j = 0; j < 4; j++) data.push(ax, az, light, tex + (distant ? 10 : 0))
    indices.push(n,n+1,n+2, n,n+2,n+3)
  }
  function top(x,z,y,w,d,tex,v) {
    face(x-w*.5,y,z+d*.5,w,0,0,-d,tex,v)
  }
  function wall(x,z,y,h,nx,nz,w,d,tex,v) {
    face(x+(nx-nz)*w*.5, y, z+(nz+nx)*d*.5, nz*w, -nx*d, h, 0, tex, v)
  }
  function box(x,z,y,w,d,h,tex,v) {
    top(x,z,y+h,w,d,tex,v)
    for (const [nx,nz,shade] of dirs) wall(x,z,y,h,nx,nz,w,d,tex,v*shade)
  }

  // Sample both sides of the wrap with the same periodic height function.
  const N = COUNT, heights = new Int8Array(N*N)
  const at = (i,j) => heights[((i+N)%N)*N+(j+N)%N]
  const sea = -23
  for (let i=0; i<N; i++) for (let j=0; j<N; j++) {
    const u=i*2*PI/N, v=j*2*PI/N
    const river = abs(sin(u+.68*sin(v)+.24*cos(3*v)))
    const folds = 2.1*cos(3*u+v)+2.2*sin(4*v-2*u)+1.3*cos(6*u+5*v)+.7*sin(10*v+9*u)
    heights[i*N+j] = min(-7,round(-26+min(17,river*28)+folds))
  }
  const trees = []
  for (let i=0; i<N; i++) for (let j=0; j<N; j++) {
    ax = (i-N/2)*STEP
    az = (j-N/2)*STEP
    const h=at(i,j), tone=.93+.12*rnd()
    if (h<=sea) {
      top(ax,az,sea,STEP,STEP,8, h===sea ? 1.28 : tone)
      continue
    }
    const slope = max(abs(h-at(i+1,j)),abs(h-at(i,j+1)),abs(h-at(i-1,j)),abs(h-at(i,j-1)))
    const cliff = (slope>=3 && h < -9 && rnd()<.7) || h<=sea+1
    const tree = !cliff && h>sea+2 && i%3===0 && j%3===0 && rnd()<.42
    top(ax,az,h,STEP,STEP,cliff?3:0,tree ? .57 : tone)
    for (const [nx,nz,shade] of dirs) {
      const lo=max(sea,at(i+nx,j+nz))
      if (lo>=h) continue
      if (!cliff) wall(ax,az,h-1,1,nx,nz,STEP,STEP,1,shade*tone)
      const deep=h-lo-(cliff?0:1)
      if (deep>0) wall(ax,az,lo,deep,nx,nz,STEP,STEP,cliff||deep>1?3:2,shade*tone*.93)
    }
    if (tree) trees.push([ax+.6*rnd()-.3,az+.6*rnd()-.3,h])
  }
  for (const [x,z,h] of trees) {
    ax=x; az=z
    const fir = rnd()<.6
    const unit = .73+.22*rnd()
    const v = .9+.27*rnd()
    box(x,z,h,.67,.67,unit*4.3,7,.91)
    // Notched crowns with dark lower boughs and a lit crown. Never exceed bridge level.
    const rows=fir ? [[1.5,3.4],[2.5,2.3],[3.5,2.8],[4.5,1.8],[5.5,1]] :
      [[2.25,3.8],[3.25,4.1],[4.25,2.6]]
    for (const [level,size] of rows) {
      const w=size*unit, l=v*(.72+level*.083), m=fir?6:5
      const y=h+level*unit
      if (size>2.7) {
        box(x,z,y,w,w*.59,unit,m,l)
        for (const sign of [-1,1]) box(x,z+sign*w*.3975,y,w*.56,w*.205,unit,m,l)
      } else box(x,z,y,w,w,unit,m,l)
    }
  }

  // A distant ring of stepped peaks, anchored to the camera's travelling centre.
  // Beneath the track's visible radius the ring stays well below the deck.
  distant=true; ax=az=0
  const peaks=[]
  for (let i=0; i<14; i++) {
    const a=(i+rnd()*.33)*2*PI/14, r=78+rnd()*17
    const x=r*cos(a), z=r*sin(a), h=13+rnd()*13
    peaks.push([x,z,h,.78+.23*rnd()], [x-10*sin(a),z+10*cos(a),h-5,.81])
  }
  const stride=2.5, M=46, edge=2*M+1
  const land=new Int8Array(edge*edge).fill(-34)
  const level=(i,j)=>land[(i+M)*edge+j+M]
  for (let i=-M; i<=M; i++) for (let j=-M; j<=M; j++) {
    const x=i*stride, z=j*stride, r=hypot(x,z)
    if (r<39 || r>112) continue
    let height=2+3.8*cos(x*.11+z*.13)+2.6*sin(z*.18-x*.08)
    for (const [px,pz,h,k] of peaks) {
      const a=abs(x-px), b=abs(z-pz)
      height=max(height,h-k*(max(a,b)+.47*min(a,b)))
    }
    const lift=1.3*sin(x*.25+z*.15)+.9*cos(z*.28-x*.09)+rnd()
    land[(i+M)*edge+j+M]=round(min(height+lift,(r-63)*1.13+lift))
  }
  for (let i=-M+1; i<M; i++) for (let j=-M+1; j<M; j++) {
    const x=i*stride, z=j*stride, h=level(i,j)
    if (h<=-30) continue
    const v=.91+.11*rnd()
    const snow=h>10+sin(.21*x)+cos(.35*z), green=h<1
    const cap=snow?.32:green?1:0
    top(x,z,h,stride,stride,snow?4:green?0:3,v)
    for (const [nx,nz,shade] of dirs) {
      if (nx*x+nz*z>10) continue
      const y=level(i+nx,j+nz)
      if (y>=h) continue
      if (cap) wall(x,z,h-cap,cap,nx,nz,stride,stride,snow?4:1,v*shade)
      if (y<h-cap) wall(x,z,y,h-cap-y,nx,nz,stride,stride,3,v*shade)
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2))
  geo.setAttribute('tileData',new THREE.Float32BufferAttribute(data,4))
  geo.setIndex(indices)
  return geo
}

export function createValley(scene, tiles) {
  const previousFog=scene.fog
  const fog=scene.fog=new THREE.Fog(0xcde7f8,24,73)
  const horizon=new THREE.Color(0xcde7f8)
  const centre=new THREE.Vector2()
  const time={value:0}
  const uniforms={centre:{value:centre}, haze:{value:horizon}}
  maps.forEach((name,i)=>{ uniforms['tile'+i]={value:tiles[name]} })
  const terrain=new THREE.Mesh(landscape(),new THREE.ShaderMaterial({
    uniforms,
    vertexShader:`
      uniform vec2 centre;
      attribute vec4 tileData;
      varying vec4 surface;
      varying float mist;
      void main(){
        vec3 p=position;
        bool farHill=tileData.w>9.5;
        if(farHill) p.xz+=centre;
        else p.xz-= ${PERIOD.toFixed(1)} * floor((tileData.xy-centre)/${PERIOD.toFixed(1)}+0.5);
        float d=length(p.xz-centre);
        if(!farHill) p.y-=32.0*smoothstep(39.,50.,d);
        mist=farHill ? 0.12+0.39*smoothstep(63.,114.,d) : 0.01+0.42*smoothstep(13.,58.,d);
        surface=vec4(uv,tileData.z,farHill?tileData.w-10.:tileData.w);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      uniform vec3 haze;
      ${maps.map((_,i)=>'uniform sampler2D tile'+i+';').join('\n')}
      varying vec4 surface;
      varying float mist;
      void main(){
        vec4 texel;
        ${maps.map((_,i)=> (i===maps.length-1?'':('if (surface.w < '+i+'.5) '))+
          'texel=texture2D(tile'+i+',surface.xy);').join(' else ')}
        if(texel.a<0.37) discard;
        gl_FragColor=vec4(mix(texel.rgb*surface.z,haze,mist),1.);
        #include <colorspace_fragment>
      }`
  }))
  terrain.name='Valley • spruce, meadow and peaks'
  terrain.frustumCulled=false
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,32,16),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    uniforms:{haze:{value:horizon},clock:time,zenith:{value:new THREE.Color(0x64b2fc)}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*direction,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform float clock;
      uniform vec3 haze,zenith;
      void main(){
        vec3 r=normalize(direction);
        vec3 color=mix(haze,zenith,smoothstep(.015,.49,r.y));
        if(r.y>.09){
          vec2 p=r.xz/max(r.y,.09)*4.5+vec2(clock*.042,0.);
          vec2 q=floor(p)+smoothstep(vec2(.31),vec2(.69),fract(p));
          float clouds=sin(q.x*.64+q.y*.25)+cos(q.y*.88)+.5*sin(q.x*1.46-q.y*.78);
          color=mix(color,vec3(.98,.995,1.),.78*smoothstep(.70,1.78,clouds)*smoothstep(.09,.31,r.y));
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`
  }))
  sky.name='Valley • daylight'
  sky.frustumCulled=false
  sky.renderOrder=1000
  scene.add(terrain,sky)
  return {
    update(dt,x,z) {time.value+=dt; centre.set(x,z)},
    dispose() {
      scene.remove(terrain,sky)
      if(scene.fog===fog) scene.fog=previousFog
      for(const mesh of [terrain,sky]) {mesh.material.dispose();mesh.geometry.dispose()}
    }
  }
}
