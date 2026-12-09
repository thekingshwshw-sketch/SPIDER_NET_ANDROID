import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';
let html=await fs.readFile(path.resolve('app/src/main/assets/index.html'),'utf8');
// Test-only instrumentation inserted into the served HTML copy, never into the APK source.
const testHookAnchor='if(db.settings.pin){/* app starts unlocked; lock is explicit */}';
if(!html.includes(testHookAnchor))throw new Error('Test hook anchor not found in fixture source.');
html=html.replace(testHookAnchor,'window.__testMonthlyDebtAnalysis=(...args)=>monthlyDebtAnalysis(...args);\nwindow.__testSimpleOutstandingItems=(...args)=>simpleOutstandingItems(...args);\n'+testHookAnchor);
const nocturneCss=await fs.readFile(path.resolve('app/src/main/assets/assets/css/nocturne-legacy.css'),'utf8');
const activity=await fs.readFile(path.resolve('app/src/main/java/com/spidernet/accounting/MainActivity.kt'),'utf8');
const server=http.createServer((req,res)=>{
 const route=(req.url||'').split('?')[0];
 if(route==='/favicon.ico'){res.writeHead(204);res.end();return}
 if(route==='/assets/css/nocturne-legacy.css'){res.writeHead(200,{'content-type':'text/css; charset=utf-8','cache-control':'no-store'});res.end(nocturneCss);return}
 if(!['/','/index.html'].includes(route)){res.writeHead(404);res.end();return}
 res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});res.end(html)
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
const page=await context.newPage(),pageErrors=[],passed=[];
page.on('pageerror',e=>pageErrors.push(String(e&&e.stack||e)));
const check=(ok,name)=>{assert.ok(ok,name);passed.push(name)};
const dialogs=()=>page.evaluate(()=>window.__testDialogs||[]);
const db=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('spidernet_accounting_v1')||'null'));
const action=async a=>{const b=page.locator('#view [data-action="'+a+'"]').first();await b.waitFor({state:'visible',timeout:5000});await b.click()};
const tab=async id=>{await page.locator('#nav [data-tab="'+id+'"]').click();await page.locator('#view').waitFor()};
const fill=async values=>{for(const [name,value] of Object.entries(values)){const f=page.locator('#dataForm [name="'+name+'"]');await f.waitFor({state:'visible',timeout:3000});if(await f.evaluate(e=>e.tagName)==='SELECT')await f.selectOption(String(value));else await f.fill(String(value))}};
const submit=async()=>{await page.locator('#dataForm button[type="submit"]').click();await page.waitForTimeout(35);return !(await page.locator('#modalBack').evaluate(e=>e.classList.contains('show')))};
const cancel=async()=>{const b=page.locator('#modalBack.show [data-cancel]').first();if(await b.count())await b.click()};
const prompts=async v=>page.evaluate(x=>{window.__promptQueue=x.slice()},v);
try{
 await page.addInitScript(()=>{if(!sessionStorage.getItem('__spider_test_init')){localStorage.removeItem('spidernet_accounting_v1');localStorage.removeItem('spidernet_theme');localStorage.removeItem('spidernet_visual_theme');sessionStorage.setItem('__spider_test_init','1')}window.__testDialogs=[];window.__promptQueue=[];window.__printCount=0;window.alert=m=>window.__testDialogs.push({type:'alert',message:String(m)});window.__confirmAnswer=true;window.confirm=m=>{window.__testDialogs.push({type:'confirm',message:String(m)});return window.__confirmAnswer};window.prompt=(m,f)=>{window.__testDialogs.push({type:'prompt',message:String(m)});return window.__promptQueue.length?window.__promptQueue.shift():(f||'')};window.print=()=>{window.__printCount++;window.__lastPrintText=document.getElementById('billPrintSheet')?.innerText||document.getElementById('posStatementPrint')?.innerText||''}});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'load'});
 check((await page.title()).includes('SPIDER NET')|| (await page.locator('#view').innerText()).includes('SPIDER NET'),'فتح التطبيق');

 const desktopLayout=await page.evaluate(()=>({headerBottom:document.querySelector('#topbar').getBoundingClientRect().bottom,mainTop:document.querySelector('#view').getBoundingClientRect().top}));
 check(desktopLayout.mainTop>=desktopLayout.headerBottom-1,'محتوى سطح المكتب يبدأ أسفل الشريط العلوي دون تداخل');
 await page.setViewportSize({width:820,height:1000});
 const tabletClosed=await page.evaluate(()=>{const e=document.querySelector('#sidebar'),style=getComputedStyle(e),matrix=new DOMMatrix(style.transform);return {position:style.position,visibility:style.visibility,transform:style.transform,translateX:matrix.m41,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right,width:e.getBoundingClientRect().width,layoutDisplay:getComputedStyle(document.querySelector('.layout')).display,bodyClass:document.body.className}});
 check(tabletClosed.position==='fixed'&&tabletClosed.visibility==='hidden'&&tabletClosed.left>=819,'قائمة الجهاز اللوحي مخفية كدرج ولا تحجز مساحة في الصفحة');
 await page.locator('#menuToggle').click();
 const tabletOpen=await page.evaluate(()=>{const e=document.querySelector('#sidebar'),r=e.getBoundingClientRect();return {right:r.right,left:r.left,width:r.width,visibility:getComputedStyle(e).visibility,open:document.body.classList.contains('nav-open')}});
 check(tabletOpen.open&&tabletOpen.visibility==='visible'&&tabletOpen.width>240&&Math.abs(tabletOpen.right-820)<2,'فتح قائمة الجهاز اللوحي كدرج مثبت بمحاذاة الشاشة');
 await page.locator('#closeMenu').click();
 await page.setViewportSize({width:1440,height:1000});

 check(html.includes('SPIDER NET — Visual Identity 2026.11')&&html.includes('--accent:#0c9b6b')&&html.includes('spider-invoice'),'وجود نظام الهوية المرئية الجديد وقالب الفاتورة المنفصل');
 check(html.includes('nocturne-legacy.css')&&nocturneCss.includes('--accent:var(--sn-brand-primary)')&&nocturneCss.includes('Premium invoice, operation voucher, statement and monthly-report printing'),'ربط هوية Nocturne بواجهة التطبيق القديمة وقوالب الفواتير');
 check((await page.locator('html').getAttribute('data-theme'))==='light','الوضع الفاتح هو المظهر الافتراضي للهوية الجديدة');
 const nocturneLoaded=await page.evaluate(()=>({accent:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(),bg:getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()}));
 check(nocturneLoaded.accent.toLowerCase()==='#16233b'&&nocturneLoaded.bg.toLowerCase()==='#f5f7fa','تحميل ألوان Nocturne الفعلية في واجهة 2.2.0 القديمة');
  check(html.includes('SPIDER NET v2.2.0')&&!html.includes('SPIDER NET v2.1.4'),'إصدار القائمة الجانبية يطابق إصدار Android 2.2.0');
 check(await page.locator('#nav [data-tab="home"]').count()===1,'واجهة التنقل الأساسية جاهزة');
 check(activity.includes('import android.webkit.WebChromeClient')&&activity.includes('webView.webChromeClient = WebChromeClient()'),'معالجة نوافذ التنبيه والتأكيد والإدخال داخل Android');
 check(activity.includes('webView.addJavascriptInterface(BackupBridge(), "AndroidBackup")')&&activity.includes('ActivityResultContracts.CreateDocument')&&activity.includes('ActivityResultContracts.OpenDocument'),'ربط النسخ الاحتياطي والاستعادة الأصلي مع Android');
 await page.locator('#notificationBtn').click();check(await page.locator('#modalBack').evaluate(e=>e.classList.contains('show'))&&await page.locator('#modalTitle').innerText()==='مركز التنبيهات','فتح مركز التنبيهات من الزر');await page.locator('#modalClose').click();
 await page.locator('#profileBtn').click();check(await page.locator('#startDate').count()===1,'زر الملف الشخصي يفتح الإعدادات');
 await page.locator('#settingsBtn').click();check(await page.locator('#startDate').count()===1,'زر الإعدادات يفتح شاشة الإعدادات');
 check((await Promise.all(['#backupBtn','#restoreBtn','#printBtn'].map(s=>page.locator(s).isVisible()))).every(Boolean),'أزرار النسخ الاحتياطي والاستعادة والطباعة ظاهرة على شاشة الحاسوب');
 await page.locator('#printBtn').click();check(await page.evaluate(()=>window.__printCount===1),'زر الطباعة العام يستدعي الطباعة مرة واحدة');
 await page.locator('#sidebarTheme').click();check(await page.locator('html').getAttribute('data-theme')==='dark','مفتاح المظهر الجانبي ينقل إلى الوضع الداكن');await page.locator('#sidebarTheme').click();check(await page.locator('html').getAttribute('data-theme')==='light','إعادة المظهر الجانبي إلى الوضع الفاتح');
 await page.setViewportSize({width:390,height:844});
 await page.locator('#menuToggle').click();check(await page.locator('body').evaluate(e=>e.classList.contains('nav-open')),'زر فتح القائمة يعمل على الهاتف');
 await page.locator('#closeMenu').click();check(!(await page.locator('body').evaluate(e=>e.classList.contains('nav-open'))),'زر إغلاق القائمة يعمل على الهاتف');
 await page.locator('#menuToggle').click();await page.locator('#navScrim').click({position:{x:15,y:420}});check(!(await page.locator('body').evaluate(e=>e.classList.contains('nav-open'))),'النقر خارج القائمة يغلقها على الهاتف');
 await page.locator('#mobileNav [data-mobile-tab="pos"]').click();check((await page.locator('#view').innerText()).includes('نقاط البيع'),'التنقل السفلي للهاتف يفتح نقاط البيع');
 await page.locator('#mobileNav [data-mobile-tab="settings"]').click();check(await page.locator('#startDate').count()===1,'زر المزيد في التنقل السفلي يفتح الإعدادات');
 await page.setViewportSize({width:1440,height:1000});
 const routedActions=new Set([...html.matchAll(/case'([^']+)':/g)].map(m=>m[1]));
 for(const id of ['home','cards','pos','wallets','expenses','partners','accounting','reports','settings','audit']){
  await tab(id);
  check(await page.locator('#view').count()===1,'التنقل إلى '+id);
  const actions=await page.locator('#view [data-action]').evaluateAll(bs=>bs.map(b=>b.getAttribute('data-action')||''));
  check(actions.every(a=>a.trim()&&routedActions.has(a.split(':')[0])),'كل أزرار الإجراءات في '+id+' مرتبطة بمعالج معروف');
 }
 await tab('home');const dashboardPrintBefore=await page.evaluate(()=>window.__printCount);await action('print-report');check(await page.evaluate(n=>window.__printCount===n+1,dashboardPrintBefore),'زر وضع الطباعة في لوحة التحكم يستخدم معالج الطباعة الموحد');await action('quick');check(await page.locator('#modalBack').evaluate(e=>e.classList.contains('show'))&&await page.locator('#modalTitle').innerText()==='تسجيل عملية','اختصار تسجيل عملية يفتح قائمة الإجراءات');
 await page.evaluate(()=>{window.__quickModalMutations=0;const target=document.querySelector('#modalBody');window.__quickModalObserver=new MutationObserver(records=>{window.__quickModalMutations+=records.filter(r=>r.type==='childList').length});window.__quickModalObserver.observe(target,{childList:true})});
 await page.locator('#modalBody [data-action="add-expense"]').click();await page.waitForTimeout(50);
 check(await page.evaluate(()=>window.__quickModalMutations===1),'الاختصار السريع ينفّذ الإجراء مرة واحدة ولا يعيد فتح النموذج');
 await page.evaluate(()=>window.__quickModalObserver.disconnect());check(await page.locator('#dataForm').count()===1&&await page.locator('#modalBack').evaluate(e=>e.classList.contains('show')),'اختصار المصروف يعرض نموذج إدخال صالحًا');
 await cancel();check(!(await page.locator('#modalBack').evaluate(e=>e.classList.contains('show'))),'إلغاء نموذج الاختصار يغلق النافذة');
 await tab('settings');await page.locator('#newPin').fill('4455');await action('save-settings');check((await db()).settings.pin==='4455','حفظ الرقم السري يحدّث إعدادات الحماية');
 await page.locator('#lockBtn').click();check(await page.locator('#lockScreen').evaluate(e=>e.classList.contains('show')),'زر القفل يعرض شاشة القفل');
 await page.locator('#unlockPin').fill('0000');await page.locator('#unlockBtn').click();check(await page.locator('#lockScreen').evaluate(e=>e.classList.contains('show'))&&(await page.locator('#unlockMsg').innerText()).includes('غير صحيح'),'رفض الرقم السري الخاطئ');
 await page.locator('#unlockPin').fill('4455');await page.locator('#unlockBtn').click();check(!(await page.locator('#lockScreen').evaluate(e=>e.classList.contains('show'))),'فتح النظام بالرقم السري الصحيح');
 await tab('cards');await action('add-card');await fill({name:'كرت اختبار 100',face:'100',pricePos:'120',cost:'90',opening:'100',alertAt:'5',note:'اختبار آلي'});check(await submit(),'إضافة فئة كروت');
 let data=await db(),cardId=data.cards[0].id;
 await action('edit-card:'+cardId);await fill({opening:'101'});check(await submit(),'تعديل المخزون الافتتاحي');check((await db()).cards[0].opening===101,'حفظ المخزون الافتتاحي المعدل');
 await action('edit-card:'+cardId);await fill({opening:'101.5'});check(!(await submit()),'رفض المخزون الكسري');check((await db()).cards[0].opening===101,'عدم تغيير البيانات عند رفض كمية');await cancel();
 await tab('pos');await action('add-pos');await fill({name:'نقطة اختبار 01',owner:'مالك اختبار',phone:'777123456',area:'المدينة',address:'شارع الاختبار',note:'اختبار آلي'});check(await submit(),'إضافة نقطة بيع');
 data=await db();const posId=data.pos[0].id;check(data.pos[0].prices?.[cardId]===undefined,'السعر الأساسي هو الافتراضي عند ترك سعر النقطة فارغًا');
 await page.locator('#globalSearch').fill('نقطة اختبار 01');await page.locator('#globalSearch').press('Enter');check((await page.locator('#view').innerText()).includes('سجل العمليات التفصيلي'),'البحث العام يفتح نقطة البيع المطابقة');
 await page.locator('#globalSearch').fill('كرت اختبار 100');await page.locator('#globalSearch').press('Enter');check((await page.locator('#view').innerText()).includes('كرت اختبار 100'),'البحث العام يعثر على فئة الكروت');await tab('pos');
 await action('add-delivery');check(await page.locator('[name="unitPrice"]').inputValue()==='120','تعبئة سعر البيع من السعر الأساسي الافتراضي');await fill({date:'2026-10-21',posId,cardId,qty:'10',mode:'credit',unitPrice:'120',note:'بيع آجل'});check(await submit(),'تسجيل بيع آجل');data=await db();const deliveryId=data.deliveries[0].id;
 const debt=d=>d.deliveries.filter(x=>x.posId===posId&&x.mode==='credit').reduce((s,x)=>s+Number(x.amount||0),0)+d.consignmentSettlements.filter(x=>x.posId===posId).reduce((s,x)=>s+Number(x.soldQty||0)*Number(x.unitPrice||0),0)-d.payments.filter(x=>x.posId===posId).reduce((s,x)=>s+Number(x.amount||0),0)-d.deliveries.filter(x=>x.posId===posId&&x.mode==='credit').reduce((s,x)=>s+Number(x.returnAmount||0),0);
 const stock=d=>d.cards[0].opening-d.deliveries.reduce((s,x)=>s+x.qty,0)+d.stockAdjustments.reduce((s,x)=>s+x.delta,0)+d.consignmentSettlements.reduce((s,x)=>s+x.returnQty,0)-d.walletLoads.reduce((s,x)=>s+x.qty,0);
 const cashBalanceOf=d=>
  d.deliveries.filter(x=>x.mode==='cash').reduce((s,x)=>s+Number(x.amount||0),0)
  +d.payments.filter(x=>x.method==='cash').reduce((s,x)=>s+Number(x.amount||0),0)
  +d.walletSales.filter(x=>x.settlement==='received'&&(x.settlementMethod||'cash')==='cash').reduce((s,x)=>s+Number(x.amount||0),0)
  -d.expenses.filter(x=>(x.paymentMethod||'cash')==='cash').reduce((s,x)=>s+Number(x.amount||0),0)
  -d.bills.filter(x=>x.paid&&(x.paidMethod||'cash')==='cash').reduce((s,x)=>s+Number(x.amount||0),0)
  -d.partnerMoves.filter(x=>x.kind==='withdrawal').reduce((s,x)=>s+Number(x.amount||0),0)
  -d.partnerMoves.filter(x=>x.kind==='partner_repayment'&&(x.paymentMethod||'cash')==='cash').reduce((s,x)=>s+Number(x.amount||0),0);
 const transferReceiptsOf=d=>
  d.payments.filter(x=>x.method==='transfer').reduce((s,x)=>s+Number(x.amount||0),0)
  +d.walletSales.filter(x=>x.settlement==='received'&&x.settlementMethod==='transfer').reduce((s,x)=>s+Number(x.amount||0),0);
 const transferBillPaymentsOf=d=>d.bills.filter(x=>x.paid&&x.paidMethod==='transfer').reduce((s,x)=>s+Number(x.amount||0),0);
 const transferExpensePaymentsOf=d=>d.expenses.filter(x=>x.paymentMethod==='transfer').reduce((s,x)=>s+Number(x.amount||0),0);
 const partnerOutstandingOf=(d,id)=>d.partnerMoves.filter(x=>x.partnerId===id&&x.kind==='paid_for_network').reduce((s,x)=>s+Number(x.amount||0),0)-d.partnerMoves.filter(x=>x.partnerId===id&&x.kind==='partner_repayment').reduce((s,x)=>s+Number(x.amount||0),0);
 const partnerTransferRepaymentsOf=d=>d.partnerMoves.filter(x=>x.kind==='partner_repayment'&&x.paymentMethod==='transfer').reduce((s,x)=>s+Number(x.amount||0),0);
 check(data.deliveries[0].amount===1200&&debt(data)===1200,'حساب قيمة البيع الآجل والدين');
 await action('payment-to:'+posId);await fill({date:'2026-10-21',posId,amount:'300',method:'transfer',note:'تحصيل جزئي عبر تحويل'});check(await submit(),'تسجيل تحصيل جزئي');data=await db();check(debt(data)===900,'خصم التحصيل من الدين');await tab('reports');let cashMetric=(await page.locator('#view .metric .value').nth(0).innerText()).split('\n')[0];let transferMetric=(await page.locator('#view .metric .value').nth(1).innerText()).split('\n')[0];check(!/[1-9١-٩]/.test(cashMetric),'التحصيل عبر التحويل لا يُضاف إلى الصندوق النقدي');check(/[3٣]/.test(transferMetric),'إظهار التحصيل غير النقدي في تقرير مستقل');await tab('pos');
 await action('add-delivery');await fill({date:'2026-10-22',posId,cardId,qty:'5',mode:'cash',unitPrice:'120',note:'نقدي'});check(await submit(),'تسجيل بيع نقدي');data=await db();check(debt(data)===900,'البيع النقدي لا يزيد الدين');
 await action('add-delivery');await fill({date:'2026-10-22',posId,cardId,qty:'20',mode:'consignment',unitPrice:'120',note:'أمانة'});check(await submit(),'تسليم أمانة');data=await db();const consignmentDeliveryId=data.deliveries.find(x=>x.mode==='consignment').id;
 await action('open-pos:'+posId);check((await page.locator('#view').innerText()).includes('سجل العمليات التفصيلي'),'عرض كشف الحساب التفصيلي');check(await page.locator('#view .simple-operations-table').count()===1,'جدول نقاط البيع التفصيلي');

 await page.locator('#sidebarTheme').click();
 const statementTheme=await page.evaluate(()=>{const table=document.querySelector('.simple-statement .receipt-lines'),row=table?.querySelector('tbody tr:first-child'),cell=row?.querySelector('td');return {theme:document.documentElement.dataset.theme,tableBg:table?getComputedStyle(table).backgroundColor:'',rowBg:row?getComputedStyle(row).backgroundColor:'',text:cell?getComputedStyle(cell).color:''}});
 check(statementTheme.theme==='dark'&&statementTheme.tableBg!=='rgb(255, 255, 255)'&&statementTheme.rowBg!=='rgb(255, 255, 255)','كشف نقطة البيع يحافظ على تباين الصفوف في الوضع الداكن');
 await page.locator('#sidebarTheme').click();

 await action('consign-to:'+posId);await fill({date:'2026-10-22',posId,cardId,soldQty:'10',returnQty:'2',unitPrice:'120',note:'تسوية'});check(await submit(),'تسوية الأمانة');data=await db();check(debt(data)===2100&&stock(data)===68,'الأمانة تزيد الدين بالمباع فقط وتعيد المرتجع للمخزون');
await action('edit-delivery:'+consignmentDeliveryId);await fill({mode:'credit'});check(!(await submit()),'منع تحويل تسليم أمانة إلى بيع آجل بعد تسويته');data=await db();check(data.deliveries.find(x=>x.id===consignmentDeliveryId).mode==='consignment'&&debt(data)===2100,'حماية نوع الأمانة والدين بعد رفض التعديل');await cancel();
 await page.locator('#view [data-action="pay-debt-delivery:'+deliveryId+'"]').first().click();await fill({date:'2026-10-22',amount:'400',method:'cash',note:'سداد محدد'});check(await submit(),'سداد دين محدد');data=await db();const paid=data.payments.filter(x=>Array.isArray(x.allocations)&&x.allocations.some(a=>String(a.sourceId)===String(deliveryId))).at(-1);check(!!paid&&paid.allocations[0].sourceId===deliveryId&&debt(data)===1700,'ربط السداد بالدين المقصود');
 await page.locator('#view [data-action="edit-delivery:'+deliveryId+'"]').first().click();await fill({qty:'9'});check(await submit(),'تعديل عملية بيع');data=await db();check(data.deliveries.find(x=>x.id===deliveryId).amount===1080&&debt(data)===1580,'تعديل البيع يعيد حساب القيمة والدين');
 await page.locator('#view [data-action="edit-payment:'+paid.id+'"]').first().click();await fill({amount:'350'});check(await submit(),'تعديل تحصيل مرتبط');data=await db();check(data.payments.find(x=>x.id===paid.id).amount===350&&debt(data)===1630,'تعديل التحصيل يعيد حساب الدين');
 await page.locator('#view [data-action="edit-delivery:'+deliveryId+'"]').first().click();await fill({qty:'1000'});check(!(await submit()),'رفض تسليم أكبر من المخزون');check((await db()).deliveries.find(x=>x.id===deliveryId).qty===9,'حماية البيع الأصلي من تعديل مرفوض');await cancel();
 await tab('cards');
 await action('edit-card:'+cardId);await fill({cost:'95'});check(!(await submit()),'منع تغيير التكلفة بعد وجود حركات');check((await db()).cards[0].cost===90,'حماية التكلفة التاريخية');await cancel();
 await tab('pos');
 await action('open-pos:'+posId);
 await page.locator('#posFrom').fill('2026-10-30');await page.locator('#posTo').fill('2026-10-20');await page.locator('#applyPosFilter').click();check((await dialogs()).some(x=>x.type==='alert'&&x.message.includes('قبل تاريخ النهاية')),'رفض نطاق تاريخ معكوس');await page.locator('#clearPosFilter').click();
 const printsBeforePos=await page.evaluate(()=>window.__printCount);await action('print-pos');check(await page.evaluate(n=>window.__printCount===n+1,printsBeforePos),'زر طباعة كشف نقطة البيع يستدعي الطباعة مرة واحدة');const imgDlP=page.waitForEvent('download',{timeout:10000});await action('image-pos');const imgDl=await imgDlP;check(imgDl.suggestedFilename().endsWith('.png'),'تصدير كشف الحساب كصورة');const pngPath=await imgDl.path(),pngBytes=await fs.readFile(pngPath);check(pngBytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'ملف صورة الكشف يحتوي ترويسة PNG صحيحة');
 await tab('cards');await prompts(['1.5']);await action('adjust-stock:'+cardId);check((await dialogs()).some(x=>x.type==='alert'&&x.message.includes('عددًا صحيحًا')),'رفض تسوية مخزون كسرية');data=await db();check(stock(data)===69,'عدم تغيير المخزون بعد تسوية مرفوضة');await prompts(['1','سبب اختبار الجرد']);await action('adjust-stock:'+cardId);data=await db();check(stock(data)===70,'تسوية مخزون صحيحة موثقة');check((await page.locator('#view table tbody tr:first-child td:nth-child(6)').first().innerText()).trim()==='70','تحديث عرض المخزون مباشرة بعد التسوية');
 await tab('wallets');await action('add-wallet');await fill({name:'محفظة اختبار',note:'اختبار'});check(await submit(),'إضافة محفظة');data=await db();const walletId=data.wallets[0].id;
 await action('load-to:'+walletId);await fill({date:'2026-10-22',walletId,cardId,qty:'10',note:'تحميل'});check(await submit(),'تحميل مخزون المحفظة');data=await db();check(stock(data)===60,'خصم الكمية المحملة من المخزون الرئيسي');
 await action('sale-from:'+walletId);await fill({date:'2026-10-22',walletId,cardId,qty:'1.5',unitPrice:'100',settlement:'received',note:'كسر كمية'});check(!(await submit()),'رفض كمية بيع كسرية');check((await db()).walletSales.length===0,'عدم حفظ بيع كسري');await cancel();
 await action('sale-from:'+walletId);await fill({date:'2026-10-22',walletId,cardId,qty:'100',unitPrice:'100',settlement:'received',note:'فوق المتاح'});check(!(await submit()),'رفض بيع يتجاوز مخزون المحفظة');check((await db()).walletSales.length===0,'عدم حفظ بيع زائد');await cancel();
 const cashBeforeTransferWalletSale=cashBalanceOf(await db()),transfersBeforeWalletSale=transferReceiptsOf(await db());
 await action('sale-from:'+walletId);await fill({date:'2026-10-22',walletId,cardId,qty:'3',unitPrice:'100',settlement:'received',settlementMethod:'transfer',note:'بيع محفظة محصّل بتحويل'});check(await submit(),'تسجيل بيع محفظة محصّل بتحويل');data=await db();check(data.walletSales[0].amount===300&&data.walletSales[0].settlementMethod==='transfer'&&data.walletLoads.reduce((s,x)=>s+x.qty,0)-data.walletSales.reduce((s,x)=>s+x.qty,0)===7,'حساب إجمالي البيع ومخزون المحفظة');check(cashBalanceOf(data)===cashBeforeTransferWalletSale,'بيع المحفظة المحصّل بتحويل لا يزيد الصندوق النقدي');check(transferReceiptsOf(data)===transfersBeforeWalletSale+300,'بيع المحفظة المحصّل بتحويل يظهر ضمن التحصيلات غير النقدية');
 const cashBeforeCashWalletSale=cashBalanceOf(data);await action('sale-from:'+walletId);await fill({date:'2026-10-22',walletId,cardId,qty:'1',unitPrice:'100',settlement:'received',settlementMethod:'cash',note:'بيع محفظة نقدي'});check(await submit(),'تسجيل بيع محفظة نقدي');data=await db();check(cashBalanceOf(data)===cashBeforeCashWalletSale+100,'بيع المحفظة النقدي يزيد الصندوق بالمبلغ المحصّل فقط');check(stock(data)===60,'بيع المحفظة لا يخصم المخزون الرئيسي مرة ثانية بعد تحويله للمحفظة');
 await tab('expenses');const cashBeforeCashExpense=cashBalanceOf(await db());await action('add-expense');await fill({date:'2026-10-22',category:'صيانة',name:'مصروف اختبار',amount:'500',paymentMethod:'cash',note:'اختبار'});check(await submit(),'تسجيل مصروف نقدي');data=await db();check(data.expenses[0].amount===500,'حفظ مبلغ المصروف');check(cashBalanceOf(data)===cashBeforeCashExpense-500,'خصم المصروف النقدي من الصندوق');
 const cashBeforeTransferExpense=cashBalanceOf(data),transferExpensesBefore=transferExpensePaymentsOf(data);await action('add-expense');await fill({date:'2026-10-22',category:'صيانة',name:'مصروف اختبار تحويل',amount:'100',paymentMethod:'transfer',note:'اختبار غير نقدي'});check(await submit(),'تسجيل مصروف مدفوع بتحويل');data=await db();check(data.expenses.find(x=>x.name==='مصروف اختبار تحويل').paymentMethod==='transfer','حفظ طريقة دفع المصروف بتحويل');check(cashBalanceOf(data)===cashBeforeTransferExpense,'المصروف المدفوع بتحويل لا يخصم من الصندوق النقدي');check(transferExpensePaymentsOf(data)===transferExpensesBefore+100,'إظهار المصروف غير النقدي في التقرير المخصص');
 await action('add-bill');await fill({name:'فاتورة اختبار خاصة',amount:'25000',due:'2026-10-25',recurring:'no',note:'اختبار'});check(await submit(),'إضافة فاتورة باسم مخصص');data=await db();const billId=data.bills[0].id;check(data.bills[0].name==='فاتورة اختبار خاصة','حفظ اسم الفاتورة المخصص');
 const cashBeforeTransferBillPayment=cashBalanceOf(data);await action('pay-bill:'+billId);await fill({paidDate:'2026-10-25',paidMethod:'transfer',paymentNote:'تحويل اختبار'});check(await submit(),'تسجيل سداد فاتورة بتحويل');data=await db();check(data.bills.find(x=>x.id===billId).paid===true&&data.bills.find(x=>x.id===billId).paidMethod==='transfer','حفظ طريقة دفع الفاتورة غير النقدية');check(cashBalanceOf(data)===cashBeforeTransferBillPayment,'سداد الفاتورة بتحويل لا يخصم من الصندوق النقدي');check(transferBillPaymentsOf(data)===25000,'إظهار مدفوعات الفواتير غير النقدية في حساب مستقل');check((await page.locator('#view').innerText()).includes('مسدد'),'تحديث حالة السداد في الواجهة مباشرة');await action('edit-bill:'+billId);check((await dialogs()).some(x=>x.type==='alert'&&x.message.includes('فاتورة مسددة')),'منع تعديل فاتورة مسددة');check((await db()).bills.find(x=>x.id===billId).amount===25000,'حماية مبلغ الفاتورة المسددة');
 await action('add-bill');await fill({name:'فاتورة نقدية اختبار',amount:'2000',due:'2026-10-26',recurring:'no',note:'اختبار'});check(await submit(),'إضافة فاتورة نقدية للاختبار');data=await db();const cashBillId=data.bills.find(x=>x.name==='فاتورة نقدية اختبار').id,cashBeforeCashBillPayment=cashBalanceOf(data);await action('pay-bill:'+cashBillId);await fill({paidDate:'2026-10-26',paidMethod:'cash',paymentNote:'دفع نقدي'});check(await submit(),'تسجيل سداد فاتورة نقدًا');data=await db();check(data.bills.find(x=>x.id===cashBillId).paidMethod==='cash'&&cashBalanceOf(data)===cashBeforeCashBillPayment-2000,'سداد الفاتورة نقدًا يخصم المبلغ من الصندوق');
 await tab('partners');const cashBeforePartnerPaidVendor=cashBalanceOf(await db());await action('add-partner-move');await fill({date:'2026-10-22',partnerId:'p1',kind:'paid_for_network',amount:'81224',note:'دفعة اختبار'});check(await submit(),'تسجيل حركة شريك');data=await db();check(data.partnerMoves.length===1&&data.partnerMoves[0].amount===81224,'حفظ مبلغ حركة الشريك');check(cashBalanceOf(data)===cashBeforePartnerPaidVendor,'المبلغ الذي دفعه الشريك نيابة عن الشبكة لا ينشئ نقدًا وهميًا في الصندوق');
 const movesBeforePartnerExpense=data.partnerMoves.length,cashBeforePartnerExpense=cashBalanceOf(data);await tab('expenses');await action('add-expense');await fill({date:'2026-10-23',category:'صيانة',name:'مصروف دفعه الشريك',amount:'80',paymentMethod:'partner',partnerId:'p1',note:'دفعة نيابة عن الشبكة'});check(await submit(),'تسجيل مصروف دفعه الشريك مباشرة');data=await db();const partnerExpense=data.expenses.find(x=>x.name==='مصروف دفعه الشريك');check(partnerExpense.paymentMethod==='partner'&&partnerExpense.partnerId==='p1','ربط المصروف بالشريك الدافع');check(data.partnerMoves.length===movesBeforePartnerExpense+1&&data.partnerMoves.some(x=>x.expenseId===partnerExpense.id&&x.kind==='paid_for_network'&&x.amount===80),'إنشاء ذمة الشريك المرتبطة بالمصروف مرة واحدة');check(cashBalanceOf(data)===cashBeforePartnerExpense,'المصروف المدفوع من مال الشريك لا يخصم من الصندوق النقدي');
 await action('add-bill');await fill({name:'التزام دفعه الشريك',amount:'900',due:'2026-10-28',recurring:'no',note:'اختبار'});check(await submit(),'إضافة التزام لاختبار سداد الشريك');data=await db();const partnerBillId=data.bills.find(x=>x.name==='التزام دفعه الشريك').id,cashBeforePartnerBill=cashBalanceOf(data),movesBeforePartnerBill=data.partnerMoves.length;await action('pay-bill:'+partnerBillId);await fill({paidDate:'2026-10-28',paidMethod:'partner',paidPartnerId:'p2',paymentNote:'دفع مباشر من الشريك الثاني'});check(await submit(),'سداد التزام من مال الشريك');data=await db();check(data.bills.find(x=>x.id===partnerBillId).paidMethod==='partner'&&data.bills.find(x=>x.id===partnerBillId).paidPartnerId==='p2','حفظ الشريك الدافع للالتزام');check(data.partnerMoves.length===movesBeforePartnerBill+1&&data.partnerMoves.some(x=>x.billId===partnerBillId&&x.partnerId==='p2'&&x.kind==='paid_for_network'&&x.amount===900),'ربط ذمة الشريك بالفاتورة المسددة مرة واحدة');check(cashBalanceOf(data)===cashBeforePartnerBill,'الالتزام الذي سدده الشريك لا يخصم من الصندوق النقدي');
 const cashBeforePartnerRepayment=cashBalanceOf(data),repaymentsBeforeTransfer=partnerTransferRepaymentsOf(data);
 check(partnerOutstandingOf(data,'p1')===81304,'حساب مستحق الشريك من المصروف والحركات المدفوعة عنه');
 await tab('partners');await action('partner-move:p1');await fill({date:'2026-10-29',partnerId:'p1',kind:'partner_repayment',amount:'90000',paymentMethod:'cash',note:'محاولة سداد أكبر من المستحق'});check(!(await submit()),'رفض سداد شريك بأكثر من المستحق');data=await db();check(data.partnerMoves.filter(x=>x.kind==='partner_repayment').length===0,'عدم حفظ سداد شريك زائد');await cancel();
 await action('partner-move:p1');await fill({date:'2026-10-29',partnerId:'p1',kind:'partner_repayment',amount:'500',paymentMethod:'cash',note:'سداد نقدي جزئي'});check(await submit(),'تسجيل سداد نقدي جزئي لمستحق الشريك');data=await db();check(partnerOutstandingOf(data,'p1')===80804,'خفض مستحق الشريك بعد السداد الجزئي');check(cashBalanceOf(data)===cashBeforePartnerRepayment-500,'سداد مستحق الشريك نقدًا يخصم من الصندوق');
 const cashBeforeTransferPartnerRepayment=cashBalanceOf(data);await action('partner-move:p1');await fill({date:'2026-10-30',partnerId:'p1',kind:'partner_repayment',amount:'100',paymentMethod:'transfer',note:'سداد عبر تحويل'});check(await submit(),'تسجيل سداد مستحق الشريك بتحويل');data=await db();check(partnerOutstandingOf(data,'p1')===80704,'خفض المستحق بعد السداد عبر التحويل');check(cashBalanceOf(data)===cashBeforeTransferPartnerRepayment,'سداد مستحق الشريك بتحويل لا يخصم من الصندوق النقدي');check(partnerTransferRepaymentsOf(data)===repaymentsBeforeTransfer+100,'تقرير مستقل لسداد مستحقات الشركاء عبر التحويل');
 await tab('settings');const startBefore=(await db()).settings.startDate;await page.locator('#startDate').fill('2026-10-10');await page.locator('#newPin').fill('123');await action('save-settings');check((await dialogs()).some(x=>x.type==='alert'&&x.message.includes('4 أرقام')),'رفض رقم سري أقصر من الحد المطلوب');await tab('expenses');await action('add-expense');await fill({date:'2026-10-22',category:'أخرى',name:'حفظ بعد رفض الرقم السري',amount:'1',note:'اختبار عدم تغيير تاريخ البدء'});check(await submit(),'حفظ عملية بعد رفض إعدادات غير صحيحة');check((await db()).settings.startDate===startBefore,'رفض الرقم السري لا يغيّر تاريخ البدء حتى بعد عملية حفظ أخرى');
 await tab('expenses');await action('add-expense');await fill({date:'2026-10-24',category:'أخرى',name:'مصروف اختبار الحذف',amount:'17',paymentMethod:'cash',note:'اختبار الحذف الآمن'});check(await submit(),'إنشاء مصروف لاختبار الحذف');data=await db();const deletableExpense=data.expenses.find(x=>x.name==='مصروف اختبار الحذف');const cashBeforeDelete=cashBalanceOf(data);await action('delete:expense:'+deletableExpense.id);data=await db();check(!data.expenses.some(x=>x.id===deletableExpense.id),'حذف المصروف من السجل');check(cashBalanceOf(data)===cashBeforeDelete+17,'حذف المصروف يعيد احتساب الصندوق النقدي بعد إلغاء أثر المصروف');check(data.audit.some(x=>x.action==='حذف مصروف'&&x.detail.includes('مصروف اختبار الحذف')),'تسجيل حذف المصروف في سجل التدقيق');const deletionAudit=data.audit.find(x=>x.action==='حذف مصروف'&&x.detail.includes('مصروف اختبار الحذف')&&Array.isArray(x.undoSnapshot));check(!!deletionAudit,'حفظ نسخة استرجاع في سجل الحذف');await tab('audit');await action('undo-delete:'+deletionAudit.id);data=await db();check(data.expenses.some(x=>x.id===deletableExpense.id),'استعادة المصروف المحذوف من سجل التدقيق');check(cashBalanceOf(data)===cashBeforeDelete,'استعادة المصروف تعيد رصيد الصندوق إلى ما قبل الحذف');check(data.audit.find(x=>x.id===deletionAudit.id).undoSnapshot===null,'منع تكرار استعادة سجل الحذف نفسه');await tab('expenses');await action('delete:expense:'+deletableExpense.id);data=await db();check(!data.expenses.some(x=>x.id===deletableExpense.id),'إمكانية حذف المصروف مجددًا بعد استعادته');
 const partnerDueBeforeLinkedDelete=partnerOutstandingOf(data,'p1');await action('add-expense');await fill({date:'2026-10-24',category:'أخرى',name:'مصروف مرتبط بالشريك للاختبار',amount:'23',paymentMethod:'partner',partnerId:'p1',note:'اختبار حذف الارتباط'});check(await submit(),'إنشاء مصروف دفعه الشريك للاختبار');data=await db();const linkedExpense=data.expenses.find(x=>x.name==='مصروف مرتبط بالشريك للاختبار');check(partnerOutstandingOf(data,'p1')===partnerDueBeforeLinkedDelete+23,'المصروف المدفوع من الشريك يزيد مستحقه');await action('delete:expense:'+linkedExpense.id);data=await db();check(!data.expenses.some(x=>x.id===linkedExpense.id)&&!data.partnerMoves.some(x=>x.expenseId===linkedExpense.id),'حذف المصروف المرتبط يحذف حركة الشريك المولّدة معه');check(partnerOutstandingOf(data,'p1')===partnerDueBeforeLinkedDelete,'حذف المصروف المرتبط يعيد مستحق الشريك إلى قيمته السابقة');
await tab('settings');await page.locator('#startDate').fill(startBefore);await page.locator('#newPin').fill('');await page.locator('#themeBtn').click();check(await page.locator('html').getAttribute('data-theme')==='dark','تغيير المظهر الداكن');await page.locator('#themeBtn').click();check(await page.locator('html').getAttribute('data-theme')==='light','إعادة المظهر الفاتح');await action('save-settings');check((await db()).settings.startDate===startBefore,'الإعدادات الأساسية بقيت دون تغيير');
 await tab('reports');await action('integrity');check((await page.locator('#modalBody').innerText()).includes('عدد الملاحظات: 0'),'اختبار سلامة البيانات على السجلات الصحيحة');await page.locator('#modalClose').click();
  // Verify start-date cut-off warnings by moving a test payment before the proposed opening date, then restoring it.
  const receiptOriginal=(await db()).payments.find(p=>p.id===paid.id),receiptOriginalNote=receiptOriginal?.note||'',receiptOriginalDate=receiptOriginal?.date||'2026-10-22';
  const editReceiptFields=async values=>{await tab('pos');await action('open-pos:'+posId);await page.locator('#view [data-action="edit-payment:'+paid.id+'"]').first().click();await fill(values);check(await submit(),'تحديث بيانات تحصيل الاختبار');};
  await editReceiptFields({date:'2026-10-21'});await tab('settings');await page.locator('#startDate').fill('2026-10-22');await action('save-settings');
  await tab('reports');await action('integrity');let receiptAuditText=await page.locator('#modalBody').innerText();check(receiptAuditText.includes('حركة مسجلة قبل تاريخ بدء المحاسبة')&&receiptAuditText.includes('2026-10-22'),'تحذير عند تجاوز تاريخ البداية حركات سابقة');await page.locator('#modalClose').click();
  await tab('settings');await page.locator('#startDate').fill(startBefore||'');await action('save-settings');await editReceiptFields({date:receiptOriginalDate});
  const setReceiptNote=async note=>editReceiptFields({note});
  await setReceiptNote('استلم 15/10/2026 عبر تحويل');await tab('reports');await action('integrity');receiptAuditText=await page.locator('#modalBody').innerText();check(receiptAuditText.includes('عدد الملاحظات: 0'),'تاريخ في ملاحظة التحصيل لا يُفسر كمبلغ');await page.locator('#modalClose').click();
  await setReceiptNote('استلم مبلغ 12,000 ريال بتاريخ 15/10/2026');await tab('reports');await action('integrity');receiptAuditText=await page.locator('#modalBody').innerText();check(receiptAuditText.includes('تحقق من إيصال التحصيل '+paid.id)&&receiptAuditText.includes('الملاحظة تذكر'),'اختلاف مبلغ مكتوب صراحة في ملاحظة الإيصال لا يزال يُكتشف');await page.locator('#modalClose').click();
  await setReceiptNote(receiptOriginalNote);
 await tab('audit');const auditExportPromise=page.waitForEvent('download',{timeout:10000});await action('export-audit');const auditExport=await auditExportPromise;check(auditExport.suggestedFilename().endsWith('.json'),'زر تصدير سجل التدقيق ينزّل ملف JSON مستقل');const auditPayload=JSON.parse(await fs.readFile(await auditExport.path(),'utf8'));check(auditPayload.schemaVersion===1&&Array.isArray(auditPayload.audit),'بنية تصدير سجل التدقيق صحيحة');check(!Object.prototype.hasOwnProperty.call(auditPayload,'cards')&&!Object.prototype.hasOwnProperty.call(auditPayload,'pos'),'تصدير سجل التدقيق لا يتضمن قاعدة البيانات كاملة');check(auditPayload.audit.some(x=>String(x.action||'').includes('تصدير سجل التدقيق')||String(x.action||'').includes('تصدير')),'ملف التدقيق يتضمن أثر طلب التصدير');
 await tab('reports');

 await action('close-period');check((await page.locator('#view').innerText()).includes('الإدارة المالية الشهرية'),'زر التقارير يفتح وحدة الإدارة المالية الشهرية الجديدة');check(await page.locator('#view [data-action="period-create"]').count()===1,'وحدة الفترات تعرض إنشاء فترة مالية مخصصة');await tab('reports');
 await tab('settings');const backupP=page.waitForEvent('download',{timeout:10000});await action('backup');const backup=await backupP,backupPath=await backup.path();check(!!backupPath,'تصدير نسخة JSON');const backupData=JSON.parse(await fs.readFile(backupPath,'utf8'));check(backupData.version===1&&Array.isArray(backupData.pos)&&Array.isArray(backupData.deliveries),'سلامة بنية النسخة الاحتياطية');
 const headerBackupPromise=page.waitForEvent('download',{timeout:10000});await page.locator('#backupBtn').click();const headerBackup=await headerBackupPromise;check(headerBackup.suggestedFilename().endsWith('.json'),'زر النسخة الاحتياطية العلوي ينزّل ملف JSON');
 const beforeRestore=await db();await tab('expenses');await action('add-expense');await fill({date:'2026-10-23',category:'صيانة',name:'حركة بعد النسخة الاحتياطية',amount:'77',note:'اختبار الاستعادة'});check(await submit(),'إنشاء سجل بعد النسخة الاحتياطية لاختبار الاستعادة');check((await db()).expenses.length===beforeRestore.expenses.length+1,'السجل الإضافي موجود قبل الاستعادة');await tab('settings');const pickerPromise=page.waitForEvent('filechooser',{timeout:5000});await page.locator('#restoreBtn').click();const picker=await pickerPromise;await picker.setFiles(backupPath);await page.waitForTimeout(200);data=await db();check(data.pos.length===backupData.pos.length&&data.cards.length===backupData.cards.length,'زر الاستعادة العلوي يختار نسخة صالحة ويستعيدها');check(data.pos.length===beforeRestore.pos.length&&data.deliveries.length===beforeRestore.deliveries.length&&data.expenses.length===beforeRestore.expenses.length,'استعادة النسخة تعيد حالة البيانات كما كانت وقت النسخ');
 const badPath='/tmp/spider-net-invalid-backup.json';await fs.writeFile(badPath,'{broken json','utf8');const beforeBad=await db();await page.locator('#restoreFile').setInputFiles(badPath);await page.waitForTimeout(100);data=await db();check(data.pos.length===beforeBad.pos.length&&data.cards.length===beforeBad.cards.length,'النسخة التالفة لا تستبدل بيانات سليمة');check((await dialogs()).some(x=>x.type==='alert'&&x.message.includes('تعذرت استعادة')),'رسالة واضحة عند فشل الاستعادة');
 await page.reload({waitUntil:'load'});data=await db();check(data.pos.length===1&&data.cards.length===1&&data.wallets.length===1,'حفظ البيانات بعد إعادة تحميل التطبيق');
 const legacy=JSON.parse(JSON.stringify(data));delete legacy.consignmentSettlements;const legacyPosCount=legacy.pos.length,legacyDeliveryCount=legacy.deliveries.length;await page.evaluate(x=>localStorage.setItem('spidernet_accounting_v1',JSON.stringify(x)),legacy);await page.reload({waitUntil:'load'});data=await db();check(Array.isArray(data.consignmentSettlements),'ترحيل قاعدة إصدار سابق وإضافة سجل تسويات الأمانة المفقود');check(data.pos.length===legacyPosCount&&data.deliveries.length===legacyDeliveryCount&&data.cards.length===1,'الحفاظ على بيانات نقاط البيع والتسليمات والمخزون عند الترحيل');check(Array.isArray(JSON.parse(await page.evaluate(()=>localStorage.getItem('spidernet_accounting_v1'))).consignmentSettlements),'حفظ بنية البيانات المحدثة بعد الترحيل');
 // A valid backup that would replace all accounting rows is used only to inject a controlled storage-write failure.
 const beforeRestoreWriteFailure=await db();
 const emptyBackupData=JSON.parse(JSON.stringify(beforeRestoreWriteFailure));
 for(const key of ['cards','pos','wallets','deliveries','consignmentSettlements','payments','walletLoads','walletSales','expenses','bills','partners','partnerMoves','stockAdjustments','audit','closures'])emptyBackupData[key]=[];
 const emptyBackupPath='/tmp/spider-net-empty-valid-backup.json';await fs.writeFile(emptyBackupPath,JSON.stringify(emptyBackupData),'utf8');
 const dialogsBeforeFailedRestore=(await dialogs()).length;
 await page.evaluate(()=>{const original=Storage.prototype.setItem;let armed=true;Storage.prototype.setItem=function(k,v){if(armed&&k==='spidernet_accounting_v1'){armed=false;Storage.prototype.setItem=original;throw new DOMException('simulated storage full','QuotaExceededError')}return original.call(this,k,v)}});
 await page.locator('#restoreFile').setInputFiles(emptyBackupPath);await page.waitForTimeout(100);
 data=await db();check(data.pos.length===beforeRestoreWriteFailure.pos.length&&data.cards.length===beforeRestoreWriteFailure.cards.length,'فشل الكتابة أثناء الاستعادة لا يستبدل البيانات المحفوظة');
 const failedRestoreDialogs=(await dialogs()).slice(dialogsBeforeFailedRestore);
 check(failedRestoreDialogs.some(x=>x.type==='alert'&&x.message.includes('تعذر حفظ التغييرات')),'توضيح فشل حفظ النسخة المستعادة');
 await tab('expenses');await action('add-expense');await fill({date:'2026-10-24',category:'أخرى',name:'حفظ بعد فشل الاستعادة',amount:'2',note:'اختبار استرجاع حالة البيانات'});check(await submit(),'إجراء عملية جديدة بعد فشل الاستعادة');data=await db();check(data.pos.length===beforeRestoreWriteFailure.pos.length&&data.cards.length===beforeRestoreWriteFailure.cards.length,'استمرار قاعدة البيانات الأصلية بعد محاولة استعادة فاشلة');
 // Storage failure during an ordinary form must keep the form open and roll back the in-memory mutation.
 const beforeFailedWrite=await db();await action('add-expense');await fill({date:'2026-10-24',category:'أخرى',name:'يجب ألا يُحفظ هذا المصروف',amount:'999',note:'اختبار فشل التخزين'});
 await page.evaluate(()=>{const original=Storage.prototype.setItem;let armed=true;Storage.prototype.setItem=function(k,v){if(armed&&k==='spidernet_accounting_v1'){armed=false;Storage.prototype.setItem=original;throw new DOMException('simulated storage full','QuotaExceededError')}return original.call(this,k,v)}});
 check(!(await submit()),'رفض إغلاق نموذج المصروف عند فشل الحفظ');data=await db();check(data.expenses.length===beforeFailedWrite.expenses.length&&data.pos.length===beforeFailedWrite.pos.length,'التراجع عن المصروف غير المحفوظ دون فقدان السجلات');check(await page.locator('#modalBack').evaluate(e=>e.classList.contains('show')),'إبقاء نموذج الإدخال مفتوحًا لإعادة المحاولة');await cancel();await page.reload({waitUntil:'load'});data=await db();check(data.expenses.length===beforeFailedWrite.expenses.length&&data.pos.length===beforeFailedWrite.pos.length,'استمرار سلامة البيانات بعد إعادة فتح التطبيق عقب فشل الحفظ');
 // A failed edit must roll back the existing row in place so the still-open form can be retried safely.
 data=await db();const editCardId=data.cards[0].id;const originalCard={...data.cards[0]};const retryCardName='اختبار إعادة المحاولة بعد فشل الحفظ';
 await tab('cards');await action('edit-card:'+editCardId);
 await fill({name:'تعديل يجب التراجع عنه',face:originalCard.face,pricePos:originalCard.pricePos,cost:originalCard.cost,opening:originalCard.opening,alertAt:originalCard.alertAt,note:originalCard.note||''});
 await page.evaluate(()=>{const original=Storage.prototype.setItem;let armed=true;Storage.prototype.setItem=function(k,v){if(armed&&k==='spidernet_accounting_v1'){armed=false;Storage.prototype.setItem=original;throw new DOMException('simulated storage full','QuotaExceededError')}return original.call(this,k,v)}});
 check(!(await submit()),'إبقاء نموذج تعديل الفئة مفتوحًا عند فشل التخزين');
 data=await db();check(data.cards.find(c=>c.id===editCardId).name===originalCard.name,'التراجع عن تعديل الفئة الفاشل يعيد الاسم الأصلي');
 await fill({name:retryCardName,face:originalCard.face,pricePos:originalCard.pricePos,cost:originalCard.cost,opening:originalCard.opening,alertAt:originalCard.alertAt,note:originalCard.note||''});
 check(await submit(),'إعادة حفظ تعديل الفئة من النموذج المفتوح بعد استعادة التخزين');
 data=await db();check(data.cards.find(c=>c.id===editCardId).name===retryCardName,'إعادة المحاولة تحفظ السجل الصحيح ولا تكتب إلى مرجع قديم');
 for(const id of ['home','cards','pos','wallets','expenses','partners','reports','settings','audit'])await tab(id);
 await tab('settings');check(await page.evaluate(()=>window.onAndroidBackPressed())===true,'زر الرجوع من شاشة فرعية يُعالج داخل التطبيق');check(await page.locator('#nav [data-tab="home"]').getAttribute('aria-current')==='page','الرجوع من الإعدادات يعيد إلى الرئيسية بدل الخروج');
 await tab('pos');data=await db();await action('open-pos:'+data.pos[0].id);check(await page.evaluate(()=>window.onAndroidBackPressed())===true,'زر الرجوع من كشف نقطة البيع يُعالج داخل التطبيق');check(await page.locator('#nav [data-tab="pos"]').getAttribute('aria-current')==='page','الرجوع من كشف الحساب يعيد إلى قائمة نقاط البيع');
 await tab('home');await action('quick');check(await page.evaluate(()=>window.onAndroidBackPressed())===true&&!await page.locator('#modalBack').evaluate(e=>e.classList.contains('show')),'زر الرجوع يغلق النافذة المنبثقة أولًا');
 await page.setViewportSize({width:390,height:844});await page.locator('#menuToggle').click();check(await page.evaluate(()=>window.onAndroidBackPressed())===true&&!await page.locator('body').evaluate(e=>e.classList.contains('nav-open')),'زر الرجوع يغلق قائمة الهاتف قبل إنهاء التطبيق');await page.setViewportSize({width:1440,height:1000});
 check(await page.evaluate(()=>window.onAndroidBackPressed())===false,'زر الرجوع من الرئيسية يسمح لـ Android بإنهاء التطبيق');
 // Isolated origin verifies that malformed stored JSON is preserved and not silently overwritten.
 const recoveryOrigin='http://127.0.0.1:'+server.address().port;
 const recoveryContext=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 const recoveryPage=await recoveryContext.newPage(),recoveryErrors=[],recoveryDialogs=[];
 recoveryPage.on('pageerror',e=>recoveryErrors.push(String(e&&e.stack||e)));
 recoveryPage.on('dialog',async d=>{recoveryDialogs.push({type:d.type(),message:d.message()});await d.accept()});
 await recoveryPage.addInitScript(({origin,raw})=>{if(location.origin!==origin)return;localStorage.setItem('spidernet_accounting_v1',raw)},{origin:recoveryOrigin,raw:'{broken stored data'});
 await recoveryPage.goto(recoveryOrigin+'/index.html',{waitUntil:'load'});
 check((await recoveryPage.locator('#view').innerText()).includes('تنبيه حماية البيانات'),'عرض تنبيه عند اكتشاف بيانات محلية تالفة');
 check(await recoveryPage.locator('#view [data-action="recovery-backup"]').count()===1,'عرض إجراء لتصدير النسخة الخام المعزولة');
 const recoveryDownloadPromise=recoveryPage.waitForEvent('download',{timeout:10000});await recoveryPage.locator('#view [data-action="recovery-backup"]').click();const recoveryDownload=await recoveryDownloadPromise;const recoveryFilePath=await recoveryDownload.path();check((await fs.readFile(recoveryFilePath,'utf8'))==='{broken stored data','تصدير النص الخام دون محاولة تغييره');
 check(await recoveryPage.evaluate(()=>localStorage.getItem('spidernet_accounting_v1'))==='{broken stored data','الحفاظ على البيانات التالفة الأصلية قبل الاستعادة');
 check(await recoveryPage.evaluate(()=>localStorage.getItem('spidernet_accounting_v1_recovery')==='{broken stored data'),'حفظ نسخة خام معزولة من البيانات التالفة قبل السماح بأي كتابة');
 await recoveryPage.locator('#menuToggle').click();await recoveryPage.locator('#nav [data-tab="expenses"]').click();await recoveryPage.locator('#view [data-action="add-expense"]').click();
 await recoveryPage.locator('#dataForm [name="date"]').fill('2026-10-24');await recoveryPage.locator('#dataForm [name="category"]').selectOption('أخرى');await recoveryPage.locator('#dataForm [name="name"]').fill('لا يُحفظ قبل النسخ');await recoveryPage.locator('#dataForm [name="amount"]').fill('10');await recoveryPage.locator('#dataForm [name="note"]').fill('فشل حماية الاسترداد');
 await recoveryPage.locator('#dataForm button[type="submit"]').click();check(await recoveryPage.locator('#modalBack').evaluate(e=>e.classList.contains('show')),'منع الحفظ وإبقاء النموذج مفتوحًا عندما يتعذر عزل البيانات الخام');check(await recoveryPage.evaluate(()=>localStorage.getItem('spidernet_accounting_v1'))==='{broken stored data','عدم الكتابة فوق بيانات محلية تالفة عند فشل النسخ الوقائي');check(recoveryDialogs.some(x=>x.message.includes('إيقاف الحفظ')),'رسالة واضحة عند حظر الحفظ لحماية البيانات');
 // A user-selected, structurally valid backup is the explicit route out of recovery mode.
 await recoveryPage.locator('#restoreFile').setInputFiles(backupPath);await recoveryPage.waitForTimeout(150);
 data=await recoveryPage.evaluate(()=>JSON.parse(localStorage.getItem('spidernet_accounting_v1')));
 check(data.pos.length===beforeRestoreWriteFailure.pos.length&&data.cards.length===beforeRestoreWriteFailure.cards.length,'استعادة نسخة سليمة تتيح التعافي من قاعدة محلية تالفة');
 check(!(await recoveryPage.locator('#modalBack').evaluate(e=>e.classList.contains('show'))),'إغلاق النافذة المتبقية بعد الاستعادة الناجحة');
 await recoveryPage.locator('#menuToggle').click();await recoveryPage.locator('#nav [data-tab="expenses"]').click();await recoveryPage.locator('#view [data-action="add-expense"]').click();
 await recoveryPage.locator('#dataForm [name="date"]').fill('2026-10-24');await recoveryPage.locator('#dataForm [name="category"]').selectOption('أخرى');await recoveryPage.locator('#dataForm [name="name"]').fill('اختبار بعد استعادة نسخة سليمة');await recoveryPage.locator('#dataForm [name="amount"]').fill('3');await recoveryPage.locator('#dataForm [name="note"]').fill('بعد الخروج من وضع الحماية');
 check(await recoveryPage.locator('#dataForm button[type="submit"]').evaluate(b=>!b.disabled),'النموذج متاح بعد استعادة نسخة سليمة');
 check(recoveryErrors.length===0,'لا توجد استثناءات JavaScript في سيناريو البيانات التالفة');await recoveryContext.close();
 // Run the below-cost pricing regression last so its test transaction cannot contaminate cash/debt/stock assertions above.
 await tab('pos');const deliveryCountBeforeLowCost=(await db()).deliveries.length;await action('add-delivery');await fill({date:'2026-10-21',posId,cardId,qty:'1',mode:'credit',unitPrice:'80',note:'اختبار تخفيض مقصود'});await page.evaluate(()=>window.__confirmAnswer=false);await submit();data=await db();check(data.deliveries.length===deliveryCountBeforeLowCost,'إلغاء التخفيض يمنع حفظ العملية');check(await page.locator('#modalBack').evaluate(e=>e.classList.contains('show')),'تبقى نافذة البيع مفتوحة عند رفض التخفيض');await page.evaluate(()=>window.__confirmAnswer=true);check(await submit(),'السماح ببيع أقل من التكلفة بعد التأكيد');data=await db();const lowCostConfirm=await page.evaluate(()=>window.__testDialogs.some(x=>x.type==='confirm'&&x.message.includes('أقل من تكلفة الكرت')&&x.message.includes('التكلفة')&&x.message.includes('سعر البيع')));check(lowCostConfirm,'تحذير التخفيض يعرض التكلفة وسعر البيع');check(data.deliveries.length===deliveryCountBeforeLowCost+1&&data.deliveries.find(x=>x.id===deliveryId)?.unitPrice===120&&data.deliveries.some(x=>x.note==='اختبار تخفيض مقصود'&&x.unitPrice===80),'سعر العملية الجديدة لا يغيّر سعر العملية التاريخية');
 // Double-entry module: a manual balanced entry must persist and flow into ledger/trial balance.
 await tab('accounting');
 check((await page.locator('#view').innerText()).includes('ميزان المراجعة')&&(await page.locator('#view').innerText()).includes('دفتر الأستاذ العام'),'عرض ميزان المراجعة ودفتر الأستاذ من قسم المحاسبة');
 const ledBefore=await db();const journalBefore=(ledBefore.journalEntries||[]).length;
 await action('add-journal-entry');
 await fill({date:'2026-10-25',description:'قيد اختبار محاسبي',debitAccount1:'1000',debitAmount1:'100',debitAccount2:'1200',debitAmount2:'23',creditAccount1:'3100',creditAmount1:'122',note:'اختبار آلي'});
 check(!(await submit())&&(await db()).journalEntries.length===journalBefore,'رفض القيد اليدوي غير المتوازن دون حفظه');
 await fill({creditAmount1:'123'});check(await submit(),'حفظ قيد اليومية المزدوج متعدد الأسطر بعد موازنته');
 data=await db();const je=data.journalEntries[(data.journalEntries||[]).length-1];
 check((data.journalEntries||[]).length===journalBefore+1&&je.lines.length===3&&je.lines.reduce((n,l)=>n+Number(l.debit||0),0)===je.lines.reduce((n,l)=>n+Number(l.credit||0),0),'حفظ القيد المركب بعدة أسطر متوازنة مدينًا ودائنًا');
 const ledgerAudit=await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('spidernet_accounting_v1')||'null'),es=d?.journalEntries||[],e=es.find(x=>x.description==='قيد اختبار محاسبي');return {count:es.length,hasManual:!!e,manualBalanced:!!e&&Math.abs(e.lines.reduce((n,l)=>n+Number(l.debit||0),0)-e.lines.reduce((n,l)=>n+Number(l.credit||0),0))<0.011,hasTrial:document.querySelector('#view').innerText.includes('ميزان المراجعة'),hasLedger:document.querySelector('#view').innerText.includes('دفتر الأستاذ العام')}});
 check(ledgerAudit.hasManual&&ledgerAudit.manualBalanced&&ledgerAudit.hasTrial&&ledgerAudit.hasLedger,'حفظ القيد اليدوي المتوازن وظهور الأستاذ وميزان المراجعة');
 const printBeforeJournal=await page.evaluate(()=>window.__printCount);await action('print-op:journal:'+je.id);check(await page.evaluate(n=>window.__printCount===n+1,printBeforeJournal)&&await page.locator('#billPrintSheet').count()===0,'طباعة سند قيد اليومية المركب مع تنظيف مساحة الطباعة');
 const printBeforeLedger=await page.evaluate(()=>window.__printCount);await action('print-accounting');check(await page.evaluate(n=>window.__printCount===n+1,printBeforeLedger)&&!(await page.evaluate(()=>document.body.classList.contains('printing-accounting'))),'طباعة تقارير المحاسبة دون تعليق وضع الطباعة في المتصفح');
 // Print both a recorded invoice/obligation and a recorded expense.
 await tab('expenses');await action('add-bill');await fill({name:'فاتورة اختبار الطباعة',amount:'250',date:'2026-10-25',due:'2026-10-31',recurring:'no',note:'اختبار طباعة'});check(await submit(),'إضافة فاتورة لاختبار الطباعة');data=await db();const testBill=data.bills[data.bills.length-1];
 const printBeforeBill=await page.evaluate(()=>window.__printCount);await action('print-bill:'+testBill.id);check(await page.evaluate(n=>window.__printCount===n+1,printBeforeBill)&&await page.locator('#billPrintSheet').count()===0,'طباعة سند الفاتورة وتنظيف مساحة الطباعة بعد إغلاق المعاينة');
 await action('add-expense');await fill({date:'2026-10-25',category:'أخرى',name:'مصروف اختبار الطباعة',amount:'15',paymentMethod:'cash',note:'اختبار'});check(await submit(),'إضافة مصروف لاختبار الطباعة');data=await db();const testExpense=data.expenses[data.expenses.length-1];
 const printBeforeExpense=await page.evaluate(()=>window.__printCount);await action('print-expense:'+testExpense.id);check(await page.evaluate(n=>window.__printCount===n+1,printBeforeExpense)&&await page.locator('#billPrintSheet').count()===0,'طباعة سند المصروف وتنظيف مساحة الطباعة بعد إغلاق المعاينة');
 // Regression: an approved cash count already includes movements recorded on the count date.
 const cashBaseline=await db();
 cashBaseline.settings.cashOpeningBalance=777;
 cashBaseline.settings.cashOpeningDate='2026-10-25';
 cashBaseline.settings.cashOpeningConfirmed=true;
 cashBaseline.cashMovements=cashBaseline.cashMovements||[];
 cashBaseline.cashMovements.push({id:'test-opening-count-same-day',date:'2026-10-25',kind:'in',category:'اختبار حركة يوم الجرد',amount:17,note:'اختبار آلي'});
 await page.evaluate(d=>localStorage.setItem('spidernet_accounting_v1',JSON.stringify(d)),cashBaseline);
 await page.reload({waitUntil:'load'});
 await tab('accounting');
 await page.locator('#ledgerTo').fill('2026-10-25');
 await action('accounting-filter');
 const cashTrialRow=await page.evaluate(()=>{
  const section=[...document.querySelectorAll('#view section.panel')].find(x=>x.querySelector('h3')?.textContent.includes('ميزان المراجعة'));
  const row=section&&[...section.querySelectorAll('tbody tr')].find(x=>x.cells[0]?.textContent.trim()==='1000');
  return row?{debit:row.cells[4]?.textContent||'',credit:row.cells[5]?.textContent||''}:null;
 });
 const parseMoneyForTest=v=>Number(String(v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٬,]/g,'').replace(/٫/g,'.').replace(/[^0-9.-]/g,''));
 check(!!cashTrialRow&&Math.abs(parseMoneyForTest(cashTrialRow.debit)-777)<0.011&&Math.abs(parseMoneyForTest(cashTrialRow.credit))<0.011,'تسوية الصندوق في يوم الجرد تشمل الحركات المسجلة في اليوم نفسه دون تكرارها');
 // Verify that one multi-category delivery prints as one invoice with both card classes and a combined total.
 await tab('cards');await action('add-card');await fill({name:'كرت اختبار 500',face:'500',pricePos:'250',cost:'200',opening:'10',alertAt:'1',note:'اختبار فاتورة متعددة الفئات'});check(await submit(),'إضافة فئة ثانية لاختبار الفاتورة');
 data=await db();const firstCardName=data.cards.find(x=>x.id===cardId)?.name;const secondCardId=data.cards.find(x=>x.name==='كرت اختبار 500').id;
 await tab('pos');await action('add-delivery');await fill({date:'2026-10-26',posId,cardId,qty:'1',unitPrice:'120',cardId2:secondCardId,qty2:'1',unitPrice2:'250',mode:'cash',note:'فاتورة فئتين'});check(await submit(),'تسجيل تسليم بفئتين في حركة واحدة');
 data=await db();const batchRows=data.deliveries.filter(x=>x.note==='فاتورة فئتين');const batchId=batchRows[0]?.batchId;
 check(batchRows.length===2&&batchRows.reduce((n,x)=>n+Number(x.amount||0),0)===370&&batchRows.every(x=>x.batchId===batchId),'حفظ فئتي 200 و500 ضمن مرجع فاتورة واحد وإجمالي 370');
 await action('open-pos:'+posId);const printsBeforeBatch=await page.evaluate(()=>window.__printCount);await action('print-batch-invoice:'+batchId);
 const invoicePrint=await page.evaluate(()=>({count:window.__printCount,text:window.__lastPrintText||'',sheetCount:document.querySelectorAll('#billPrintSheet').length}));
 if(!(invoicePrint.count===printsBeforeBatch+1&&firstCardName&&invoicePrint.text.includes(firstCardName)&&invoicePrint.text.includes('كرت اختبار 500')&&invoicePrint.text.includes('الإجمالي المستحق')&&invoicePrint.text.includes('حالة العملية')))console.log('BATCH_INVOICE_DIAGNOSTIC '+JSON.stringify({printsBeforeBatch,invoicePrint,batchId,batchRows,alerts:await dialogs()}));
 check(invoicePrint.count===printsBeforeBatch+1&&firstCardName&&invoicePrint.text.includes(firstCardName)&&invoicePrint.text.includes('كرت اختبار 500')&&invoicePrint.text.includes('الإجمالي المستحق')&&invoicePrint.text.includes('حالة العملية'),'طباعة الفاتورة الجديدة تعرض الفئتين والحالة والإجمالي');
 // Monthly-period regression: two consecutive custom periods, actual stock count and historical debt allocation.
 await tab('periods');
 check((await page.locator('#view').innerText()).includes('الإدارة المالية الشهرية'),'عرض لوحة الإدارة المالية الشهرية');
 await action('period-create');
 await fill({name:'فترة اختبار أكتوبر',startDate:'2026-10-10',endDate:'2026-10-31',openingCash:'100000',openingCashConfirmed:'yes',note:'اختبار فترات محاسبية'});
 check(await submit(),'إنشاء أول فترة مالية مخصصة برصيد نقدي فعلي مؤكد');
 data=await db();const firstPeriod=data.periods.find(x=>x.name==='فترة اختبار أكتوبر');
 check(!!firstPeriod&&firstPeriod.status==='OPEN'&&firstPeriod.openingCash===100000,'حفظ الفترة المفتوحة ورصيد افتتاحي مؤكد');
 await tab('pos');await action('add-delivery');
 await fill({date:'2026-10-31',posId,cardId,qty:'1',mode:'credit',unitPrice:'120',note:'دين لاختبار ترحيل الفترات'});
 check(await submit(),'إنشاء دين جديد في الفترة الأولى');
 data=await db();const periodDebt=data.deliveries.find(x=>x.note==='دين لاختبار ترحيل الفترات');
 check(periodDebt.periodId===firstPeriod.id,'إسناد الفاتورة الجديدة إلى فترة نشوئها');
 await tab('periods');await action('period-review:'+firstPeriod.id);
 check(await page.locator('#monthlyReviewSave').isVisible(),'فتح شاشة جرد ومراجعة الإقفال');
 const countBoxes=page.locator('[data-monthly-count]');
 const countTotal=await countBoxes.count();
 for(let i=0;i<countTotal;i++){
  const input=countBoxes.nth(i);
  const bookText=await input.evaluate(el=>el.closest('tr').cells[2].textContent||'0');
  const quantity=parseMoneyForTest(bookText);
  await input.fill(String(quantity));
  if(i===0&&quantity>0){
   await input.fill(String(quantity-1));
   await page.locator('[data-monthly-reason]').nth(i).fill('فرق جرد موثق في اختبار الانحدار');
  }
 }
 const expectedCashText=await page.locator('#modalBody .form-grid strong').first().innerText();
 const expectedCash=parseMoneyForTest(expectedCashText);
 check(Number.isFinite(expectedCash),'حساب النقد المتوقع من رصيد الافتتاح والحركات داخل الفترة');
 await page.locator('#monthlyActualCash').fill(String(expectedCash-5));
 await page.locator('#monthlyCashReason').fill('فرق صندوق موثق في اختبار الانحدار');
 await page.locator('#monthlyReserve').fill('0');
 await page.locator('#monthlyBuffer').fill('0');
 await page.locator('#monthlyReviewNote').fill('اختبار آلي للفترة والجرد');
 await page.locator('#monthlyReviewSave').click();
 data=await db();
 check(data.periods.find(x=>x.id===firstPeriod.id).status==='REVIEW','حفظ الجرد ونقل الفترة إلى حالة المراجعة');
 await action('period-close:'+firstPeriod.id);
 data=await db();
 const firstSnapshot=data.periodSnapshots.find(x=>x.periodId===firstPeriod.id);
 check(data.periods.find(x=>x.id===firstPeriod.id).status==='CLOSED'&&!!firstSnapshot,'اعتماد الإقفال وإنشاء لقطة مالية ثابتة');
 check(firstSnapshot.cash.closing===expectedCash-5&&firstSnapshot.cash.variance===-5,'مطابقة الصندوق الفعلي مع تسجيل فرق الجرد');
 check(data.cashMovements.some(x=>x.periodCashCountKey===firstPeriod.id+'|cash'&&x.adjustmentType==='cash-count-shortage'),'تسجيل فرق الصندوق في حساب معلق لا كمصروف تشغيلي');
 check(data.stockAdjustments.some(x=>x.periodCountKey?.startsWith(firstPeriod.id+'|')&&x.locationType==='main'&&x.delta===-1),'ترحيل فرق الجرد الفعلي للمخزون الرئيسي مرة واحدة');
 check(firstSnapshot.metrics.netProfit!==undefined&&firstSnapshot.metrics.oldDebtCollections>=0,'حفظ ربح الفترة وملخص تحصيلات الديون');
 // No transaction may be posted or edited within the closed date range.
 const paymentsBeforeClosedWrite=data.payments.length;
 await tab('pos');await action('payment-to:'+posId);
 await fill({date:'2026-10-31',posId,amount:'10',method:'cash',allocationMode:'fifo',note:'محاولة تحصيل بتاريخ فترة مغلقة'});
 check(!(await submit()),'رفض تحصيل بتاريخ داخل فترة مغلقة');
 check((await db()).payments.length===paymentsBeforeClosedWrite,'عدم حفظ التحصيل المرفوض في فترة مغلقة');
 await cancel();
 await tab('pos');await action('open-pos:'+posId);
 await page.locator('#view [data-action="edit-delivery:'+periodDebt.id+'"]').first().click();
 await fill({qty:'2'});
 check(!(await submit()),'رفض تعديل فاتورة من فترة مغلقة');
 check((await db()).deliveries.find(x=>x.id===periodDebt.id).qty===periodDebt.qty,'الحفاظ على بيانات الفاتورة التاريخية بعد رفض التعديل');
 await cancel();
 // Reject overlapping period creation before opening the next consecutive period.
 await tab('periods');await action('period-create');
 await fill({name:'فترة متداخلة مرفوضة',startDate:'2026-10-15',endDate:'2026-11-05',openingCash:'0',openingCashConfirmed:'no',note:'اختبار منع التداخل'});
 check(!(await submit()),'رفض إنشاء فترة تتداخل مع فترة أكتوبر المغلقة');
 await cancel();
 // Start the next custom period on the exact next calendar day.
 await tab('periods');await action('period-create');
 await fill({name:'فترة اختبار نوفمبر',startDate:'2026-11-01',endDate:'2026-11-18',openingCash:'0',openingCashConfirmed:'no',note:'اختبار ترحيل'});
 check(await submit(),'إنشاء الفترة التالية اعتمادًا على لقطة الإقفال السابقة');
 data=await db();const secondPeriod=data.periods.find(x=>x.name==='فترة اختبار نوفمبر');
 check(!!secondPeriod&&secondPeriod.openingCash===firstSnapshot.cash.closing&&secondPeriod.previousPeriodId===firstPeriod.id,'ترحيل النقد الختامي كرصيد افتتاحي للفترة التالية');
 // A new-period receipt explicitly identifies old origin and actual collection periods.
 await tab('pos');await action('payment-to:'+posId);
 check(await page.locator('#dataForm [name="allocationMode"]').inputValue()==='unallocated','التحصيل الجديد يبدأ افتراضيًا غير مخصص ويتطلب قرار تخصيص صريح');
 await fill({date:'2026-11-01',posId,amount:'20',method:'transfer',allocationMode:'fifo',note:'تحصيل دين أكتوبر في نوفمبر'});
 check(await submit(),'تسجيل تحصيل دين سابق في الفترة الجديدة');
 data=await db();const newPayment=data.payments[data.payments.length-1];
 check(newPayment.collectionPeriodId===secondPeriod.id,'تسجيل فترة التحصيل الفعلية');
 check(Array.isArray(newPayment.allocations)&&Math.abs(newPayment.allocations.reduce((n,x)=>n+Number(x.amount||0),0)-20)<0.01,'تخصيص التحصيل صراحة إلى الفواتير القديمة');
 check(newPayment.allocations.length>0&&newPayment.allocations.every(x=>x.originPeriodId===firstPeriod.id),'الحفاظ على الفترة الأصلية لكل دين تم تحصيله');
 // An unallocated receipt must remain separate from invoice allocations; it reduces only the aggregate receivable.
 const allocationBefore=await page.evaluate(sourceId=>{
  const a=window.__testMonthlyDebtAnalysis('9999-12-31');
  const item=a.items.find(x=>String(x.sourceId)===String(sourceId));
  return {remaining:item?.remaining,gross:a.grossOutstanding,net:a.outstanding,unallocated:a.unallocatedAsOf};
 },periodDebt.id);
 let allocationProbeDb=await db();
 allocationProbeDb.payments.push({id:'unallocated-legacy-regression-probe',date:'2026-11-02',posId,amount:15,method:'transfer',note:'اختبار تحصيل قديم غير مخصص',collectionPeriodId:secondPeriod.id});
 await page.evaluate(x=>localStorage.setItem('spidernet_accounting_v1',JSON.stringify(x)),allocationProbeDb);
 await page.reload({waitUntil:'load'});
 const allocationAfter=await page.evaluate(sourceId=>{
  const a=window.__testMonthlyDebtAnalysis('9999-12-31');
  const item=a.items.find(x=>String(x.sourceId)===String(sourceId));
  return {remaining:item?.remaining,gross:a.grossOutstanding,net:a.outstanding,unallocated:a.unallocatedAsOf};
 },periodDebt.id);
 check(Math.abs(allocationAfter.remaining-allocationBefore.remaining)<0.01&&Math.abs(allocationAfter.gross-allocationBefore.gross)<0.01,'عدم توزيع التحصيل غير المخصص على رصيد فاتورة بعينها');
 check(Math.abs((allocationAfter.unallocated-allocationBefore.unallocated)-15)<0.01&&Math.abs(allocationAfter.net-(allocationBefore.net-15))<0.01,'إظهار التحصيل غير المخصص منفصلًا وخصمه من صافي ذمم نقطة البيع فقط');
 check(Math.abs(await page.evaluate(({pointId,sourceId})=>{
  const item=window.__testSimpleOutstandingItems(pointId).find(x=>String(x.sourceId)===String(sourceId));
  return Number(item?.remaining??NaN);
 },{pointId:posId,sourceId:periodDebt.id})-allocationAfter.remaining)<0.01,'كشف نقطة البيع لا يوزع التحصيل غير المخصص على الفاتورة عند عرض تفاصيلها');
 await tab('pos');await action('open-pos:'+posId);
 const statementText=await page.locator('#view').innerText();
 check(statementText.includes('تحصيلات غير مخصصة لفواتير')&&statementText.includes('رصيدًا منفصلًا للعميل')&&!statementText.includes('تُوزّع للعرض على أقدم المستحقات أولًا'),'كشف نقطة البيع يوضح التحصيل غير المخصص دون وصف FIFO مضلل');
 await action('pay-debt-delivery:'+periodDebt.id);
 await fill({date:'2026-11-04',amount:String(allocationAfter.remaining),method:'cash',note:'سداد كامل الفاتورة دون استهلاك رصيد عميل غير مخصص'});
 check(await submit(),'السماح بسداد الفاتورة كاملة رغم وجود تحصيل غير مخصص للعميل');
 data=await db();
 const specificReceipt=data.payments[data.payments.length-1];
 check(specificReceipt?.allocations?.length===1&&specificReceipt.allocations[0].sourceId===periodDebt.id&&Math.abs(Number(specificReceipt.allocations[0].amount)-allocationAfter.remaining)<0.01,'ربط السداد الصريح بالفاتورة المحددة مع بقاء التحصيل القديم منفصلًا');

 // A credit balance at one POS must not offset another POS's open invoice balance.
 const crossPosId='cross-pos-credit-regression-probe';
 const crossPosBefore=await page.evaluate(()=>window.__testMonthlyDebtAnalysis('9999-12-31'));
 allocationProbeDb=await db();
 allocationProbeDb.pos.push({id:crossPosId,name:'نقطة اختبار رصيد دائن',owner:'اختبار',phone:'777000099',area:'اختبار',address:'اختبار',note:'اختبار فصل الذمم'});
 allocationProbeDb.deliveries.push({id:'cross-pos-debt-regression-probe',date:'2026-11-02',posId:crossPosId,cardId,qty:1,mode:'credit',unitPrice:40,amount:40,note:'دين نقطة مستقلة'});
 allocationProbeDb.payments.push({id:'cross-pos-payment-regression-probe',date:'2026-11-03',posId:crossPosId,amount:70,method:'transfer',note:'رصيد دائن لنقطة مستقلة',collectionPeriodId:secondPeriod.id});
 await page.evaluate(x=>localStorage.setItem('spidernet_accounting_v1',JSON.stringify(x)),allocationProbeDb);
 await page.reload({waitUntil:'load'});
 const crossPosAfter=await page.evaluate(()=>window.__testMonthlyDebtAnalysis('9999-12-31'));
 check(Math.abs(crossPosAfter.outstanding-crossPosBefore.outstanding)<0.01&&Math.abs(crossPosAfter.customerCredit-crossPosBefore.customerCredit-30)<0.01,'منع مقاصة رصيد نقطة بيع دائنة مع ذمم نقطة بيع أخرى');
 check(Math.abs(crossPosAfter.receivablesByPos[''+crossPosId].grossOutstanding-40)<0.01&&Math.abs(crossPosAfter.receivablesByPos[''+crossPosId].unallocated-70)<0.01,'إظهار الفواتير والتحصيل غير المخصص والرصيد الدائن لكل نقطة بيع على حدة');

 allocationProbeDb=await db();
 allocationProbeDb.payments=allocationProbeDb.payments.filter(x=>!['unallocated-legacy-regression-probe','cross-pos-payment-regression-probe'].includes(x.id));
 allocationProbeDb.deliveries=allocationProbeDb.deliveries.filter(x=>x.id!=='cross-pos-debt-regression-probe');
 allocationProbeDb.pos=allocationProbeDb.pos.filter(x=>x.id!=='cross-pos-credit-regression-probe');
 await page.evaluate(x=>localStorage.setItem('spidernet_accounting_v1',JSON.stringify(x)),allocationProbeDb);
 await page.reload({waitUntil:'load'});
 await tab('periods');
 const periodsText=await page.locator('#view').innerText();
 check(periodsText.includes('فترة اختبار أكتوبر')&&periodsText.includes('فترة اختبار نوفمبر'),'عرض الفترتين في السجل المالي');
 await action('period-report:'+firstPeriod.id);
 check((await page.locator('#modalBody').innerText()).includes('صافي الربح المحاسبي'),'عرض تقرير الإقفال المالي التفصيلي');
 const printBeforePeriod=await page.evaluate(()=>window.__printCount);
 await page.locator('#monthlyPeriodPrint').click();
 check(await page.evaluate(n=>window.__printCount===n+1,printBeforePeriod)&&await page.locator('#monthlyPeriodPrintSheet').count()===0,'طباعة تقرير الفترة وتنظيف مساحة الطباعة');
 await page.locator('#modalClose').click();

 // Critical review regressions: zero-stock count rows, split receipts, backdated receipts, date edits,
 // failed-close rollback, frozen partner shares, live liabilities, linked payout deletion and safe restore.
 await tab('pos');await action('add-pos');
 await fill({name:'نقطة اختبار الفترات 02',owner:'اختبار',phone:'777000002',area:'المدينة',address:'اختبار',note:'اختبار شهري'});
 check(await submit(),'إنشاء نقطة معزولة لاختبارات تخصيص الديون');
 data=await db();const secondPosId=data.pos.find(x=>x.name==='نقطة اختبار الفترات 02').id;
 await action('add-delivery');await fill({date:'2026-11-02',posId:secondPosId,cardId,qty:'1',mode:'credit',unitPrice:'120',note:'دين تجزئة أول'});
 check(await submit(),'إنشاء أول فاتورة لدين موزع');
 await action('add-delivery');await fill({date:'2026-11-03',posId:secondPosId,cardId,qty:'1',mode:'credit',unitPrice:'120',note:'دين تجزئة ثان'});
 check(await submit(),'إنشاء ثاني فاتورة لدين موزع');
 await action('payment-to:'+secondPosId);
 await fill({date:'2026-11-05',posId:secondPosId,amount:'180',method:'transfer',allocationMode:'fifo',note:'تحصيل موزع بين فاتورتين'});
 check(await submit(),'تسجيل تحصيل موزع على فاتورتين');
 data=await db();let splitPayment=data.payments.find(x=>x.posId===secondPosId&&x.note==='تحصيل موزع بين فاتورتين');
 check(splitPayment?.allocations?.length===2&&Math.abs(splitPayment.allocations.reduce((n,x)=>n+Number(x.amount||0),0)-180)<0.01,'حفظ توزيع التحصيل على فاتورتين بمجموع صحيح');
 await tab('pos');await action('open-pos:'+secondPosId);
 await page.locator('#view [data-action="edit-payment:'+splitPayment.id+'"]').first().click();
 await fill({amount:'150',note:'تعديل تحصيل موزع مع الحفاظ على الفاتورتين'});
 check(await submit(),'تعديل مبلغ تحصيل موزع');
 data=await db();splitPayment=data.payments.find(x=>x.id===splitPayment.id);
 check(splitPayment.allocations?.length===2&&Math.abs(splitPayment.allocations.reduce((n,x)=>n+Number(x.amount||0),0)-150)<0.01,'الحفاظ على توزيع التحصيل بعد التعديل');
 await tab('pos');await action('payment-to:'+secondPosId);
 await fill({date:'2026-11-10',posId:secondPosId,amount:'90',method:'cash',allocationMode:'fifo',note:'إكمال سداد دين التجزئة'});
 check(await submit(),'إكمال سداد الرصيد المتبقي بتاريخ لاحق');
 data=await db();const beforeBackdated=data.payments.length;
 await action('payment-to:'+secondPosId);
 await fill({date:'2026-11-09',posId:secondPosId,amount:'90',method:'cash',allocationMode:'fifo',note:'اختبار تحصيل رجعي مكرر'});
 check(!(await submit()),'رفض تحصيل رجعي يتجاوز الدين بعد احتساب التحصيلات اللاحقة');
 check((await db()).payments.length===beforeBackdated,'عدم حفظ التحصيل الرجعي المكرر');
 await cancel();
 await tab('pos');await action('add-delivery');
 await fill({date:'2026-11-11',posId:secondPosId,cardId,qty:'1',mode:'credit',unitPrice:'120',note:'فاتورة مفتوحة لاختبار حماية التاريخ'});
 check(await submit(),'إنشاء فاتورة مفتوحة لاختبار تعديل تاريخها');
 data=await db();const movableDelivery=data.deliveries.find(x=>x.note==='فاتورة مفتوحة لاختبار حماية التاريخ');
 await action('open-pos:'+secondPosId);
 await page.locator('#view [data-action="edit-delivery:'+movableDelivery.id+'"]').first().click();
 await fill({date:'2026-10-31'});
 check(!(await submit()),'رفض نقل فاتورة من فترة مفتوحة إلى فترة مغلقة');
 data=await db();check(data.deliveries.find(x=>x.id===movableDelivery.id).date==='2026-11-11'&&data.deliveries.find(x=>x.id===movableDelivery.id).periodId===secondPeriod.id,'الحفاظ على تاريخ وفترة الفاتورة بعد رفض النقل');
 await cancel();
 await tab('pos');await action('add-delivery');
 await fill({date:'2026-11-12',posId:secondPosId,cardId,qty:'1',mode:'cash',unitPrice:'120',note:'بيع نقدي لاختبار ربح الفترة'});
 check(await submit(),'إنشاء بيع نقدي لاختبار ربح الفترة والسيولة');
 await action('add-delivery');await fill({date:'2026-11-13',posId:secondPosId,cardId,qty:'1',mode:'cash',unitPrice:'60000',note:'بيع نقدي مرتفع القيمة لاختبار التوزيع في فترة رابحة'});check(await submit(),'إنشاء إيراد نقدي يغطي مصروفات سيناريو اختبار التوزيع');
 await tab('wallets');await action('add-wallet');await fill({name:'محفظة اختبار صفرية',note:'اختبار إظهار صفوف الجرد الصفرية'});
 check(await submit(),'إنشاء محفظة برصيد صفري لاختبار الجرد');
 data=await db();const zeroWalletId=data.wallets.find(x=>x.name==='محفظة اختبار صفرية').id;
 await tab('periods');await action('period-review:'+secondPeriod.id);
 check(await page.locator('[data-monthly-count="wallet|'+zeroWalletId+'|'+cardId+'"]').count()===1,'إظهار صف جرد المحفظة حتى عندما يكون الرصيد الدفتري صفرًا');
 check(await page.locator('[data-monthly-count="pos|'+secondPosId+'|'+cardId+'"]').count()===1,'إظهار صف جرد عهدة نقطة البيع حتى عندما يكون رصيدها صفرًا');
 const reviewCounts=page.locator('[data-monthly-count]'),reviewCountTotal=await reviewCounts.count();
 let reviewCash=0;
 for(let i=0;i<reviewCountTotal;i++){
  const input=reviewCounts.nth(i),book=parseMoneyForTest(await input.evaluate(el=>el.closest('tr').cells[2].textContent||'0'));
  await input.fill(String(book));
  if(i===0&&book>0){await input.fill(String(book-1));const key=await input.getAttribute('data-monthly-count');await page.locator('[data-monthly-reason="'+key+'"]').fill('فرق متعمد لاختبار رفض الاحتياطي');}
 }
 reviewCash=parseMoneyForTest(await page.locator('#modalBody .form-grid strong').first().innerText());
 await page.locator('#monthlyActualCash').fill(String(reviewCash));
 await page.locator('#monthlyCashReason').fill('');
 await page.locator('#monthlyReserve').fill('999999');
 await page.locator('#monthlyBuffer').fill('0');
 await page.locator('#monthlyReviewNote').fill('اختبار تراجع الإقفال عند احتياطي غير مسموح');
 await page.locator('#monthlyReviewSave').click();
 check((await db()).periods.find(x=>x.id===secondPeriod.id).status==='REVIEW','حفظ مراجعة الفترة الثانية لاختبار فشل الإقفال');
 await action('period-close:'+secondPeriod.id);
 data=await db();
 check(data.periods.find(x=>x.id===secondPeriod.id).status==='REVIEW','رفض إقفال احتياطي يتجاوز الربح دون تغيير حالة الفترة');
 check(!data.stockAdjustments.some(x=>String(x.periodCountKey||'').startsWith(secondPeriod.id+'|')),'التراجع الكامل عن تسويات الجرد عند رفض الإقفال');
 await action('period-reopen-review:'+secondPeriod.id);
 await tab('periods');await action('period-review:'+secondPeriod.id);
 const finalCounts=page.locator('[data-monthly-count]'),finalCountTotal=await finalCounts.count();
 for(let i=0;i<finalCountTotal;i++){
  const input=finalCounts.nth(i),book=parseMoneyForTest(await input.evaluate(el=>el.closest('tr').cells[2].textContent||'0'));
  await input.fill(String(book));
 }
 const finalExpectedCash=parseMoneyForTest(await page.locator('#modalBody .form-grid strong').first().innerText());
 await page.locator('#monthlyActualCash').fill(String(finalExpectedCash));
 await page.locator('#monthlyCashReason').fill('');
 await page.locator('#monthlyReserve').fill('0');
 await page.locator('#monthlyBuffer').fill('0');
 await page.locator('#monthlyReviewNote').fill('جرد فعلي مطابق لاختبار الإقفال النهائي');
 await page.locator('#monthlyReviewSave').click();
 await action('period-close:'+secondPeriod.id);
 data=await db();const secondSnapshot=data.periodSnapshots.find(x=>x.periodId===secondPeriod.id);
 check(!!secondSnapshot&&data.periods.find(x=>x.id===secondPeriod.id).status==='CLOSED','إقفال الفترة الثانية بعد إعادة الجرد الصحيح');
 check(Number.isFinite(secondSnapshot.metrics.netProfit)&&secondSnapshot.metrics.netProfit>0&&secondSnapshot.cashCapacity>0&&secondSnapshot.distributionCap>0&&secondSnapshot.distributionCap<=secondSnapshot.profitAfterReserve+0.009&&secondSnapshot.distributionCap<=secondSnapshot.cashCapacity+0.009,'فصل الربح المحاسبي والسيولة وحد التوزيع بعد احتساب الديون');
 const partnerOne=(await db()).partners[0],partnerTwo=(await db()).partners[1];const partnerLimitAtClose=Number(secondSnapshot.partnerShares.find(x=>x.partnerId===partnerOne.id)?.maximumAmount||0);check(partnerLimitAtClose>0,'حفظ حد توزيع موجب لكل شريك وفق النسبة المعتمدة');
 // New period contains a newly incurred bill: prior-period payouts must reserve it.
 await tab('periods');await action('period-create');
 await fill({name:'فترة اختبار ديسمبر',startDate:'2026-11-19',endDate:'2026-12-18',openingCash:'',openingCashConfirmed:'no',note:'فترة لاحقة لاختبار الالتزامات'});
 check(await submit(),'إنشاء فترة لاحقة بترحيل الرصيد الختامي');
 await action('period-distribute:'+secondPeriod.id);
 await fill({partnerId:partnerOne.id,amount:String(partnerLimitAtClose+1),paymentMethod:'cash',date:'2026-11-20',note:'تجاوز الحد الفردي المقصود للاختبار'});
 check(!(await submit()),'رفض توزيع يتجاوز حصة الشريك المجمدة 50%');
 await cancel();
 await tab('expenses');await action('add-bill');
 await fill({name:'التزام ديسمبر الاختباري',amount:'100',date:'2026-11-19',due:'2026-12-01',recurring:'no',note:'اختبار حجز السيولة بعد الإقفال'});
 check(await submit(),'إضافة التزام حالي بعد إقفال فترة الأرباح');
 await tab('periods');await action('period-distribute:'+secondPeriod.id);
 await fill({partnerId:partnerOne.id,amount:'21',paymentMethod:'cash',date:'2026-11-20',note:'اختبار سيولة فعلية كافية رغم وجود التزام جديد'});
 check(await submit(),'السماح بتوزيع معتمد عندما تبقى السيولة كافية بعد الالتزام الجديد');
 data=await db();const firstDistribution=data.profitDistributions.find(x=>x.sourcePeriodId===secondPeriod.id&&x.partnerId===partnerOne.id);
 check(!!firstDistribution&&firstDistribution.amount===21&&firstDistribution.sharePercentAtApproval===50&&Math.abs(firstDistribution.partnerLimitAtClose-partnerLimitAtClose)<0.02,'حفظ النسبة وحد الشريك التاريخيين مع حركة التوزيع');
 await action('period-distribute:'+secondPeriod.id);
 await fill({partnerId:partnerTwo.id,amount:'10',paymentMethod:'cash',date:'2026-11-20',note:'توزيع الشريك الثاني ضمن المتبقي'});
 check(await submit(),'تسجيل توزيع الشريك الثاني ضمن المتبقي الإجمالي');
 data=await db();const firstMove=data.partnerMoves.find(x=>x.distributionId===firstDistribution.id);
 await tab('partners');
 await page.locator('#view [data-action="delete:partnerMove:'+firstMove.id+'"]').click();
 data=await db();
 check(!data.profitDistributions.some(x=>x.id===firstDistribution.id)&&!data.partnerMoves.some(x=>x.id===firstMove.id),'حذف حركة التوزيع المرتبطة يحذف قيد التوزيع معها');
 await tab('home');await action('add-cash-movement');await fill({date:'2026-11-21',kind:'in',category:'قبض لاحق يمول صرفًا لاحقًا',amount:'200000',note:'اختبار ترتيب حركة النقد'});check(await submit(),'تسجيل قبض نقدي لاحق داخل الفترة الحالية');
 await tab('expenses');await action('add-expense');await fill({date:'2026-11-22',category:'صيانة',name:'مصروف ممول من القبض اللاحق',amount:'200000',paymentMethod:'cash',note:'صرف ممول بإيراد نقدي مسجل بعد تاريخ التوزيع'});check(await submit(),'تسجيل صرف نقدي ممول بقبض لاحق');
 await tab('periods');await action('period-distribute:'+secondPeriod.id);await fill({partnerId:partnerOne.id,amount:'1',paymentMethod:'cash',date:'2026-11-20',note:'اختبار توزيع رجعي صحيح مع قبض لاحق يمول الصرف'});check(await submit(),'السماح بتوزيع رجعي صحيح عندما يغطي القبض اللاحق الصرف ويحافظ على النقد غير السالب');
 await tab('expenses');await action('add-expense');await fill({date:'2026-11-23',category:'صيانة',name:'مصروف غير ممول يختبر منع العجز النقدي',amount:'200000',paymentMethod:'cash',note:'صرف لاحق لا يقابله قبض مسجل'});check(await submit(),'تسجيل صرف نقدي لاحق غير ممول');
 const distributionCountBeforeBackdated=(await db()).profitDistributions.length;await tab('periods');await action('period-distribute:'+secondPeriod.id);await fill({partnerId:partnerOne.id,amount:'1',paymentMethod:'cash',date:'2026-11-20',note:'اختبار منع توزيع رجعي بعد عجز نقدي لاحق'});check(!(await submit()),'رفض توزيع رجعي يجعل الصندوق سالبًا بعد احتساب القبوض والمصروفات اللاحقة');check((await db()).profitDistributions.length===distributionCountBeforeBackdated,'عدم حفظ توزيع رجعي يؤدي إلى تجاوز الصندوق');await cancel();
 // A closed-period backup is valid; malformed monthly history must not be silently discarded.
 const validBackup=await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('spidernet_accounting_v1'));d.settings.pin='8899';return JSON.stringify(d)});
 await page.evaluate(raw=>window.onNativeBackupLoaded(raw,'monthly-closed-period-backup.json'),validBackup);
 data=await db();
 check(data.periods.some(x=>x.id===firstPeriod.id&&x.status==='CLOSED')&&data.periods.some(x=>x.id===secondPeriod.id&&x.status==='CLOSED'),'استعادة نسخة سليمة تحتوي فترات مغلقة ولقطات إقفال');
 check(data.settings.pin==='8899'&&data.periodSnapshots.length>=2,'حفظ بيانات النسخة المستعادة مع سجل الفترات المغلقة');
 const beforeMalformed=JSON.stringify(data);
 const malformedBackup=await page.evaluate(raw=>{const d=JSON.parse(raw);d.periods='malformed-history';return JSON.stringify(d)},validBackup);
 await page.evaluate(raw=>window.onNativeBackupLoaded(raw,'malformed-monthly-backup.json'),malformedBackup);
 check(JSON.stringify(await db())===beforeMalformed,'رفض نسخة احتياطية ذات سجل فترات تالف دون فقد البيانات الحالية');



 check(pageErrors.length===0,'لا توجد استثناءات JavaScript غير معالجة');
 console.log('SPIDER NET regression checks passed: '+passed.length);for(const p of passed)console.log('PASS: '+p);
}catch(e){console.error('Regression failed after '+passed.length+' checks');console.error(e&&e.stack||e);console.error('Page errors: '+JSON.stringify(pageErrors));try{console.error('Dialogs: '+JSON.stringify(await dialogs()))}catch{}process.exitCode=1}
finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
