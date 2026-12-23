// Rebuild the phone audio bank from the selected project clips (FFmpeg on PATH).
import {execFileSync} from 'node:child_process'
import {copyFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs'
const rate=32000
const assets='public/audio/'
const sources='art/audio/'
mkdirSync(assets,{recursive:true})
const cue={},parts=[]
let samples=0
const ff=(args,input)=>execFileSync('ffmpeg',['-v','error','-nostdin',...args],{input,maxBuffer:8e6})
function clip(id,file,from=0,to=2){
  const input=ff(['-ss',String(from),'-i',sources+file,'-t',String(to-from),
    '-vn','-ac','1','-af','highpass=f=67','-ar',String(rate),'-f','s16le','pipe:1'])
  const pcm=new Int16Array(input.buffer,input.byteOffset,input.byteLength/2)
  let peak=0
  for(const x of pcm)peak=Math.max(peak,Math.abs(x))
  if(!peak)throw Error('Empty sound '+id)
  let a=0,b=pcm.length
  while(a<b&&Math.abs(pcm[a])<peak*.013)a++
  while(b>a&&Math.abs(pcm[b-1])<peak*.004)b--
  a=Math.max(0,a-120); b=Math.min(pcm.length,b+240)
  for(let j=a;j<b;j++)pcm[j]*=Math.min(1,(j-a)/64,(b-1-j)/245)*26000/peak
  const pad=800
  cue[id]=[samples/rate,(b-a)/rate]
  parts.push(input.subarray(2*a,2*b),Buffer.alloc(2*pad))
  samples+=b-a+pad
}
for(const name of ['stone1','stone2','wood1','wood2'])clip('step-'+name,'steps/'+name+'.wav')
for(const name of 'jump slide land pickup hit turn piston chop knifeSlice'.split(' '))
  clip(name,'selected/'+name+'.ogg')
clip('effort','voice/jump2.wav',0,.206)
clip('hop','voice/jump1.wav',0,.22)
clip('exhale','voice/slide2.wav',.008,.284)
for(const name of ['far','far2','near','snarl'])clip(name,'beast/'+name+'.wav')
clip('scream','fall/scream.wav')
clip('relay','selected/metalLatch.ogg')
clip('shaft','selected/drawKnife1.ogg')
clip('clank','selected/impactPlate_heavy_002.ogg')
clip('thunk','selected/impactPlank_medium_000.ogg')
ff(['-y','-ar',String(rate),'-ac','1','-f','s16le','-i','pipe:0','-c:a','pcm_s16le',assets+'bank.wav'],Buffer.concat(parts))
writeFileSync(assets+'cues.json',JSON.stringify(cue))
const suno='output/music/skytrail-suno.mp3'
const music=[suno,'output/music/valley.mp3',assets+'valley.mp3'].find(file=>existsSync(file))
if(!music)throw new Error('No music found. Run node tools/valley-drums.mjs first.')
if(music!==assets+'valley.mp3')copyFileSync(music,assets+'valley.mp3')
console.log(Object.keys(cue).length,'samples packed, music:',music)
