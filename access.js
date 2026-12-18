'use strict';
const $ = selector => document.querySelector(selector);
const enc = new TextEncoder();
async function read(name) {
  const response = await fetch((name==='site'?'/':'/how-it-works/')+name+'.bin', {cache:'no-store'});
  if (!response.ok) throw Error('Unavailable');
  return new Uint8Array(await response.arrayBuffer());
}
function decrypt(key, name, bytes) {
  return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(16,28),additionalData:enc.encode(name)},key,bytes.subarray(28));
}
$('#unlock').addEventListener('submit',async event=>{
  event.preventDefault();
  const button = $('#unlock button');
  if(button.disabled) return;
  button.disabled=true;
  $('#message').textContent='Unlocking…';
  try {
    const bytes=await read('site');
    const password=await crypto.subtle.importKey('raw',enc.encode($('#key').value.trim()),'PBKDF2',false,['deriveKey']);
    $('#key').value='';
    const key=await crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:bytes.slice(0,16)},password,{name:'AES-GCM',length:256},false,['decrypt']);
    const html=new TextDecoder().decode(await decrypt(key,'site',bytes));
    openSite(key,JSON.parse(html));
    $('#gate').hidden=true;
  } catch(error) {
    $('#message').textContent=error.name==='OperationError'?'Incorrect password. Try again.':'Unable to open the site. Reload and try again.';
    $('#key').focus();
  } finally {button.disabled=false;}
});
window.addEventListener('pagehide',()=>{ $('#key').value=''; });
window.addEventListener('pageshow',e=>{if(e.persisted) location.reload();});
function start(key) {
  const search=$('#search');
  const topics=[...document.querySelectorAll('.category details')];
  function filter() {
    const q=search.value.trim().toLowerCase().replace(/h-cc/g,'hot cc');
    const words=q.split(/\s+/);
    let count=0;
    for(const item of topics){
      const rows=[...item.querySelectorAll('dl>div')];
      const area=item.querySelector('summary').textContent.toLowerCase();
      let found=0;
      for(const row of rows){
        const text=area+' '+row.textContent.toLowerCase();
        row.hidden=!words.every(w=>text.includes(w));
        if(!row.hidden)found++;
      }
      count+=found;
      item.hidden=!found;
      item.open=!!q && !!found;
    }
    for (const group of document.querySelectorAll('.category')) group.hidden=!group.querySelector('details:not([hidden])');
    $('.map').hidden=$('.meta').hidden=!!q;
    $('#hits').textContent=q?(count?count+(count===1?' matching feature':' matching features'):'No features found. Try a shorter phrase.'):'';
    $('#directory').hidden=!!q && !count;
  }
  search.addEventListener('input',filter);
  function go(hash) {
    if(!/^#topic[0-9]+$/.test(hash))return;
    const item=document.getElementById(hash.slice(1));
    if(!item)return;
    search.value='';
    filter();
    item.open=true;
    item.querySelector('summary').focus({preventScroll:true});
    item.scrollIntoView();
  }
  for(const a of document.querySelectorAll('.branch a')){
    a.onclick=()=>go(a.hash);
    const trigger=document.createElement('button');
    trigger.type='button';
    trigger.textContent=a.querySelector('span').textContent;
    a.querySelector('span').remove();
    trigger.setAttribute('aria-label','Watch '+a.textContent);
    const block=document.createElement('div');
    block.className='topic-row';
    a.replaceWith(block);
    block.append(a,trigger);
    trigger.onclick=()=>document.querySelector(a.hash+' [data-title]').click();
  }
  for(const a of document.querySelectorAll('.back-link'))a.onclick=()=>{search.value='';filter();};
  go(location.hash);
  if(!location.hash) { const title = $("#main h1"); title.tabIndex=-1; title.focus({preventScroll:true}); }
  $(".skip-link").href="#main"; $(".skip-link").textContent="Skip to content";
  const dialog=$('dialog'),video=$('video');
  const full=dialog.querySelector('a');
  full.href='#';
  let url,request=0;
  dialog.addEventListener('close',()=>{
    request++;
    video.pause();
    video.removeAttribute('src');
    video.load();
    if(url) URL.revokeObjectURL(url);
    url=null;
  });
  for(const a of [...document.querySelectorAll('[data-title]'),full]){
    const name=a===full?'demo.mp4':a.getAttribute('href').split('#')[0];
    a.href='#watch';
    a.onclick=async e=>{
      e.preventDefault();
      const token=++request;
      $('#topic').textContent=a.dataset.title||'BaroFlow Mail';
      dialog.querySelector('p').textContent='Loading…';
      full.hidden=name==='demo.mp4';
      if(!dialog.open)dialog.showModal();
      try{
        const data=await decrypt(key,name,await read(name));
        if(token!==request)return;
        if(url)URL.revokeObjectURL(url);
        url=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));
        video.src=url;
        dialog.querySelector('p').textContent=a.dataset.note||'Studio Mail sample inbox · AI narration';
        video.play().catch(()=>{});
      }catch{if(token===request)dialog.querySelector('p').textContent='Video unavailable. Close and try again.';}
    };
  }
  $('a[href="#transcript"]').onclick=()=>{$('#transcript').open=true;};
