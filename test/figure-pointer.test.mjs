import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from 'playwright';
import * as core from '../src/web/core.js';

const dir = fileURLToPath(new URL('../src/web/', import.meta.url));
for (const engine of [chromium, webkit]) {
 test('INK-03 / COL-05 九工具紫色指標、移動切換及圖形尖端定位 ' + engine.name(), async ctx => {
 const browser = await engine.launch(engine === chromium ? {channel:'chrome'} : {});
 ctx.after(() => browser.close());
 const t={sub:'teacher',name:'模擬教師'},a={sub:'guest',name:'隔離成員'},now=new Date().toISOString(),board=core.createBoard(t,now)
 core.joinBoard(board,a,now)
 const toggle=(enabled,baseRevision)=>core.setBoardSetting(board,t,{key:'sketchBoard',enabled,baseRevision,operationId:'setwhiteboard-view-'+baseRevision})
 toggle(true,1)
 core.saveWallInk(board,t,{sketchAction:'create',operationId:'mock-isolated-post-1',sectionId:'share',title:'白板測試',height:750,mode:'class',marks:[],settingRevision:2})
 const errors=[]
 async function make(user,width,height,wallOnly){
  const page=await browser.newPage({viewport:{width,height},hasTouch:true})
  page.setDefaultTimeout(12000)
  page.on('pageerror',e=>{errors.push(e.message);console.log('pageerror',e.message)})
  await page.route('**/*',route=>{
   const name=new URL(route.request().url()).pathname.slice(1)
   if(!name)return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta name="viewport" content="width=device-width"><button id="menuButton"></button><div id="board"></div>'})
   if(/^[\w-]+\.js$/.test(name)&&fs.existsSync(dir+'/'+name))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(dir+'/'+name)})
   return route.abort()
  })
  await page.exposeFunction('save',op=>core.saveWallInk(board,user,op))
  await page.exposeFunction('readBoard',()=>core.publicBoard(board,user))
  await page.goto('http://127.0.0.1/')
  await page.evaluate(async()=>{
   const {setupWallInk}=await import('./wall-ink-client.js')
   const context={key:'test',valid:true,token:'test',board:await readBoard()}
   const wall=setupWallInk((n,t,op)=>save(op),()=>context,()=>{})
   window.syncBoard=async()=>{context.board=await readBoard();wall.update()}
   wall.update()
   document.getElementById('board').append(wall.sketchCard(context.board.posts.find(p=>p.sketch)))
  })
  if(wallOnly)return page
  await page.click('.sketchCard')
  await page.waitForSelector('#sketchTools:visible')
  return page
 }

 const cursor = loc => loc.evaluate(el => getComputedStyle(el).cursor);
 async function check(loc) {
  const value = await cursor(loc);
  assert.match(value, / 2 2,\s*default$/);
  const image = value.match(/url\(["']?([^"')]+)/)[1];
  const svg = decodeURIComponent(image.split(',')[1]);
  assert.match(svg, /M2 2 L/);
  assert.match(svg, /fill="#7c3aed"/);
  const size = await loc.evaluate(async (_, url) => {
   const img = new Image();
   img.src = url;
   await img.decode();
   return [img.naturalWidth, img.naturalHeight];
  }, image);
  assert.deepEqual(size, [32,32]);
 }
 const wall = await make(t,1366,768,true);
 await wall.click('#wallInkButton');
 const layer = wall.locator('#wallInkLayer');
 const ink = layer.locator('#ink');
 // 初次開啟即為畫筆，切換八種非圖形工具後也須維持同一個熱點。
 const tools = ['pen','hi','step','line','arrow','stamp','eraser','box'];
 await check(ink);
 for (const tool of tools) {
  await layer.locator('#choices [data-tool='+tool+']').click();
  await check(ink);
 }
 await layer.locator('#choices [data-tool=hand]').click();
 assert.equal(await cursor(ink),'grab');
 // 牆面移動模式把事件交給下方看板，不能攔截滑動與點擊。
 assert.equal(await ink.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
 await layer.locator('[data-tool=figure]').click();
 await layer.locator('[data-figure=rectangle]').first().click();
 await check(ink);
 await wall.mouse.move(225,156);
 await wall.mouse.down();
 await wall.mouse.move(405,270,{steps:3});
 await wall.mouse.up();
 await wall.mouse.click(524,214);
 for(let n=0;n<120 && board.wallInk?.marks.length!==2;n++)await wall.waitForTimeout(50);
 assert.equal(board.wallInk.marks.length,2);
 const boxes = await layer.locator('path[data-figure=rectangle]').evaluateAll(paths=>
  paths.map(el => el.getBoundingClientRect().toJSON()));
 const near = (a,b) => assert(Math.abs(a-b)<.1, a+' vs '+b);
 near(boxes[0].x,225);
 near(boxes[0].y,156);
 near(boxes[0].right,405);
 near(boxes[0].bottom,270);
 const center = m => m.points[0].map((v,i)=>(v+m.points[1][i])/2);
 near(boxes[1].x+boxes[1].width/2,524);
 near(boxes[1].y+boxes[1].height/2,214);
 await layer.locator('[data-tool=pen]').click();
 await check(ink);
 await layer.locator('#done').click();
 assert.equal(await ink.evaluate(el=>el.style.cursor),'');

 const page = await make(a,1366,768);
 const surface = page.locator('#sketchSurface');
 await check(surface);
 for (const tool of tools) {
  await page.click('#sketchTools [data-kind='+tool+']');
  await check(surface);
  await page.click('#sketchHand');
  assert.equal(await cursor(surface),'grab');
  await page.click('#sketchHand');
  await check(surface);
 }
 await page.click('#sketchTools [data-kind=figure]');
 await page.click('#sketchDialog button[data-figure=pencil]');
 await check(surface);
 await page.click('#sketchHand');
 assert.equal(await cursor(surface),'grab');
 const drag = async (x,y) => {
  await page.mouse.move(x,y);
  await page.mouse.down();
  if(await page.locator('#sketchHand').getAttribute('aria-pressed')==='true')
   assert.equal(await cursor(surface),'grabbing');
  else await check(surface);
  await page.mouse.move(x+70,y+45,{steps:4});
  await page.mouse.up();
 };
 const rect = await surface.boundingBox();
 const x=Math.round(rect.x+rect.width/2), y=Math.round(rect.y+rect.height/2);
 const view = await surface.getAttribute('viewBox');
 await drag(x,y);
 assert.notEqual(await surface.getAttribute('viewBox'),view);
 await page.click('#sketchHand');
 await check(surface);
 for(const zoom of [10,100,600]){
  await page.locator('#sketchViewZoom').evaluate((el,z)=>{
   el.value=z;
   el.dispatchEvent(new Event('input'));
  },String(zoom));
  await check(surface);
  const expected = await surface.evaluate((el,[x,y])=>{
   const p = new DOMPoint(x,y).matrixTransform(el.getScreenCTM().inverse());
   return [p.x,p.y];
  },[x,y]);
  for (const single of [true,false]){
   const list = () => board.posts[0].sketch.marks;
   const before=list().length;
   if(single) await page.mouse.click(x,y);
   else await drag(x,y);
   await page.waitForSelector('#sketchSave:enabled');
   assert.equal(list().length,before+1);
   const mark=list().at(-1);
   assert.equal(mark.figure,'pencil');
   const point=single?center(mark):mark.points[0];
   expected.forEach((v,i)=>assert(Math.abs(point[i]-v)<0.06,zoom+'% '+point+' vs '+expected));
  }
 }
 toggle(false,2);
 await page.evaluate(()=>syncBoard());
 assert.equal(await cursor(surface),'grab');
 assert.deepEqual(errors,[]);
 });
}
