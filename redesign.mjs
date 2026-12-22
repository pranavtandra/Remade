import {chromium,firefox,webkit} from 'playwright'
import {AxeBuilder} from '@axe-core/playwright'
import assert from 'node:assert/strict'
const baseURL=process.env.TEST_URL||'http://127.0.0.1:3018'
assert.equal(new URL(baseURL).hostname,'127.0.0.1')
let failures=[]
await Promise.all([chromium,firefox,webkit].map(async engine=>{
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROME}:{})
try{
const ctx=await browser.newContext({baseURL})
assert.equal((await (await ctx.request.post('/api',{data:{},maxRedirects:0})).json()).demo,true)
let name=engine.name()+Date.now()
let sign=await ctx.request.post('/api',{data:{action:'signup',email:name+'@example.com',name,password:'demo-test-only'}})
assert.ok(sign.ok())
let page=await ctx.newPage()
page.setDefaultTimeout(5500)
page.on('pageerror',e=>failures.push(String(e)))
const goto=async(path)=>{await page.goto(path);await page.locator('.topbar .finder input').waitFor()}
const shots=process.env.SHOTS||'/tmp'
const photo=async key=>{if(engine===chromium)await page.screenshot({path:shots+'/rem-'+key+'.png'})}
let routes=['/','/software','/hardware','/build/s0','/build/1?comments=1','/new?community=software','/build/1/remake','/build/c0/lineage','/messages/liv?ref=s0','/search?q=Linux','/combine?parents=s0,h0','/notifications','/topics']
for(let [w,height] of [[320,568],[375,812],[390,844],[430,932],[768,1024],[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1440]]){
console.log(engine.name(),w,height)
await page.setViewportSize({width:w,height})
for(let [i,path] of routes.entries()){
await goto(path)
if(i===7)await page.locator('.react-flow__node').first().waitFor()
if(i===4)await page.locator('.replybox').waitFor()
let width=await page.evaluate(()=>document.documentElement.scrollWidth)
if(width>w+1)failures.push([engine.name(),w,path,width])
if([390,1440].includes(w)||i===0)await photo(w+'-'+i)
}
}
// Desktop shell: only the feed scrolls; navigation, search, toolbar and discovery stay put.
await page.setViewportSize({width:1440,height:900})
await goto('/')
const fixed=()=>page.evaluate(()=>['.sidebar','.topbar','.toolbar','.discovery'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return s+r.top+','+r.left}).join('|'))
const still=await fixed()
await page.mouse.move(600,500);await page.mouse.wheel(0,800);await page.waitForTimeout(300)
assert.ok(await page.locator('.feed').evaluate(el=>el.scrollTop)>0,'feed scrolls')
assert.equal(await page.evaluate(()=>scrollY),0,'document does not scroll')
assert.equal(await fixed(),still,'shell regions stay put')
// Loading more keeps the reader where they are and records the depth in the URL.
const cards=page.locator('.feed .posts > *')
const count=await cards.count()
const top=await page.locator('.feed').evaluate(el=>el.scrollTop)
// Scrolling near the end loads more automatically (the Load more button is the keyboard fallback).
await page.locator('.load').scrollIntoViewIfNeeded()
await cards.nth(count).waitFor({timeout:15000})
assert.ok(await page.locator('.feed').evaluate(el=>el.scrollTop)>=top,'position kept after loading more')
assert.match(page.url(),/limit=/)
await goto('/')
await page.keyboard.press('/')
await page.keyboard.type('Linux')
await page.locator('.suggestions a').first().waitFor()
await page.keyboard.press('Escape')
await page.getByRole('button',{name:'Grid view'}).click()
await page.reload()
await page.locator('.posts.grid').waitFor()
await photo('grid')
await page.getByRole('button',{name:'List view'}).click()
await page.locator('.posts.list').waitFor()
if(engine===chromium)for(let scheme of ['light','dark']){
await page.evaluate(t=>{if(t==='light')localStorage.theme='light';else localStorage.removeItem('theme')},scheme)
await page.reload();await page.locator('.post').first().waitFor()
await page.waitForTimeout(400)
await photo(scheme)
let v=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations
assert.equal(v.length,0,JSON.stringify(v.map(x=>x.id)))
console.log(scheme,JSON.stringify(v.map(x=>[x.id,x.nodes[0].target,x.nodes[0].failureSummary])).slice(0,950))}
await goto('/build/1')
const vote=page.locator('.actions .vote')
await vote.click()
await page.waitForSelector('.actions .vote[aria-pressed=true]:enabled')
await page.reload()
assert.equal(await vote.getAttribute('aria-pressed'),'true')
await page.locator('.replybox textarea').fill('Persistent **markdown** reply')
await page.reload()
assert.equal(await page.locator('.replybox textarea').inputValue(),'Persistent **markdown** reply')
await page.getByText('Post reply',{exact:true}).click()
await page.locator('.reply strong').filter({hasText:'markdown'}).first().waitFor().catch(()=>page.locator('.reply strong').first().waitFor())
console.log(engine.name(),'done')
}finally{await browser.close()}}))
console.log('Failures',failures)
assert.equal(failures.length,0)
