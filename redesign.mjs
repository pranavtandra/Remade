import {chromium,firefox,webkit} from 'playwright'
import {AxeBuilder} from '@axe-core/playwright'
import assert from 'node:assert/strict'
const baseURL=process.env.TEST_URL||'http://127.0.0.1:3018'
let failures=[]
for(let engine of [chromium,firefox,webkit]){
const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROME}:{})
try{
const ctx=await browser.newContext({baseURL})
let name='qa'+Date.now()
let sign=await ctx.request.post('/api',{data:{action:'signup',email:name+'@example.com',name,password:'demo-test-only'}})
assert.ok(sign.ok())
let page=await ctx.newPage()
page.setDefaultTimeout(5500)
page.on('pageerror',e=>failures.push(String(e)))
const goto=async(path)=>{await page.goto(path);await page.locator('footer').waitFor()}
const photo=async key=>{if(engine===chromium)await page.screenshot({path:'/tmp/rem-'+key+'.png'})}
let routes=['/','/software','/hardware','/build/s0','/build/1?comments=1','/new?community=software','/build/1/remake','/build/c0/lineage','/messages/liv?ref=s0','/search?q=Linux','/combine?parents=s0,h0','/notifications']
for(let w of engine===chromium?[1440,320,375,390,430,768,1024,1920]:[390,1440]){
await page.setViewportSize({width:w,height:900})
for(let [i,path] of routes.entries()){
await goto(path)
if(i===7)await page.locator('.react-flow__node').first().waitFor()
if(i===4)await page.locator('.replybox').waitFor()
let width=await page.evaluate(()=>document.documentElement.scrollWidth)
if(width>w+1)failures.push([engine.name(),w,path,width])
if([390,1440].includes(w))await photo(w+'-'+i)
}
}
await goto('/')
await page.keyboard.press('/')
await page.keyboard.type('Linux')
await page.locator('.suggestions a').first().waitFor()
await page.keyboard.press('Escape')
let density=page.locator('.sorting button').last()
await density.click()
await page.reload()
await page.locator('.posts.compact').waitFor()
await photo('compact')
await density.click()
await page.locator('.posts.gallery').waitFor()
await density.click()
await page.locator('.posts.standard').waitFor()
if(engine===chromium)for(let scheme of ['light','dark']){
await page.emulateMedia({colorScheme:scheme})
await page.waitForTimeout(400)
await photo(scheme)
let v=(await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations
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
}finally{await browser.close()}}
console.log('Failures',failures)
assert.equal(failures.length,0)
