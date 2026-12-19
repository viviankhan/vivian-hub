import { chromium } from 'playwright'
import { readFileSync, existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import http from 'node:http'
import assert from 'node:assert/strict'
const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const BASE='/bloom/', ORIGIN='http://localhost:4707'
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,ORIGIN)
  if (!u.pathname.startsWith(BASE)) { res.writeHead(404);res.end();return }
  const path=normalize(join(DIST,u.pathname.slice(BASE.length) || 'index.html'))
  if (!path.startsWith(DIST) || !existsSync(path)) { res.writeHead(404);res.end();return }
  res.writeHead(200,{'Content-Type':{'.js':'text/javascript','.css':'text/css','.html':'text/html'}[extname(path)]||'application/octet-stream'})
  res.end(readFileSync(path))
})
await new Promise(r=>server.listen(4707,r))
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
try {
  for (const width of [320,390]) {
    const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block'})
    await ctx.route('**/*',r=>r.request().url().startsWith(ORIGIN+'/')?r.continue():r.abort())
    const page=await ctx.newPage()
    const errors=[]; page.on('pageerror',e=>errors.push(e.message))
    await page.clock.install({time:new Date(2026,11,19,11)})
    await page.goto(ORIGIN+BASE)
    await page.evaluate(()=>{
      localStorage.setItem('vivian_commitments',JSON.stringify([{id:'fake-mcat',text:'MCAT review',durationMins:30,done:true,date:'2026-12-18',time:'10:30'}]))
    })
    await page.reload({waitUntil:'networkidle'})
    await page.getByRole('button',{name:'Open menu',exact:true}).click()
    await page.locator('.mobile-nav.open .mobile-nav-item-main').filter({hasText:'Insights'}).click()
    const hero=page.getByTestId('reflection-lead')
    await hero.getByText('Still learning your rhythm').waitFor()
    assert.ok(await hero.locator('svg[aria-hidden=true] path').count() >= 6)
    assert.equal(await page.getByRole('textbox',{name:/Ask about/}).count(),0)
    assert.equal(await page.getByTestId('study-questions').isVisible(),false)
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth))
    if (process.env.REFLECTION_SHOT && width===390) {
      await page.waitForFunction(() => {
        const scrim = document.querySelector('.mobile-nav-scrim')
        const drawer = document.querySelector('.mobile-nav')
        return (!scrim || Number(getComputedStyle(scrim).opacity) < 0.02) &&
          (!drawer || drawer.getBoundingClientRect().right <= 0)
      })
      await page.screenshot({path:process.env.REFLECTION_SHOT,fullPage:false})
    }
    const ask=page.getByText('Ask about your records',{exact:true})
    await ask.click()
    const one=page.getByRole('textbox',{name:/Ask about anything/})
    assert.equal(await one.count(),1)
    await one.fill('How much time on MCAT?')
    await page.getByTestId('study-ask-go').click()
    await page.getByTestId('study-answer').getByText(/30 min|0.5 h|30m|0h 30m/).waitFor()
    await page.getByLabel('Explore records').selectOption('time')
    await page.getByText('By area',{exact:true}).first().waitFor()
    assert.equal(await page.getByTestId('reflection-lead').count(),0)
    await page.getByText('Task patterns',{exact:true}).click()
    await page.getByRole('heading',{name:'What keeps getting missed?'}).waitFor()
    assert.equal(await page.getByRole('tablist',{name:'Timeframe'}).count(),1)
    assert.deepEqual(errors,[])
    await ctx.close()
  }
} finally { await browser.close(); await new Promise(r=>server.close(r)) }
console.log('320px and 390px: organic lead, one Ask, time answers, and drilldowns passed')
