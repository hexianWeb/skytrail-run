import fs from 'node:fs'
const assets={}
for(const name of fs.readdirSync('dist/assets')){
  if(!/\.(glb|png)$/.test(name))continue
  const data=fs.readFileSync('dist/assets/'+name)
  assets[name]='data:'+(name.endsWith('png')?'image/png':'model/gltf-binary')+';base64,'+data.toString('base64')
}
if(Object.keys(assets).length!==31)throw new Error('Missing art')
for(const [name,mime] of Object.entries({'bank.wav':'audio/wav','valley.mp3':'audio/mpeg','cues.json':'application/json'})){
  assets[name]='data:'+mime+';base64,'+fs.readFileSync('dist/audio/'+name).toString('base64')
}
let html=fs.readFileSync('dist/index.html','utf8')
const js=html.match(/<script [^>]*src="\/?([^"]+.js)"[^>]*><\/script>/)
const css=html.match(/<link rel="stylesheet"[^>]*href="\/?([^"]+.css)"[^>]*>/)
if(!js||!css)throw new Error('Build missing JS or CSS')
const code=fs.readFileSync('dist/'+js[1],'utf8').replaceAll('</script', '<\\/script')
const styles=fs.readFileSync('dist/'+css[1],'utf8')
html=html.replace(js[0],'').replace(css[0],()=>'<style>'+styles+'</style>').replace('</body>',()=>
  '<script>window.SKY_ASSETS='+JSON.stringify(assets)+'</script><script type="module">'+code+'</script></body>')
fs.mkdirSync('output',{recursive:true})
fs.writeFileSync('output/Skytrail.next',html)
fs.renameSync('output/Skytrail.next','output/Skytrail.html')
console.log('Skytrail.html',Buffer.byteLength(html),'bytes')
