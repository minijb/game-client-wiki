const one=(q)=>document.querySelector(q)
const dialog=one('#search'), query=one('.query input'), results=one('#results')
let data,filter=''
const theme=document.documentElement
one('#theme').onclick=()=>{
  theme.dataset.theme=theme.dataset.theme==='dark'?'light':'dark'
  try{localStorage.setItem('wiki-theme',theme.dataset.theme)}catch{}
}
one('#menu').onclick=e=>e.currentTarget.setAttribute('aria-expanded',one('#nav').classList.toggle('visible'))
function show(){
  if(!data)return
  const tokens=query.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
  let hits=[]
  for (const d of data){
    if(filter && ![d.domain,...d.tags].includes(filter)) continue
    const fields=[d.title,d.aliases.join(' '),[d.domain,d.status,d.section,...d.tags].join(' '),d.body].map(v=>v.toLowerCase())
    const match=tokens.map(token=>fields.findIndex(field=>field.includes(token)))
    if(match.includes(-1)) continue
    hits.push({d,score:match.reduce((sum,i)=>sum+[12,8,6,1][i],0)})
  }
  hits.sort((a,b)=>b.score-a.score)
  results.replaceChildren()
  const label=document.createElement('div')
  label.textContent=hits.length?(tokens.length?'找到 '+hits.length+' 篇':'最近更新'):'没有匹配的内容，试试更短的关键词'
  results.append(label)
  for (const {d} of hits){
    const a=document.createElement('a'),b=document.createElement('b'),excerpt=document.createElement('span')
    a.href=d.href;b.textContent=d.title
    const start=Math.max(0,d.body.toLowerCase().indexOf(tokens[0]||'')-18)
    excerpt.textContent=d.section+' · '+(start?'…':'')+d.body.slice(start,start+92)
    a.append(b,excerpt);results.append(a)
  }
}
async function search(value=''){
  filter=value;query.value=value;dialog.showModal();query.focus();query.select()
  if(!data){
    results.textContent='正在加载索引…'
    try{
      const r=await fetch('search.json?v='+document.body.dataset.version)
      if(!r.ok)throw Error()
      data=await r.json()
    }catch{results.textContent='索引加载失败，请通过网站或本地预览服务打开。';return}
  }
  show()
}
query.oninput=()=>{filter='';show()}
one('.query button').onclick=()=>dialog.close()
dialog.onclick=e=>{if(e.target===dialog)dialog.close()}
document.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey)){e.preventDefault();search()}
  if(!dialog.open||e.isComposing)return
  if(e.key==='Enter'&&e.target===query)results.querySelector('a')?.click()
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    const list=[query,...results.querySelectorAll('a')],i=list.indexOf(document.activeElement)
    e.preventDefault();list[(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus()
  }
})
document.querySelectorAll('[data-filter],[data-search]').forEach(btn=>btn.onclick=()=>search(btn.dataset.filter))
document.querySelectorAll('[data-zoom]').forEach(btn=>{
  btn.hidden=false
  btn.onclick=()=>{
    const figure=btn.closest('figure'), chart=figure.querySelector('.chart')
    const viewer=document.createElement('dialog')
    viewer.className='diagram-view'
    viewer.setAttribute('aria-label','放大图表')
    viewer.innerHTML='<div class="viewer-bar"><span>放大查看</span><button type="button">关闭</button></div>'
    const left=chart.scrollLeft
    figure.style.minHeight=figure.offsetHeight+'px'
    viewer.append(chart)
    document.body.append(viewer)
    viewer.querySelector('button').onclick=()=>viewer.close()
    viewer.onclick=e=>{if(e.target===viewer)viewer.close()}
    viewer.onclose=()=>{
      figure.append(chart)
      figure.style.minHeight=''
      chart.scrollLeft=left
      chart.scrollTop=0
      viewer.remove()
    }
    viewer.showModal()
    chart.scrollTop=0
    chart.scrollLeft=0
  }
})
document.querySelectorAll('[data-copy]').forEach(btn=>btn.onclick=async()=>{
  const box=btn.closest('.snippet'),label=btn.querySelector('span')
  const lines=Array.from(box.querySelectorAll('[data-line]'),line=>line.textContent)
  try{await navigator.clipboard.writeText(lines.length?lines.join('\n'):box.querySelector('pre').textContent);label.textContent='已复制'}
  catch{label.textContent='请手动复制'}
  setTimeout(()=>label.textContent='复制',1600)
})
const toc=Array.from(document.querySelectorAll('.outline a[href^="#"]'))
if(toc.length){
  const active=()=>{
    const cur=toc.filter(a=>document.getElementById(decodeURIComponent(a.hash.slice(1)))?.getBoundingClientRect().top<=128).at(-1)
    for(const a of toc)a.classList.toggle('current',a===cur)
  }
  document.addEventListener('scroll',active,{passive:true});active()
}
