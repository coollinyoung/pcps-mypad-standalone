// ACT-03 用正式範本及產碼程式，從瀏覽器畫面解碼，無須登入真實教室。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSync} from 'esbuild';
import {webkit,chromium} from 'playwright';
import jsQR from 'jsqr';

const web='src/web/';
const read=name=>readFileSync(web+name,'utf8');
const activity={id:'b'.repeat(64),title:'今天的新發現',revision:1,settingsRevision:1,participants:0,terms:[],myWords:[],myRevision:0,open:true};
const url='https://demo.example.org/class?board='+'a'.repeat(64);
const expected=url+'&wordcloud='+activity.id;
const bundle=buildSync({entryPoints:[web+'word-cloud-client.js'],bundle:true,globalName:'cloudClient',format:'iife',write:false}).outputFiles[0].text;
async function decode(page,image) {
  const {pixels,w,h}=await page.evaluate(async data=>{
    const img=new Image();
    img.src='data:image/png;base64,'+data;
    await img.decode();
    const c=document.createElement('canvas'),w=c.width=img.width,h=c.height=img.height;
    const ctx=c.getContext('2d');
    ctx.drawImage(img,0,0);
    const bytes=ctx.getImageData(0,0,w,h).data;
    let raw='';
    for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768));
    return {pixels:btoa(raw),w,h};
  },image.toString('base64'));
  const result=jsQR(new Uint8ClampedArray(Buffer.from(pixels,'base64')),w,h);
  assert.equal(result?.data,expected,'掃碼須進入原看板的同一個文字雲活動 '+w+'×'+h);
  return [w,h];
}

test('ACT-03 文字雲 QR 碼在投影、縮放及手機轉向後完整可掃，下載仍為原解析度',{timeout:90000},async t=>{
  const chrome=process.env.CLOUD_QR_BROWSER==='chrome';
  const browser=await (chrome?chromium.launch({channel:'chrome'}):webkit.launch());
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:Number(process.env.CLOUD_QR_SCALE||1)});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>route.abort());
  await page.setContent(read('Index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,''));
  await page.addStyleTag({content:read('styles.css')});
  await page.addScriptTag({content:bundle});
  await page.evaluate(({activity,url})=>{
    const board={role:'teacher',joinCode:'123456',wordClouds:[activity]};
    const context=()=>({board,token:'teacher',identity:{sub:'teacher'}});
    const store={get(){},set(){},remove(){}};
    const api=async name=>name==='getShareInfo'?{url}:activity;
    window.cloudClient.setupWordCloud({context,api,store,id:()=>activity.id,refresh(){},handle(){}}).sync();
    document.getElementById('wordCloudButton').click();
  },{activity,url});
  await page.locator('#cloudQRButton').click();
  await page.locator('#cloudQRCanvas').waitFor();
  for(const [width,height] of [[1280,720],[1920,1080],[1024,600],[768,1024],[375,667],[667,375],[320,568],[568,320],[844,390],[390,844],[800,450],[1280,720]]) {
    await page.setViewportSize({width,height});
    if(width===1024||width===844)await page.locator('#cloudProject').click();
    if(width===390)await page.locator('#cloudQRButton').click();
    await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok())))));
    const {qr,card,body,info,full,overflow}=await page.evaluate(()=>{
      const rect=sel=>document.querySelector(sel).getBoundingClientRect().toJSON();
      const area=document.querySelector('.cloud-body'),c=document.getElementById('cloudQRCanvas');
      return {qr:rect('#cloudQRCanvas'),card:rect('#cloudQRPane'),body:rect('.cloud-body'),info:rect('#cloudQRPane > div'),full:[c.width,c.height],overflow:area.scrollWidth-area.clientWidth};
    });
    const folder=process.env.CLOUD_QR_PROOF;
    if(folder)await page.screenshot({path:folder+'/'+width+'x'+height+'.png'});
    const label=JSON.stringify({width,height,qr,info,body,overflow});
    assert.deepEqual(full,[800,800]);
    assert(Math.abs(qr.width-qr.height)<1 && qr.width>=140,label);
    assert(qr.left>=Math.max(body.left,card.left)-1&&qr.right<=Math.min(body.right,card.right)+1&&overflow<=1,label);
    assert(qr.top>=body.top-1&&qr.bottom<=body.bottom+1&&qr.bottom<=height+1&&qr.top>=0,label);
    assert(qr.bottom<=info.top+1||qr.right<=info.left+1,label);
    const clip={x:Math.floor(qr.x),y:Math.floor(qr.y),width:Math.ceil(qr.width),height:Math.ceil(qr.height)};
    await decode(page,await page.screenshot({clip}));
  }
  const download=page.waitForEvent('download');
  await page.locator('#cloudDownloadQR').click();
  const file=await download;
  assert.deepEqual(await decode(page,readFileSync(await file.path())),[1000,1160]);
  assert.deepEqual(errors,[]);
});