const map = document.querySelector('.map');
const svg = map.querySelector('svg');
function draw() {
  const frame = svg.getBoundingClientRect();
  svg.replaceChildren();
  if (!frame.width) return;
  function point(el, frac) {
    const box = el.getBoundingClientRect();
    return [box.left - frame.left + frac * box.width, box.top - frame.top + box.height / 2];
  }
  function connect([x,y], [u,v]) {
    const mid = (x + u) / 2;
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', 'M '+x+' '+y+' C '+mid+' '+y+' '+mid+' '+v+' '+u+' '+v);
    svg.append(path);
  }
  const narrow = matchMedia('(max-width:1000px)').matches;
  map.querySelectorAll('.branch').forEach((branch,i) => {
    const side = Number(!narrow && i < 3);
    const title = branch.querySelector('h2');
    if (!narrow) connect(point(map.querySelector('.hub'),1-side),point(title,side));
    branch.querySelectorAll('.topic-row').forEach(link => connect(point(title,1-side),point(link,side)));
  });
}
const observer=new ResizeObserver(draw);observer.observe(map);return ()=>{observer.disconnect();if(url)URL.revokeObjectURL(url);};
}
function openSite(key,pages) {
  const path=()=>location.pathname.replace(/index\.html$/,'');
  let current='',cleanup;
  function show(){
    const page=pages[path()];
    if(!page)return location.replace('/');
    if(current!==path()){
      cleanup?.();
      cleanup=null;
      current=path();
      const doc=new DOMParser().parseFromString(page.body,'text/html');
      $('#content').replaceChildren(...doc.body.children);
      document.title=page.title;
      document.body.classList.toggle('document-page',page.doc);
      const lock=document.createElement('button');
      lock.textContent='Lock site';
      lock.onclick=()=>location.reload();
      $('.navigation nav').append(lock);
      if($('.map'))cleanup=start(key);
      if($('#screenshot-viewer'))screenshots();
    }
    const target=document.getElementById(location.hash.slice(1));
    if(target)target.scrollIntoView();
    else window.scrollTo(0,0);
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a');
    if(!link||event.defaultPrevented||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||link.target)return;
    const url=new URL(link.href);
    if(url.origin!==location.origin||!Object.hasOwn(pages,url.pathname)||url.pathname===location.pathname)return;
    event.preventDefault();
    history.pushState(null,'',url);
    show();
  });
  window.onpopstate=show;
  show();
}

function screenshots(){
const viewer = document.querySelector('#screenshot-viewer');
if (viewer && typeof viewer.showModal === 'function') {
  const title = viewer.querySelector('h2');
  const image = viewer.querySelector('img');
  const original = viewer.querySelector('a');
  let opener;

  document.querySelectorAll('a[data-shot]').forEach(link => {
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      title.textContent = link.dataset.shot;
      image.alt = link.querySelector('img').alt;
      image.src = link.href;
      original.href = link.href;
      viewer.showModal();
    });
  });

  viewer.addEventListener('close', () => opener?.focus({ preventScroll: true }));
}

}
