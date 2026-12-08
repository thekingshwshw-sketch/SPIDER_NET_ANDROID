import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const root=path.resolve('app/src/main/assets/v3');
const mime={
 '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
 '.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
 '.json':'application/json; charset=utf-8','.svg':'image/svg+xml',
 '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg',
 '.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff'
};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url||'/', 'http://127.0.0.1').pathname);
  const relative=pathname==='/'?'index.html':pathname.replace(/^\/+/, '');
  const file=path.resolve(root,relative);
  if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
  const body=await fs.readFile(file);
  res.writeHead(200,{'content-type':mime[path.extname(file)]||'application/octet-stream','cache-control':'no-store'});
  res.end(body);
 }catch{res.writeHead(404);res.end('Not found')}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('http://127.0.0.1:'+server.address().port+'/',{waitUntil:'networkidle'});
 await page.waitForTimeout(250);
 const identity=await page.locator('html').evaluate(el=>({
  design:el.getAttribute('data-design'),
  theme:el.getAttribute('data-theme'),
  primary:getComputedStyle(el).getPropertyValue('--sn-primary').trim(),
  bg:getComputedStyle(document.body).backgroundColor,
  linked:!!document.querySelector('[data-spider-net-design="nocturne-light"]')
 }));
 assert.equal(identity.design,'nocturne','v3 root must carry Nocturne identity');
 assert.equal(identity.theme,'light','v3 must start in light mode');
 assert.equal(identity.primary,'#7665A8','Nocturne primary token must be active');
 assert.equal(identity.bg,'rgb(246, 244, 250)','Nocturne light background must be active');
 assert.equal(identity.linked,true,'v3 entrypoint must load the approved stylesheet');
 const fixture=await page.evaluate(()=>{
  const box=document.createElement('section');box.innerHTML='<button class="primary">Primary</button><div class="invoice-preview"><h2>Invoice</h2><table><thead><tr><th>Item</th></tr></thead><tbody><tr><td>Test</td></tr></tbody></table><div class="invoice-total">100</div></div>';document.body.appendChild(box);
  const button=box.querySelector('button'),cell=box.querySelector('td'),invoice=box.querySelector('.invoice-preview');
  return {buttonBg:getComputedStyle(button).backgroundImage,cellPadding:getComputedStyle(cell).padding,invoiceBg:getComputedStyle(invoice).backgroundColor};
 });
 assert.match(fixture.buttonBg,/118, 101, 168/,'primary button should use Nocturne violet');
 assert.equal(fixture.cellPadding,'7px 8px','mobile dense table spacing should be active');
 await page.setViewportSize({width:1024,height:768});
 const desktopCellPadding=await page.locator('td').last().evaluate(el=>getComputedStyle(el).padding);
 assert.equal(desktopCellPadding,'7px 9px','desktop dense table spacing should be active');
 assert.equal(fixture.invoiceBg,'rgb(255, 255, 255)','premium invoice preview should remain paper white');
 assert.deepEqual(errors,[],'v3 page must not throw JavaScript errors during initial render');
 console.log('PASS: v3 Nocturne Light visual smoke test');
 console.log(JSON.stringify({identity,fixture,renderedTextLength:(await page.locator('body').innerText()).length}));
}finally{
 if(browser)await browser.close();
 server.close();
}
