import {chromium} from 'playwright'
import {existsSync, mkdirSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const file=process.argv.includes('--offline')
const desktop=process.argv.includes('--desktop')
const route=file?pathToFileURL(path.resolve('output/Skytrail.html')).href:(process.env.GAME_URL||'http://127.0.0.1:5178/')
const dir='output/preview/game/'
mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({executablePath:existsSync(chromium.executablePath())?undefined:'C:/Program Files/Google/Chrome/Application/chrome.exe',
 headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
try{
const page=await browser.newPage({viewport:desktop?{width:1280,height:720}:{width:390,height:844},hasTouch:!desktop,isMobile:!desktop})
const errors=[]
page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,800));if(m.type()==='error')errors.push(m.text())})
page.on('pageerror',e=>{console.log('PAGE ERROR',e.message);errors.push(e.message)})
page.on('requestfailed',req=>console.log('request failed',req.url().slice(0,70)))
await page.goto(route,{waitUntil:'load'})
await page.waitForFunction(()=>document.body.dataset.mode==='ready'||!document.getElementById('retryLoad')?.hidden,null,{timeout:18000})
const shot=async name=>page.screenshot({path:dir+(desktop?'pc-':file?'file-':'')+name+'.jpg',quality:94,timeout:10000})
await shot('home')
console.log('status',await page.evaluate(()=>[document.body.dataset.mode,document.querySelector('#progress').value]))
assert.equal(await page.locator('body').getAttribute('data-mode'),'ready')
await page.click('#start')
await page.waitForTimeout(1280)
await shot('running')
console.log('motion',await page.evaluate(()=>[document.body.dataset.mode,document.getElementById('metres').textContent,window.skytrail?.stats]))
await page.click('#pause')
await page.waitForSelector('body[data-mode="paused"]')
await shot('paused')
await page.click('#again')
await page.waitForSelector('body[data-mode="running"]')
await page.keyboard.press('ArrowUp')
await page.waitForTimeout(310)
await shot('jump')
await page.keyboard.press('Escape')
await page.click('#home')
await page.waitForSelector('body[data-mode="ready"]')
assert(!errors.length,'no unexpected browser errors')
console.log('passed',file?'offline':'development', desktop?'desktop':'portrait')
}finally{await browser.close()}
