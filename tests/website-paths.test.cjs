'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..');
const base='https://example.invalid/lager/';
const pages=['archiv.html','ausholzen.html','baustellen.html','benutzer.html','datenschutz.html','hilfe.html','home.html','index.html','kabel-report.html','logs.html','meine-uebersicht.html','profil.html','stangenlager.html','strommast-game.html'];
function read(name){return fs.readFileSync(path.join(root,name),'utf8');}
function check(ref,from){
  if(!ref||ref.startsWith('#'))return;
  const url=new URL(ref,new URL(from,base));
  if(url.origin!==new URL(base).origin)return;
  assert.ok(url.pathname.startsWith('/lager/'),from+': reference escapes GitHub Pages project: '+ref);
  const rel=decodeURIComponent(url.pathname.slice('/lager/'.length))||'index.html';
  const file=path.join(root,rel);
  assert.ok(fs.existsSync(file)&&fs.statSync(file).isFile(),from+': missing '+ref);
}
test('all existing page URLs and local HTML asset paths remain valid',()=>{
  for(const page of pages){
    const dom=new JSDOM(read(page));
    try{
      for(const node of dom.window.document.querySelectorAll('[src],[href]')){
        for(const attr of ['src','href'])if(node.hasAttribute(attr))check(node.getAttribute(attr),page);
      }
    }finally{dom.window.close();}
  }
});
test('home dynamic image and news paths are valid',()=>{
  const source=read('home.html');
  for(const key of ['HOME_INFOS_URL','HOME_LOGO_DEFAULT','HOME_LOGO_CHRISTMAS']){
    const match=source.match(new RegExp('const '+key+'\\s*=\\s*"([^"]+)"'));
    assert.ok(match,key+' not found');
    check(match[1],'home.html');
  }
});
test('manifest and push worker retain their public root paths',()=>{
  const manifest=JSON.parse(read('site.webmanifest'));
  check(manifest.start_url,'site.webmanifest');
  for(const icon of manifest.icons)check(icon.src,'site.webmanifest');
  check('firebase-messaging-sw.js','profil.html');
  const push=read('gemeinsam/push-benachrichtigungen.js');
  assert.ok(push.includes("new URL('firebase-messaging-sw.js',location.href)"));
  assert.ok(push.includes("new URL('./',location.href).pathname"));
});
