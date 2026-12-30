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
    excerpt.textContent=(d.series||d.section)+' · '+(start?'…':'')+d.body.slice(start,start+92)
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

// Only stable lesson IDs go into local storage. URLs always come from the current build.
for(const root of document.querySelectorAll('[data-course]')){
  const key='wiki-course:v1:'+root.dataset.course
  const ids=root.dataset.chapters.split(' ')
  const here=root.dataset.lesson
  const toggle=root.querySelector('[data-complete]')
  const reset=root.querySelector('[data-reset]')
  const resume=root.querySelector('[data-resume]')
  let state={},ready=false,timer,available=true,dirty=false
  function unavailable(){
    available=false
    const msg=document.createElement('small')
    msg.className='storage-error'
    msg.textContent='当前浏览器无法保存进度，仍可正常阅读。'
    root.querySelector('.paper, .course-meter')?.prepend(msg)
  }
  function readState(){
    if(available){
      try{state=JSON.parse(localStorage.getItem(key)||'{}')}
      catch(error){state={};if(!(error instanceof SyntaxError))unavailable()}
    }
    if(!state||typeof state!=='object'||Array.isArray(state))state={}
    if(!Array.isArray(state.done))state.done=[]
    if(!state.scroll||typeof state.scroll!=='object'||Array.isArray(state.scroll))state.scroll={}
  }
  function writeState(){
    if(available)try{localStorage.setItem(key,JSON.stringify(state))}catch{unavailable()}
  }
  function render(){
    const done=ids.filter(id=>state.done.includes(id))
    const pct=Math.round(100*done.length/ids.length)
    for(const bar of root.querySelectorAll('progress'))bar.value=done.length
    for(const el of root.querySelectorAll('[data-progress]'))el.textContent=done.length+' / '+ids.length+' 章 · '+pct+'%'
    for(const el of root.querySelectorAll('[data-marker]')){
      const id=el.dataset.marker, ok=done.includes(id)
      el.textContent=ok?'✓':ids.indexOf(id)+1
      el.classList.toggle('finished',ok)
      el.setAttribute('aria-label',ok?'已完成':'第 '+el.textContent+' 章')
    }
    if(resume){
      const current=ids.indexOf(state.last)
      let next=ids.findIndex((id,i)=>i>current&&!done.includes(id))
      if(next<0)next=ids.findIndex(id=>!done.includes(id))
      const index=current>=0&&!done.includes(state.last)?current:next>=0?next:Math.max(0,current)
      resume.href=resume.dataset.paths.split(' ')[index]
      resume.textContent=next<0?'复习课程':current>=0||done.length?'继续学习':'开始学习'
    }
    if(toggle){
      const complete=done.includes(here)
      toggle.textContent=complete?'已完成 · 取消完成':'标记本章已完成'
      toggle.setAttribute('aria-pressed',String(complete))
    }
    if(reset)reset.disabled=!available||!(state.last||done.length)
  }
  readState()
  render()
  if(reset)reset.onclick=()=>{
    if(!confirm('清除本系列的完成记录和阅读位置？'))return
    try{localStorage.removeItem(key)}catch{unavailable()}
    state={done:[],scroll:{}}
    render()
  }
  addEventListener('storage',e=>{
    if(e.key===key||e.key===null){clearTimeout(timer);dirty=false;readState();render()}
  })
  addEventListener('pageshow',e=>{if(e.persisted){readState();render()}})
  if(!here)continue
  const save=()=>{
    if(!ready||!dirty)return
    dirty=false
    readState()
    state.last=here
    state.scroll[here]=Math.round(scrollY)
    writeState()
  }
  toggle.onclick=()=>{
    readState()
    state.done=state.done.includes(here)?state.done.filter(id=>id!==here):[...state.done,here]
    state.last=here
    writeState()
    render()
  }
  function restore(){
    const y=state.scroll[here]
    if(!location.hash&&Number.isFinite(y)&&y>0&&scrollY===0)scrollTo(0,y)
    ready=true
    dirty=true
    save()
  }
  if(document.readyState==='complete')restore()
  else addEventListener('load',restore,{once:true})
  addEventListener('scroll',()=>{
    if(!ready)return
    dirty=true
    clearTimeout(timer)
    timer=setTimeout(save,180)
  },{passive:true})
  addEventListener('pagehide',()=>{clearTimeout(timer);save()})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)save()})
}

// A single move. Time is simulated in integer milliseconds, independent of playback speed.
;(() => {
  const cases = {
    base: [30, 45, 20, 20],
    slow: [30, 45, 20, 40],
    late: [30, 45, 60, 20],
    zero: [0, 0, 0, 20]
  }
  function mount(container) {
    const doc = container.ownerDocument
    const win = doc.defaultView
    const root = doc.createElement('div')
    root.className = 'gw-move'
    root.innerHTML = `
      <div class="gm-top"><strong>右移一格 · 关闭预测</strong>
        <select aria-label="网络与显示条件">
          <option value="base">默认条件</option>
          <option value="slow">仅 B 每 40 ms 刷新</option>
          <option value="late">仅 S → B 延迟改为 60 ms</option>
          <option value="zero">三条链路延迟均为 0</option>
        </select>
      </div>
      <div class="gm-legs"></div>
      <div class="gm-worlds"></div>
      <svg class="gm-line" role="img"></svg>
      <div class="gm-controls">
        <button type="button" data-play>播放</button>
        <button type="button" data-restart>重播</button>
        <input type="range" min="0" max="100" step="1" value="55" aria-label="模拟时间，毫秒">
        <span class="gm-time"></span>
      </div>
      <div class="gm-status" role="status"></div>`
    container.append(root)
    const get = selector => root.querySelector(selector)
    const select = get('select'), slider = get('input'), play = get('[data-play]')
    const graph = get('svg'), status = get('.gm-status')
    const sides = ['客户端 A', '服务器 S', '客户端 B'].map((title, i) => {
      const box = doc.createElement('div')
      box.innerHTML = `<b>${title}</b><div class="gm-board" aria-hidden="true"><i></i></div>
        <div>${i === 1 ? '权威' : '记录'} <b></b></div>` + (i === 1 ? '' : '<div>画面 <b></b></div>')
      get('.gm-worlds').append(box)
      return box
    })
    let time = 55, animation = 0, start, a, b, drawA, drawB, up
    function setup() {
      const [toServer, toA, toB, period] = cases[select.value]
      up = toServer
      a = up + toA
      b = up + toB
      // Receive first, then sample, including at time zero.
      drawA = Math.ceil(a / 20) * 20
      drawB = Math.ceil(b / period) * period
      get('.gm-legs').innerHTML = `<span>A → S　${up} ms</span><span>S → A　${toA} ms</span><span>S → B　${toB} ms</span>`
      graph.setAttribute('aria-label', `0 毫秒 A 发出请求，${up} 毫秒 S 执行。A 在 ${a} 毫秒收到、${drawA} 毫秒显示。B 在 ${b} 毫秒收到、${drawB} 毫秒显示。`)
      render()
    }
    function draw() {
      const width = Math.floor(graph.getBoundingClientRect().width)
      if (!width) return
      const x = ms => 27 + ms * (width - 47) / 100
      const yA = 30, yS = 114, yB = 198
      const text = (px, py, label, align = 'middle') =>
        `<text x="${px}" y="${py}" text-anchor="${align}">${label}</text>`
      const circle = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"/>`
      function message(t0, y0, t1, y1, color) {
        if (t0 === t1) return ''
        const p = Math.max(0, Math.min((time - t0) / (t1 - t0), 1))
        const dx = x(t1) - x(t0), dy = y1 - y0
        const dotX = x(t0) + dx * p, dotY = y0 + dy * p
        const angle = Math.atan2(dy, dx) * 180 / Math.PI
        return `<g stroke="${color}" fill="none" stroke-width="2">
          <path d="M${x(t0)} ${y0}L${x(t1)} ${y1}" stroke-dasharray="4 4" opacity=".55"/>
          <path d="M${x(t0)} ${y0}L${dotX} ${dotY}"/>
          <path transform="translate(${x(t1)} ${y1}) rotate(${angle})" d="M-13 -4L-5 0L-13 4"/>
          </g>` + (p > 0 && p < 1 ? circle(dotX, dotY, 4.5, color) : '')
      }
      function receive(y, at, show) {
        const done = time >= show
        const label = at === 0 ? text(x(0)+10, y+21, '收到并显示 0', 'start') :
          (at >= 85 ? text(x(at)-12, y+17, '收到 '+at, 'end') :
            text(x(at)+(y===yB ? 8 : 0), y-12, '收到 '+at, y===yB ? 'start' : 'middle')) +
          text(x(show), y+(show===100 ? 34 : 23), '显示 '+show, show>=85 ? 'end' : 'middle')
        return label + circle(x(at), y, 3.5, time>=at ? 'var(--gm-result)' : 'currentColor') +
          `<path d="M${x(show)} ${y-5}l5 5 -5 5 -5 -5Z" stroke="currentColor" fill="${done ? 'var(--gm-result)' : 'var(--gm-bg)'}"/>`
      }
      let grid = text(9, 254, 'ms')
      for (let t=0; t<=100; t+=20) {
        grid += `<path d="M${x(t)} 25V235" stroke="currentColor" opacity=".14" stroke-dasharray="2 4"/>`
          + text(x(t), 254, t)
      }
      for (const [y, title] of [[yA,'A'],[yS,'S'],[yB,'B']]) {
        grid += text(10, y+4, title) + `<path d="M${x(0)} ${y}H${x(100)}" stroke="currentColor" opacity=".25"/>`
      }
      graph.innerHTML = grid + `<path d="M${x(time)} 23V236" stroke="currentColor" opacity=".58" stroke-dasharray="4 3"/>`
        + message(0,yA,up,yS,'var(--gm-input)') + message(up,yS,a,yA,'var(--gm-result)')
        + message(up,yS,b,yB,'var(--gm-result)') + text(x(0),yA-12,'发出 #1','start')
        + circle(x(0),yA,4,'var(--gm-input)') + circle(x(up),yS,4,'var(--gm-result)')
        + text(x(up)+(up ? -8 : 10),yS+20,'执行 '+up,up ? 'end' : 'start')
        + receive(yA,a,drawA) + receive(yB,b,drawB)
    }
    function render() {
      slider.value = time
      get('.gm-time').textContent = time + ' ms'
      const values = [[time>=a,time>=drawA],[time>=up],[time>=b,time>=drawB]]
      sides.forEach((side,i) => {
        side.querySelectorAll(':scope > div > b').forEach((el,j) => el.textContent = Number(values[i][j]))
        side.dataset.moved = String(values[i].at(-1))
      })
      const note = time < up ? '移动请求正在发往服务器' :
        time >= drawA && time >= drawB ? '两端都已显示新位置' :
        time >= drawA ? 'A 已看到移动，B 的画面还没变' :
        time >= drawB ? 'B 已看到移动，A 的画面还没变' :
        time >= a || time >= b ? (time >= a && time >= b ? '两端' : time >= b ? 'B' : 'A') +
          '已收到快照，等待下一次画面采样' : '服务器已移动角色，两份快照正在路上'
      if (note !== status.textContent) status.textContent = note
      draw()
    }
    function pause() {
      win.cancelAnimationFrame(animation)
      animation = 0
      play.textContent = '播放'
    }
    function advance(now) {
      if (!root.isConnected) return pause()
      const next = Math.min(100, Math.floor((now-start)/65))
      if (time !== next) { time = next; render() }
      if (time === 100) pause()
      else animation = win.requestAnimationFrame(advance)
    }
    function resume(from) {
      pause()
      start = win.performance.now() - from*65
      play.textContent = '暂停'
      advance(win.performance.now())
    }
    play.onclick = () => animation ? pause() : resume(time === 100 ? 0 : time)
    get('[data-restart]').onclick = () => resume(0)
    slider.oninput = () => { pause(); time = slider.valueAsNumber; render() }
    select.onchange = () => { pause(); setup() }
    setup()
    new win.ResizeObserver(draw).observe(graph)
  }
  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="first-move"]').forEach(mount)
})()

// Both attacks have range 1 and deal 1 damage. Only traversal and commit timing vary.
;(() => {
  function duel(bHp, bFirst, batch) {
    const hp = [1,bHp], pending = [0,0], steps = []
    let hits = 0
    function record(title, detail) {
      steps.push({title, detail, hp: [...hp], pending: [...pending]})
    }
    record('步初','相距 1 格')
    for (const i of (bFirst ? [1,0] : [0,1])) {
      const j = 1-i
      const canHit = hp[i]>0 && hp[j]>0
      if (canHit) {
        hits++
        if (batch) pending[j]++
        else hp[j]--
      }
      record(i === 0 ? 'A 攻击 B' : 'B 攻击 A',
        !canHit ? '已失去资格' : batch ? '暂记伤害' : '命中并扣血')
    }
    for (const i of [0,1]) {
      hp[i] -= pending[i]
      pending[i] = 0
    }
    record('步末',batch ? '统一扣血' : '结算完成')
    return {steps,hits,hp}
  }
  function mount(container) {
    const root = container.ownerDocument.createElement('div')
    root.className = 'gw-duel'
    root.innerHTML = `
      <div class="gd-options">
        <strong>同一步内互相攻击</strong>
        <select aria-label="伤害生效时间">
          <option value="immediate">立即扣血</option>
          <option value="batch">统一扣血</option>
        </select>
      </div>
      <div class="gd-options">
        <label><input type="checkbox" data-first>先处理 B</label>
        <label><input type="checkbox" data-hp>B 初始 2 点生命</label>
      </div>
      <div class="gd-rows"></div>
      <div role="status"></div>`
    container.append(root)
    const get = selector => root.querySelector(selector)
    function render() {
      const max = [1, get('[data-hp]').checked ? 2 : 1]
      const result = duel(max[1], get('[data-first]').checked, get('select').value==='batch')
      function player(step,i) {
        const points = step.hp[i], loss = step.pending[i]
        const bars = Array.from({length:max[i]},(_,k) => k<points ? '<i></i>' : '<i class="gd-empty"></i>').join('')
        return `<div><b>${i===0?'A':'B'} · ${points} HP</b>
          <div class="gd-bars" aria-hidden="true">${bars}</div>
          <span>${loss ? '待扣 '+loss : points ? '存活' : '已死亡'}</span></div>`
      }
      get('.gd-rows').innerHTML = result.steps.map(step =>
        `<div class="gd-step">${player(step,0)}<div><b>${step.title}</b><br>${step.detail}</div>${player(step,1)}</div>`
      ).join('')
      const [a,b] = result.hp
      get('[role=status]').textContent = `${a?'A 存活':b?'B 存活':'双方死亡'} · 命中 ${result.hits} 次 · 剩余生命 (${a}, ${b})`
    }
    root.addEventListener('change',render)
    render()
  }
  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="same-tick"]').forEach(mount)
})()

// A value copy at the end of tick 2 is the only coherent replay origin.
;(() => {
  function mount(host) {
    const doc=host.ownerDocument
    const el=doc.createElement("div")
    el.className="arena-rewind"
    el.innerHTML=`
      <div class="ar-head"><strong>第三步，刀落下了吗？</strong><span>每步 20 ms</span></div>
      <div class="ar-tabs" role="group" aria-label="校正方式">
        <button type="button">只改坐标</button><button type="button">只恢复 B</button><button type="button">一起重演</button>
      </div>
      <div class="ar-grid"></div>
      <div class="ar-ticks" role="group" aria-label="查看过程"></div>
      <input type="range" aria-label="观察步骤" min="0" max="4" value="4" step="1">
      <div class="ar-read" aria-live="polite"></div>
      <label><input type="checkbox"> 让 B 少走一步，看看是否仍该扣血</label>`
    host.append(el)
    const find=q=>el.querySelector(q), slider=find('[type=range]'), less=find('[type=checkbox]')
    const tabs=[...el.querySelectorAll('.ar-tabs button')]
    let mode=0
    const ticks=['开局','起手','逼近','出刀','收包'].map((s,i)=>{
      const b=doc.createElement('button')
      b.type='button'; b.textContent=s
      b.onclick=()=>{slider.value=i; draw()}
      find('.ar-ticks').append(b)
      return b
    })
    function advance(s,step,moveB){
      let {a,b,h,w,c}=s
      if(step===2) a++
      if(moveB) b--
      if(c>0) c--
      if(w>0) {
        if(--w===0 && Math.abs(a-b)<=1) h--
      } else if(step===1) {w=2;c=8}
      return {a,b,h,w,c}
    }
    function draw(){
      const i=Number(slider.value), end=Math.min(i,3)
      let s={a:5,b:9,h:3,w:0,c:0}, p={...s}, base
      for(let t=1;t<=end;t++){
        s=advance(s,t,t===1 || (t===2 && !less.checked))
        p=advance(p,t,false)
        if(t===2) base={...s}
      }
      const steps=[
        '双方都从第 5、9 格出发。A 的攻击距离为 1 格。',
        'A 开始蓄力。服务器收到 B 左移，客户端暂时把 B 当作原地不动。',
        'A 右移。服务器保存本步状态并发出，消息还在路上。',
        'A 的倒计时归零。客户端按旧位置结算，尚未收到第二步的状态。'
      ]
      if(i===4){
        if(mode===0) p.b=base.b
        else if(mode===1) p=advance({...base,w:p.w,c:p.c},3,false)
        else p=advance(base,3,false)
      }
      tabs.forEach((b,j)=>b.setAttribute('aria-pressed',j===mode))
      ticks.forEach((b,j)=>b.setAttribute('aria-pressed',j===i))
      const grid=find('.ar-grid')
      grid.replaceChildren()
      for(const [label,d] of [['服务器',s],['客户端',p]]) {
        const out=doc.createElement('div')
        out.innerHTML='<div class="ar-summary"><b>'+label+'</b><span>蓄力 '+d.w+'　冷却 '+d.c+'　B 生命 '+d.h+'</span></div>'
        const track=doc.createElement('div')
        track.className='ar-track'
        for(let x=4;x<=10;x++){
          const cell=doc.createElement('span')
          const a=x===d.a,b=x===d.b
          cell.textContent=(a?'A':b?'B':'')+' '+x
          if(a||b) cell.className=a?'ar-a':'ar-b'
          track.append(cell)
        }
        out.append(track);grid.append(out)
      }
      find('.ar-read').textContent=i<4?steps[i]:[
        less.checked?'碰巧都没打中。取消勾选，再看 B 的生命。':'位置对齐了，第三步没有重新判定，B 多了一点生命。',
        'A 沿用出刀后的状态，冷却又减了一次。对比两个冷却值。',
        less.checked?'从第二步一起重演。相距 2 格，正确结果是未命中。':'一起恢复到第二步再出刀。距离 1 格，B 的生命从 3 降到 2。'
      ][mode]
    }
    tabs.forEach((b,j)=>b.onclick=()=>{mode=j;slider.value=4;draw()})
    less.onchange=draw;slider.oninput=draw;draw()
  }
  if(typeof dv!=='undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="arena-rewind"]').forEach(mount)
})()

// Mirror Shared/Shoal.cs. All positions are in mm, carries in 1/50 mm.
;(() => {
  const cases = {
    still:   {speed: 0,   wall: Infinity, water: '静水'},
    against: {speed: -30, wall: Infinity, water: '← 逆流 30 mm/s'},
    with:    {speed: 30,  wall: Infinity, water: '顺流 30 mm/s →'},
    wall:    {speed: 0,   wall: 6800,     water: '静水'}
  }
  const wet = x => 6000 <= x && x < 8000
  function run(rule, end, omitCarry) {
    let x = 5000, carry = 0, hit = false, contact = false, entered = false
    for (let t = 1; t <= end; t++) {
      if (omitCarry && t === 3) carry = 0
      const start = x, water = wet(start)
      const flow = water ? rule.speed + carry : 0
      const desired = start + (water ? 500 : 1000) + Math.trunc(flow / 50)
      carry = flow % 50
      x = Math.min(desired, rule.wall)
      contact = start < rule.wall && x === rule.wall
      if (x === rule.wall || !wet(x)) carry = 0
      entered = !water && wet(x)
      hit = t === 3 && Math.abs(9000 - x) <= 2000
    }
    return {x, carry, hit, contact, entered, hp: hit ? 2 : 3, distance: 9000 - x}
  }

  function mount(host) {
    if (host.querySelector('.shore-dash')) return
    const root = host.ownerDocument.createElement('div')
    root.className = 'shore-dash'
    root.innerHTML = `
      <div class="sd-head"><strong>冲刺够得着 B 吗？</strong><span class="sd-time"></span></div>
      <div class="sd-cases" role="group" aria-label="选择浅水条件">
        <button type="button" data-case="still">静水</button>
        <button type="button" data-case="against">逆流</button>
        <button type="button" data-case="with">顺流</button>
        <button type="button" data-case="wall">加墙</button>
      </div>
      <div class="sd-stage" role="img">
        <div class="sd-track" aria-hidden="true">
          <div class="sd-zone"><span>射程 2 m</span></div>
          <div class="sd-bank"></div><div class="sd-water"></div>
          <div class="sd-limit"></div>
          <div class="sd-barrier"></div>
          <div class="sd-path"></div>
          <div class="sd-token sd-a">A</div><div class="sd-token sd-b">B</div>
          <div class="sd-current"></div>
          <div class="sd-scale"><span>5 m</span><span>6 m</span><span>7 m</span><span>8 m</span><span>9 m</span></div>
        </div>
      </div>
      <div class="sd-steps" role="group" aria-label="查看冲刺步骤">
        <button type="button" data-step="0">起点</button>
        <button type="button" data-step="1">第 1 步</button>
        <button type="button" data-step="2">第 2 步</button>
        <button type="button" data-step="3">第 3 步</button>
      </div>
      <input type="range" min="0" max="3" step="1" value="3" aria-label="冲刺步数">
      <div class="sd-output" role="status" aria-atomic="true">
        <div class="sd-stats"><b class="sd-verdict"></b><span class="sd-values"></span></div>
        <div class="sd-reason"></div>
        <div class="sd-zoom" aria-hidden="true">
          <div class="sd-ruler"><span>放大 · mm</span><span>6999</span><span>7000</span><span>7001</span></div>
          <div class="sd-ruler sd-full"><span>完整</span><span></span><span></span><span></span></div>
          <div class="sd-ruler sd-lost"><span>漏余数</span><span></span><span></span><span></span></div>
        </div>
      </div>
      <label class="sd-check"><input type="checkbox"><span>对比重演时漏掉第 2 步余数的结果</span></label>
      <div class="sd-compare" role="status" aria-atomic="true"></div>`
    host.append(root)
    const find = selector => root.querySelector(selector)
    const options = [...root.querySelectorAll('button[data-case]')]
    const steps = [...root.querySelectorAll('button[data-step]')]
    const range = find('[type=range]'), compare = find('[type=checkbox]')
    let mode = 'against'
    function explanation(t, s, rule) {
      if (!t) return '浅水从 6 m 开始，到 8 m 前结束。A 即将冲刺，第 3 步才判定伤害。'
      if (s.entered) return '入水。本步从岸上出发，走满 1 m。下一步才按水中速度移动。'
      if (t === 2) return rule.speed
        ? '本步走了 500 mm。水流带来的 ' + s.carry + '/50 mm 留到下一步累加。'
        : '从浅水出发，走了 500 mm。冲刺还剩一步。'
      if (s.contact) return '原计划到 7000 mm，先撞到 6800 mm 的墙。还差 200 mm。'
      if (!s.hit) return '逆流让 A 少走了 1 mm，刚好停在射程线外。'
      return rule.speed ? '顺流多推了 1 mm，A 已进入射程。' : 'A 恰好抵达 7000 mm。距离等于射程，命中。'
    }
    function compareText(t, s, lost, rule) {
      if (t < 2) return '先走到第 2 步，保存冲刺中的状态。'
      if (t === 2) return '两份存档位置都是 6500 mm。完整存档保留 ' + s.carry + '/50 mm，对照存档只保留 0。'
      const outcome = '漏掉余数后，A 在 ' + lost.x + ' mm，' + (lost.hit ? '命中' : '未命中') + '，B 剩 ' + lost.hp + ' 点。'
      if (!rule.speed) return outcome + '静水下余数原本就是 0。'
      return outcome + (s.hit === lost.hit ? '血量相同，坐标却差了 1 mm。' : '只漏掉一个字段，结果就反了。')
    }
    function draw() {
      const t = Number(range.value), rule = cases[mode]
      const s = run(rule, t, false), lost = run(rule, t, true)
      const check = compare.checked, zoom = t === 3 && !s.contact
      Object.assign(root.dataset, {
        case: mode, step: t, x: s.x, hp: s.hp, remainder: s.carry,
        replayX: lost.x, replayHp: lost.hp, compare: check,
        event: s.hit ? 'hit' : s.contact ? 'wall' : s.entered ? 'enter' : t === 3 ? 'miss' : t ? 'move' : 'ready'
      })
      options.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.case === mode)))
      steps.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.step) === t)))
      range.setAttribute('aria-valuetext', t ? '第 ' + t + ' 步' : '起点')
      find('.sd-time').textContent = '第 ' + t + ' 步 · ' + t * 20 + ' ms'
      const stage = find('.sd-stage')
      stage.style.setProperty('--sd-pos', ((s.x - 5000) / 40) + '%')
      const current = mode === 'wall' ? '墙 · 6800 mm' : rule.water
      find('.sd-current').textContent = current
      find('.sd-barrier').hidden = mode !== 'wall'
      stage.setAttribute('aria-label', '浅水从 6 米到 8 米前，' + current + '。A 在 ' + s.x + ' 毫米，B 在 9000 毫米。射程线在 7000 毫米。')
      find('.sd-verdict').textContent = t === 3 ? (s.hit ? '命中' : '未命中') : ['准备', '入水', '冲刺中'][t]
      find('.sd-values').textContent = 'A 在 ' + s.x + ' mm　相距 ' + s.distance + ' mm　B 剩 ' + s.hp + ' 点'
      find('.sd-reason').textContent = explanation(t, s, rule)
      find('.sd-zoom').hidden = !zoom
      find('.sd-lost').hidden = !check
      for (const [row, pos] of [['.sd-full', s.x], ['.sd-lost', lost.x]]) {
        const cells = find(row).children
        for (let i = 1; i <= 3; i++) cells[i].textContent = pos === i + 6998 ? '●' : ''
      }
      find('.sd-compare').hidden = !check
      find('.sd-compare').textContent = check ? compareText(t, s, lost, rule) : ''
    }
    for (const b of options) b.onclick = () => { mode = b.dataset.case; draw() }
    for (const b of steps) b.onclick = () => { range.value = b.dataset.step; draw() }
    range.oninput = draw
    compare.onchange = draw
    draw()
  }
  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="shore-dash"]').forEach(mount)
})()

// Same deadlines as ArenaWire.Trial. Slot i samples first, delivers second, seals last.
;(() => {
  function mount(host) {
    const doc = host.ownerDocument
    const root = doc.createElement('section')
    root.className = 'aw-window'
    root.innerHTML = `
      <div class="aw-top"><strong>第一次冲刺，赶得上结算吗？</strong><small>每格 20 ms</small></div>
      <div class="aw-controls">
        <label>多等几步<select data-k="lead"></select></label>
        <label>保留几步输入<select data-k="copies"></select></label>
        <label>上行延迟（步）<select data-k="up"></select></label>
        <label>开头丢几包<select data-k="drop"></select></label>
      </div>
      <div class="aw-legend"><span>× 丢失</span><span>→ 传输</span><span>● 到达</span><span>竖线为截止格右缘</span></div>
      <div class="aw-scroll"><div class="aw-map" role="img"></div></div>
      <div class="aw-verdict" role="status"></div>
      <div class="aw-row"><button type="button" data-action="miss">只差一步</button>
        <button type="button" data-action="fix">刚好赶上</button>
        <button type="button" data-action="clear">无丢包</button></div>
      <div class="aw-code"></div>`
    host.append(root)
    const find = s => root.querySelector(s), ctrls = {}
    for (const [k,min,max] of [['lead',0,4],['copies',1,3],['up',0,3],['drop',0,3]]) {
      const input = ctrls[k] = find('[data-k="'+k+'"]')
      for(let i=min;i<=max;i++){
        const o = doc.createElement('option')
        o.value = String(i)
        o.textContent = i+(k==='drop'?' 包':' 步')
        input.append(o)
      }
      input.onchange = draw
    }
    function set(lead,copies,up,drop) {
      for (const [k,v] of Object.entries({lead,copies,up,drop})) ctrls[k].value = String(v)
      draw()
    }
    function draw(){
      const {lead,copies,up,drop} = Object.fromEntries(Object.entries(ctrls).map(([k,c])=>[k,+c.value]))
      const close = 1 + lead
      const arrival = copies > drop ? 1+drop+up : Infinity
      const ok = arrival <= close
      root.dataset.timely=String(ok)
      root.dataset.arrival=String(arrival)
      root.dataset.close=String(close)
      const chart = find('.aw-map')
      chart.replaceChildren()
      function cell(content,kind=''){
        const item = doc.createElement('span')
        item.textContent = content
        item.className = kind
        chart.append(item)
        return item
      }
      cell('时格','aw-caption')
      for(let i=1;i<=6;i++)cell(i,'aw-caption'+(i===close?' aw-end':''))
      for(let sent=1;sent<=3;sent++) {
        cell('包 '+sent,'aw-caption')
        for(let i=1;i<=6;i++){
          let icon='',kind=''
          if(sent<=copies && i>=sent){
            if(sent<=drop){
              if(i===sent){icon='×';kind='aw-lost'}
            }else if(i===sent+up){
              kind=i<=close?'aw-arrive':'aw-lost';icon='●'
            }else if(i<sent+up){kind='aw-travel';icon='→'}
          }
          if(sent>copies && i===sent)icon='—'
          cell(icon,kind+(i===close?' aw-end':''))
        }
      }
      const msg=arrival===Infinity?'所有含第一次按键的包都丢了。增加等待也收不到这次输入。':
        '第一份可用副本在格 '+arrival+' 到达，格 '+close+' 末结算。'+
        (ok?(arrival===close?'同格先收包，刚好有效。':'提前 '+(close-arrival)+' 格收到。'):'晚了 '+(arrival-close)+' 格，这一步已按松开处理。')
      chart.setAttribute('aria-label',msg)
      const box=find('.aw-verdict')
      box.replaceChildren()
      const title=doc.createElement('b')
      title.textContent=ok?'已执行冲刺 · 逆流终点 6999 mm':'错过冲刺 · 仍在 5000 mm'
      box.append(title,doc.createElement('br'),doc.createTextNode(msg))
      find('.aw-code').textContent='dotnet run -- play '+[lead,copies,up,drop,1,-30].join(' ')
    }
    find('[data-action=miss]').onclick=()=>set(1,3,1,1)
    find('[data-action=fix]').onclick=()=>set(2,3,1,1)
    find('[data-action=clear]').onclick=()=>set(1,1,1,0)
    set(1,3,1,1)
  }
  if(typeof dv!=='undefined')mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="packet-window"]').forEach(mount)
})()

// ArenaAI Cases/gates.json · gap-reset. One complete sample per 20 ms tick.
;(() => {
  function mount(host) {
    const doc = host.ownerDocument
    const root = doc.createElement('section')
    root.className = 'ag-steps'
    root.setAttribute('aria-label', '双人踏板的七步对照')
    root.innerHTML = `
      <header class="ag-head"><strong>同一段输入，两种开门时间</strong><small>每步 20 ms</small></header>
      <div class="ag-choice" role="group" aria-label="第 3 步 B 的坐标">
        <button type="button" data-x="8000">8000 mm · 离开一步</button>
        <button type="button" data-x="7999">7999 mm · 一直踩住</button>
      </div>
      <div class="ag-ticks" role="group" aria-label="选择要看的步末"></div>
      <div class="ag-frame"></div>
      <div class="ag-sides">
        <div class="ag-mode"><b>离开时暂停</b><div class="ag-meter"><i></i><i></i><i></i></div><div class="ag-state"></div><small></small></div>
        <div class="ag-mode"><b>离开时清零</b><div class="ag-meter"><i></i><i></i><i></i></div><div class="ag-state"></div><small></small></div>
      </div>
      <div class="ag-message" role="status"></div>
      <div class="ag-foot"><button type="button" data-act="back">上一步</button>
        <button type="button" data-act="next">下一步</button>
        <button type="button" data-act="reset">回到分歧</button></div>`
    host.append(root)
    const find=s=>root.querySelector(s)
    let tick=3, edge=8000
    const buttons = []
    for(let n=1;n<=7;n++){
      const b=doc.createElement('button')
      b.type='button'
      b.textContent=n
      b.setAttribute('aria-label','第 '+n+' 步')
      b.onclick=()=>{tick=n;draw()}
      find('.ag-ticks').append(b)
      buttons.push(b)
    }
    function draw(){
      const samples=[[6000,7500],[6100,7700],[6100,edge],[6000,7600],[6250,7850],[6350,7550],[6250,7900]]
      const [a,b]=samples[tick-1]
      const both=([x,y])=>x>=6000 && x<6500 && y>=7500 && y<8000
      function run(reset){
        let value=0, open=0
        for(let i=0;i<tick;i++){
          if(open)break
          if(both(samples[i]))value++
          else if(reset)value=0
          if(value===3)open=i+1
        }
        return {value,open,pass:open>0 && tick>open}
      }
      buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(tick===i+1)))
      for(const btn of root.querySelectorAll('[data-x]'))btn.setAttribute('aria-pressed',String(+btn.dataset.x===edge))
      find('.ag-frame').textContent='第 '+tick+' 步 · A '+a+' / B '+b+' mm · '+(both([a,b])?'同时踩住':'B 已离开')
      const states=[run(false),run(true)]
      root.dataset.trace=states.map(s=>[s.value,s.open,+s.pass].join('/')).join('-')
      root.querySelectorAll('.ag-mode').forEach((mode,i)=>{
        const s=states[i]
        mode.querySelectorAll('i').forEach((el,n)=>el.classList.toggle('ag-hit',n<s.value))
        mode.querySelector('.ag-state').textContent=s.open?'第 '+s.open+' 步末开门':s.value+' / 3 · 关着'
        mode.querySelector('small').textContent=s.pass?'这一步可以通过':'这一步仍被挡住'
      })
      const [old,now]=states
      let note
      if (edge===8000 && tick===3)note='B 踩到了右边界。两个版本都关着门，但进度已经不同。'
      else if(old.pass!==now.pass)note='角色这一步的移动结果不同。通行许可取自上一步结束时的门。'
      else if(old.open!==now.open && now.open)note='都能通过，首次开门时间仍不同。只看终点会漏掉之前的差异。'
      else if(old.open!==now.open)note='暂停累计版先打开了门。这一步移动已结束，下一步才允许通过。'
      else if(now.open===tick)note='两种规则同时打开。下一步的移动才能通过。'
      else if(now.pass)note='两边都已放行。改成 8000 mm，再回看第 3 步。'
      else note='两种规则目前相同。留意第 3 步的 1 毫米。'
      find('.ag-message').textContent=note
      find('[data-act=back]').disabled=tick===1
      find('[data-act=next]').disabled=tick===7
    }
    for(const btn of root.querySelectorAll('[data-x]'))btn.onclick=()=>{edge=+btn.dataset.x;draw()}
    find('[data-act=back]').onclick=()=>{tick=Math.max(1,tick-1);draw()}
    find('[data-act=next]').onclick=()=>{tick=Math.min(7,tick+1);draw()}
    find('[data-act=reset]').onclick=()=>{tick=3;edge=8000;draw()}
    draw()
  }
  if(typeof dv!=='undefined')mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="gate-steps"]').forEach(mount)
})()

// Stage 5 only. S sends even ticks; transport and movement match ArenaState/Shared/Room.cs.
;(() => {
  const pos=t=>9000-200*Math.min(16,Math.max(0,t-18))
  const drops=[10,24,26,34]
  function sample(now,delay,mix) {
    const received=[]
    for(let s=2;s<=now;s+=2){
      if(mix && drops.includes(s))continue
      let due=s+(mix && (s===6||s===22)?11:2)
      if(due<=now)received.push([due,s])
    }
    const tape=[]
    for(const [,s] of received.sort((a,b)=>a[0]-b[0]))if(!tape.length||s>tape[tape.length-1])tape.push(s)
    const latest=tape[tape.length-1], cursor=now-delay
    const a=tape.filter(t=>t<=cursor).pop(), b=tape.find(t=>t>=cursor)
    const mode=!b?'hold':a===b?'exact':'lerp'
    const draw=mode==='lerp'?pos(a)+(pos(b)-pos(a))*(cursor-a)/(b-a):pos(b||latest)
    return {cursor,a,b,latest,mode,draw}
  }
  function mount(host) {
    const doc=host.ownerDocument, root=doc.createElement('section')
    root.className='sc-clock'
    root.innerHTML=`
      <div class="sc-title"><strong>对手在哪里，画面又在哪里？</strong><small>每步 20 ms</small></div>
      <div class="sc-grid">
        <label>时间格 <b class="sc-now"></b><input type="range" aria-label="当前时间格" min="19" max="36" value="23" step="1"></label>
        <label>回看步数 <b class="sc-delay"></b><input type="range" aria-label="插值回看步数" min="0" max="8" value="4" step="1"></label>
      </div>
      <label class="sc-loss"><input type="checkbox">混合故障，包含丢包和延迟到达</label>
      <div class="sc-track" role="img"></div>
      <div class="sc-detail" role="status"></div>
      <div class="sc-actions">
        <button type="button" data-set="sample">正常插值</button>
        <button type="button" data-set="short">少等两步</button>
        <button type="button" data-set="gap">连续丢包</button>
      </div>
      <div class="sc-cli"></div>`
    host.append(root)
    const select=s=>root.querySelector(s)
    const [time,buffer,loss]=root.querySelectorAll('input')
    const track=select('.sc-track')
    const points=['当前服务器','最新收包','画面显示'].map(label=>{
      const row=doc.createElement('div')
      row.className='sc-line'
      row.innerHTML='<span></span><div class="sc-axis"><i></i></div><b></b>'
      row.firstChild.textContent=label
      track.append(row)
      return {pin:row.querySelector('i'),num:row.lastChild}
    })
    function draw(){
      const now=+time.value,delay=+buffer.value, mix=loss.checked
      const s=sample(now,delay,mix)
      const drawX=+s.draw.toFixed(1)
      const values=[pos(now),pos(s.latest),drawX]
      select('.sc-now').textContent='T'+now
      select('.sc-delay').textContent=delay+' 步'
      root.dataset.trace=[pos(now),s.latest,drawX,s.mode].join('/')
      points.forEach(({pin,num},i)=>{
        pin.style.left=((values[i]-5500)/3800*100)+'%'
        num.textContent=values[i]+' mm'
      })
      track.setAttribute('aria-label','服务器、最新快照、显示位置分别为 '+values.join('、')+' 毫米')
      const text=s.mode==='hold'?'缺右端点，保持 S'+s.latest+' 的位置。':
        s.mode==='exact'?'恰好收到过 S'+s.b+'，直接取样。':
        '用 S'+s.a+' 和 S'+s.b+' 插值，权重 '+(s.cursor-s.a)+'/'+(s.b-s.a)+'。'
      let holds=0,jumps=0, prev=sample(19,delay,mix).draw
      for(let n=20;n<=36;n++){
        const r=sample(n,delay,mix)
        if(r.mode==='hold')holds++
        if(Math.abs(r.draw-prev)>200.001)jumps++
        prev=r.draw
      }
      select('.sc-detail').textContent='目标 S'+s.cursor+'，已收至 S'+s.latest+'。'+text+
        ' T20 至 T36 合计等待 '+holds+' 步，跳变 '+jumps+' 次。'
      select('.sc-cli').textContent='dotnet run -- trace 5 '+(mix?'mix':'lag')+' '+delay+' 3 1'
    }
    function set(t,d,m){ time.value=t;buffer.value=d;loss.checked=m;draw() }
    time.oninput=buffer.oninput=loss.onchange=draw
    select('[data-set=sample]').onclick=()=>set(23,4,false)
    select('[data-set=short]').onclick=()=>set(23,2,false)
    select('[data-set=gap]').onclick=()=>set(27,4,true)
    draw()
  }
  if(typeof dv!=='undefined')mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="state-cursor"]').forEach(mount)
})()

// Reproduce the three experiments in ArenaHybrid.Program.Effects.
// Hit identity uses ShotKey + target. The time of a hit can change independently.
;(() => {
  function mount(host){
    const doc=host.ownerDocument, root=doc.createElement('section')
    root.className='sv-shot'
    root.innerHTML=`
      <strong>两枚弹，谁的命中能留下？</strong>
      <div class="sv-tabs" role="group" aria-label="服务器的决定">
        <button type="button" data-s="41">拒绝 41</button>
        <button type="button" data-s="42">拒绝 42</button>
        <button type="button" data-s="0">第 3 步闪避</button>
      </div>
      <div class="sv-title"></div>
      <div class="sv-tape" role="img"></div>
      <div class="sv-caption">● 临时命中　◆ 正式命中　× 取消或移时</div>
      <div class="sv-metrics"></div>
      <div role="status" class="sv-details"></div>
      <div class="sv-tabs" role="group" aria-label="推进确认">
        <button type="button" data-p="0">本地预测</button>
        <button type="button" data-p="1">收到快照</button>
        <button type="button" data-p="2">再次确认</button>
      </div>`
    host.append(root)
    const find=s=>root.querySelector(s), board=find('.sv-tape')
    let deny=41, phase=1
    function cell(s,kind=''){
      const c=doc.createElement('span')
      c.textContent=s;c.className=kind;board.append(c)
    }
    function draw(){
      const dodge=deny===0, head=dodge?7:5
      const confirmed=phase===0?0:dodge&&phase===1?3:head
      const shown=[]
      let played=0,removed=0,retimed=0
      root.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(
        b.dataset.s!=null ? Number(b.dataset.s)===deny : Number(b.dataset.p)===phase)))
      find('.sv-title').textContent='本地 T'+head+'　·　'+(confirmed?'已确认到 S'+confirmed:'尚无权威结果')
      board.replaceChildren()
      cell('步号','sv-tag')
      for(let t=1;t<=7;t++)cell(String(t),'sv-tag')
      for(const id of [41,42]){
        const first=id-40
        const original=first+3
        const canceled=phase>0 && deny===id
        const when=canceled?0:original+(dodge&&phase>0?2:0)
        if(canceled)removed++
        if(when>0 && when!==original)retimed++
        if(when>0)shown.push(id+'@'+when)
        if(when>0 && when<=confirmed)played++
        cell('弹 '+id,'sv-tag')
        for(let t=1;t<=7;t++){
          if(t>head)cell('','sv-future')
          else if(t===when)cell(t<=confirmed?'◆':'●',t<=confirmed?'sv-final':'sv-try')
          else if(t===original && when!==original)cell('×','sv-gone')
          else if(t===first && !canceled)cell('发','sv-start')
          else cell(t>first&&t<when?'→':'')
        }
      }
      const summary='B 剩 '+(3-shown.length)+' 点生命　·　正式反馈 '+played+' 次'
      root.dataset.trace=[head,confirmed,3-shown.length,shown.join(','),removed,retimed,played].join('/')
      find('.sv-metrics').textContent=summary
      const detail=phase===0?'两次命中都是本地推测。正式反馈先等服务器证据。':
        dodge?(phase===1?'两枚弹从第 4、5 步改到第 6、7 步。S3 只能说明对手已经闪避，不能确认未来命中。':
          '收到 S7 才能确认两次命中。两枚弹保留原来的开火身份。'):
        '撤销弹 '+deny+' 的标记，保留 '+shown[0]+'。'+(phase===2?'重复的 S5 没有增加正式反馈。':'再收一次同样的 S5，检查会不会多响一次。')
      find('.sv-details').textContent=detail
      board.setAttribute('aria-label',shown.join('、')+'。'+summary+'。'+detail)
    }
    root.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>{deny=+b.dataset.s;draw()})
    root.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>{phase=+b.dataset.p;draw()})
    draw()
  }
  if(typeof dv!=='undefined')mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="shot-verdict"]').forEach(mount)
})()

// 和 ArenaSpatial 的 tree 用例一样，这里只展开一层。坐标、半径均为整数厘米。
;(() => {
  const targets = [
    [-400,1300,1000], [800,1200,100], [1310,1620,120], [-2500,2700,160],
    [-1600,-1000,240], [2100,-1800,120], [4000,-1200,300]
  ].map(([x,y,r],i) => ({x,y,r,id:i+1}))
  const box = ({x,y,r}) => [x-r,y-r,x+r,y+r]
  const contains = (a,b) => a[0]<=b[0] && a[1]<=b[1] && a[2]>=b[2] && a[3]>=b[3]
  const overlaps = (a,b) => a[0]<=b[2] && a[1]<=b[3] && a[2]>=b[0] && a[3]>=b[1]
  const hit = (a,b) => (a.x-b.x)**2 + (a.y-b.y)**2 <= (a.r+b.r)**2
  const whole = [-4096,-4096,4095,4095]
  const cells = [[-4096,-4096,-1,-1],[0,-4096,4095,-1],[-4096,0,-1,4095],[0,0,4095,4095]]
  const cases = [[900,1300,300],[901,1300,300],[4400,-1200,100]]
  const ids = list => list.map(t => t.id).join('、') || '无'

  function query(q, byCenter) {
    const outside = [], parent = [], bins = cells.map(() => [])
    for (const t of targets) {
      if (!contains(whole,box(t))) { outside.push(t); continue }
      const bounds = byCenter ? [t.x,t.y,t.x,t.y] : box(t)
      const i = cells.findIndex(c => contains(c,bounds))
      if (i<0) parent.push(t)
      else bins[i].push(t)
    }
    const active = overlaps(whole,box(q))
    const opened = cells.map(c => active && overlaps(c,box(q)))
    const candidates = outside.slice()
    if (active) {
      candidates.push(...parent)
      bins.forEach((items,i) => { if (opened[i]) candidates.push(...items) })
    }
    const hits = candidates.filter(t => hit(t,q)).sort((a,b) => a.id-b.id)
    const missed = targets.filter(t => hit(t,q) && !hits.includes(t))
    return {opened,candidates,hits,missed,visits:active ? 5 : 1}
  }

  function mount(container) {
    const root = container.ownerDocument.createElement('div')
    root.className = 'quad-query'
    root.innerHTML = `
      <div class="qq-head"><strong>四叉树会漏掉谁？</strong><button type="button" data-reset>重置</button></div>
      <div class="qq-tabs"><button type="button">相切</button><button type="button">右移 1 cm</button><button type="button">查根外</button></div>
      <div class="qq-body">
        <svg viewBox="0 0 480 452" tabindex="0" role="img" aria-label="查询范围图。点按图面或用方向键移动查询圆"></svg>
        <div class="qq-details">
          <div class="qq-coord"></div>
          <div class="qq-legend"><span>查询圆</span><span>命中</span><span>候选未中</span></div>
          <div class="qq-numbers"></div>
          <div class="qq-tip">点按图面移动圆心。方向键每次移动 1 cm，按住 Shift 每次移动 100 cm。</div>
        </div>
      </div>
      <label><input type="checkbox">只按圆心分区<span>对照错误做法</span></label>
      <div class="qq-result" role="status"></div>`
    container.append(root)
    const get = s => root.querySelector(s)
    const graph = get('svg'), check = get('input'), buttons = [...root.querySelectorAll('.qq-tabs button')]
    let q
    function setCase(i) {
      const [x,y,r] = cases[i]
      q = {x,y,r}
      render()
    }
    const sx = x => 228 + x/20, sy = y => 226 - y/20
    const rect = ([l,b,r,t],cls) => `<rect class="${cls}" x="${sx(l)}" y="${sy(t+1)}" width="${(r-l+1)/20}" height="${(t-b+1)/20}"/>`
    const disc = (t,cls) => `<circle class="${cls}" cx="${sx(t.x)}" cy="${sy(t.y)}" r="${t.r/20}"/>`
    function render() {
      const {opened,candidates,hits,missed,visits} = query(q,check.checked)
      const selected = cases.findIndex(([x,y,r]) => x===q.x && y===q.y && r===q.r)
      buttons.forEach((b,i) => b.setAttribute('aria-pressed',String(i===selected)))
      Object.assign(root.dataset,{x:q.x,y:q.y,r:q.r,visits,hits:ids(hits),missed:ids(missed),tests:candidates.length})
      let map = cells.map((c,i) => rect(c,opened[i] ? 'qq-open' : 'qq-skip')).join('')
      map += rect(whole,'qq-frame') + '<path class="qq-axis" d="M228 21V431 M23 226H433"/>'
      map += '<text x="24" y="16">+Y ↑</text><text x="438" y="219">+X</text>'
      map += rect(box(q),'qq-envelope') + disc(q,'qq-skill')
      for (const t of targets) {
        const state = missed.includes(t) ? 'lost' : hits.includes(t) ? 'hit' : candidates.includes(t) ? 'test' : 'away'
        const x = sx(t.x), y = sy(t.y)
        const dy = t.id===1 ? 5 : t.id===2 ? 29 : -t.r/20-8
        map += `<g class="qq-${state}">${disc(t,'qq-object')}<text x="${x}" y="${y+dy}" text-anchor="middle">${t.id}</text></g>`
      }
      map += `<circle class="qq-dot" cx="${sx(q.x)}" cy="${sy(q.y)}" r="2.3"/>`
      graph.innerHTML = map
      get('.qq-coord').textContent = `圆心 (${q.x}, ${q.y})\n半径 ${q.r} cm`
      get('.qq-numbers').innerHTML = [
        ['访问节点', visits], ['候选 ID', ids(candidates)], ['精测次数', candidates.length],
        ['命中 ID', ids(hits)], ['漏报 ID', ids(missed)]
      ].map(([name,n]) => `<div><span>${name}</span><b>${n}</b></div>`).join('')
      let why
      if (missed.length) why = '漏掉了 1 号。它的圆心在左上，右缘伸进了右上。查询跳过左上分区，连距离都没算。'
      else if (selected===2) why = '查询框完全在根外。7 号伸出树的边界，先查树外列表仍能找到它。'
      else if (selected===0) why = '1 号跨过中线，留在根节点。圆心相距 1300 cm，正好等于两半径之和，相切算命中。'
      else if (selected===1) why = '两圆相距 1301 cm，半径之和仍是 1300 cm。' +
        (check.checked ? '只按圆心分区时，查询直接跳过了 1 号。这次恰好与全场扫描一致。' : '图上很难看出这 1 cm，精测排除了 1 号。')
      else why = '浅蓝分区需要访问。' + (check.checked ? '只按圆心分区在这里碰巧与全场扫描一致。' : '1 号留在根节点，7 号单列。结果与全场扫描一致。')
      get('.qq-result').textContent = '命中 ' + ids(hits) + '。' + why
    }
    function move(x,y) {
      q.x = Math.min(4700,Math.max(-4200,Math.round(x)))
      q.y = Math.min(4200,Math.max(-4200,Math.round(y)))
      render()
    }
    graph.addEventListener('click', e => {
      const p = graph.createSVGPoint()
      p.x = e.clientX
      p.y = e.clientY
      const pt = p.matrixTransform(graph.getScreenCTM().inverse())
      move((pt.x-228)*20,(226-pt.y)*20)
    })
    graph.addEventListener('keydown',e => {
      const dir = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]}[e.key]
      if (!dir) return
      e.preventDefault()
      const step = e.shiftKey ? 100 : 1
      move(q.x+step*dir[0],q.y+step*dir[1])
    })
    buttons.forEach((b,i) => b.onclick = () => setCase(i))
    check.onchange = render
    get('[data-reset]').onclick = () => { check.checked = false; setCase(0) }
    setCase(0)
  }
  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="quad-query"]').forEach(mount)
})()

// ArenaPose: A is horizontal. B rotates a single joint around +Z.
;(() => {
  // Joint positions in model space, in centimetres. The tip follows the forearm.
  function pose(shoulder, elbow) {
    const points = [[0, 0]]
    for (const [length, angle] of [[32, shoulder], [28, shoulder + elbow], [40, shoulder + elbow]]) {
      const [x, y] = points.at(-1)
      points.push([x + length * Math.cos(angle), y + length * Math.sin(angle)])
    }
    return points
  }

  function blend(bend, local, weight) {
    const turn = Math.PI / 2
    const target = a => bend ? pose(0, a) : pose(a, 0)
    // On this single axis, constant-speed rotation over the short arc is Slerp.
    if (local) return target(turn * weight)
    const a = pose(0, 0), b = target(turn)
    return a.map((p, i) => p.map((v, j) => v + (b[i][j] - v) * weight))
  }

  const length = ([x, y], [u, v]) => Math.hypot(x - u, y - v)
  const fmt = n => n.toFixed(3)
  const screen = ([x, y]) => [22 + 1.5 * x, 170 - 1.5 * y]
  const shape = points => points.map(p => p.join(',')).join(' ')

  function drawing(bend, local, points) {
    const [shoulder, elbow, hand, tip] = points.map(screen)
    const [x, y] = hand
    const angle = Math.atan2(y - tip[1], tip[0] - x)
    const blade = length(tip, hand)
    const label = ([u, v], text, a) =>
      `<text x="${u + 16 * Math.sin(a)}" y="${v + 16 * Math.cos(a) + 4}">${text}</text>`
    // The two traces use the same 0..1 parameter, at the same scale.
    const path = Array.from({length: 33}, (_, i) => screen(blend(bend, local, i / 32)[2]))
    let grid = ''
    for (let t = 0; t <= 150; t += 30) grid += `M${22 + t} 20v150 M22 ${170 - t}h150 `
    return `<path class="pb-grid" d="${grid}" />
      <polyline class="pb-trace" points="${shape(path)}" />
      <polyline class="pb-arm" points="${shape([shoulder, elbow, hand])}" />
      <g transform="translate(${x} ${y}) rotate(${-angle * 180 / Math.PI})">
        <path class="pb-blade" d="M5 -3 H${blade - 8} L${blade} 0 L${blade - 8} 3 H5 Z" />
        <path class="pb-guard" d="M6 -7v14" />
      </g>
      <circle class="pb-pivot" cx="22" cy="170" r="6" />
      <circle class="pb-joint" cx="${elbow[0]}" cy="${elbow[1]}" r="4.5" />
      <circle class="pb-joint" cx="${x}" cy="${y}" r="4.5" />
      ${label(shoulder, '肩', 0)}${label(elbow, '肘', bend ? 0 : angle)}
      ${label(hand, '手', angle)}${label(tip, '刀尖', angle)}`
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'pose-blend'
    const panel = (name, title) => `
      <div class="pb-panel pb-${name}">
        <strong>${title}</strong>
        <svg viewBox="0 0 207 198" role="img"></svg>
        <div class="pb-values">
          <div>前臂长 <b data-n="forearm"></b></div>
          <div>肩到手 <b data-n="reach"></b></div>
          <div>刀尖 <span data-n="tip"></span></div>
        </div>
      </div>`
    el.innerHTML = `
      <div class="pb-row">
        <strong>从平举姿势 A 出发</strong>
        <div role="group" aria-label="选择目标姿势 B">
          <button type="button" data-motion="shoulder">抬肩 90°</button>
          <button type="button" data-motion="elbow">屈肘 90°</button>
        </div>
      </div>
      <div class="pb-row pb-controls">
        <label>B 权重 <b></b><input type="range" min="0" max="100" value="50" step="1" aria-label="姿势 B 的混合权重"></label>
        <div role="group" aria-label="常用权重">
          <button type="button" data-pct="0">A</button>
          <button type="button" data-pct="50">各半</button>
          <button type="button" data-pct="100">B</button>
        </div>
      </div>
      <div class="pb-panels">${panel('model', '模型坐标插值')}${panel('local', '局部旋转混合')}</div>
      <div class="pb-key">虚线描出手的轨迹。每格 20 cm，数值单位为 cm。</div>
      <div class="pb-note" role="status"></div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const slider = find('input')
    const modes = el.querySelectorAll('button[data-motion]')
    const stops = el.querySelectorAll('button[data-pct]')
    let motion = 'shoulder'

    function draw() {
      const bend = motion === 'elbow', weight = Number(slider.value) / 100
      el.dataset.motion = motion
      el.dataset.weight = String(weight)
      slider.setAttribute('aria-valuetext', slider.value + '%')
      find('label b').textContent = slider.value + '%'
      for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.motion === motion))
      for (const b of stops) b.setAttribute('aria-pressed', String(b.dataset.pct === slider.value))
      const poses = [blend(bend, false, weight), blend(bend, true, weight)]
      for (const [i, name] of ['model', 'local'].entries()) {
        const arm = poses[i]
        const panel = find('.pb-' + name)
        const svg = panel.querySelector('svg')
        const forearm = fmt(length(arm[1], arm[2]))
        const reach = fmt(length(arm[0], arm[2]))
        const tip = '(' + arm[3].map(fmt).join(', ') + ')'
        el.dataset[name + 'Forearm'] = forearm
        el.dataset[name + 'Reach'] = reach
        panel.querySelector('[data-n="forearm"]').textContent = forearm
        panel.querySelector('[data-n="reach"]').textContent = reach
        panel.querySelector('[data-n="tip"]').textContent = tip
        svg.setAttribute('aria-label', `前臂长 ${forearm} cm，手距肩 ${reach} cm，刀尖 ${tip} cm`)
        svg.innerHTML = drawing(bend, i === 1, arm)
      }
      const diff = fmt(length(poses[0][2], poses[1][2]))
      find('.pb-note').textContent = (weight === 0 || weight === 1)
        ? '两套姿势在端点重合。点「各半」，看看手会沿直线还是圆弧走。'
        : '两只手相差 ' + diff + ' cm。' + (bend
          ? '弯肘会让手靠近肩。量肘到手的距离，才能看出哪边的前臂缩短了。'
          : '手沿直线走会切进圆弧内侧。让肩旋转，伸直的手臂始终长 60 cm。')
    }
    slider.oninput = draw
    for (const button of modes) button.onclick = () => { motion = button.dataset.motion; draw() }
    for (const button of stops) button.onclick = () => { slider.value = button.dataset.pct; draw() }
    draw()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="pose-blend"]').forEach(mount)
})()

// One screen column through the two triangles of the raster course's pier.
;(() => {
  const near = 248, far = 158, sampleX = 192.5
  const colors = ['#233959', '#FFD18D']
  // Same orientation and operation order as PierRaster.Pipeline.Raster.
  // Reordering the divisions can change a texel on a cell boundary.
  const A = {x:24,y:near,q:1/2,u:0,v:0}, B = {x:360,y:near,q:1/2,u:1,v:0}
  const C = {x:234,y:far,q:1/8,u:1,v:1}, D = {x:150,y:far,q:1/8,u:0,v:1}
  const edge = (a,b,x,y) => (b.x-a.x)*(y-a.y) - (b.y-a.y)*(x-a.x)
  function sample(x, y, correct) {
    const right = edge(A,C,x,y) >= 0
    const a = A, b = right ? C : D, c = right ? B : C
    const area = edge(a,b,c.x,c.y)
    let l = edge(b,c,x,y) / area, m = edge(c,a,x,y) / area, n = edge(a,b,x,y) / area
    const q = l*a.q + m*b.q + n*c.q
    if (correct) {
      l = l*a.q / q
      m = m*b.q / q
      n = n*c.q / q
    }
    const u = l*a.u + m*b.u + n*c.u, v = l*a.v + m*b.v + n*c.v
    const col = Math.floor(8 * u), row = Math.floor(12 * v)
    return {u, v, col, row, color: (col + row) & 1, z: 1/q}
  }

  function paint(canvas, correct) {
    const ctx = canvas.getContext('2d')
    // Keep the original 384 pixels across. The crop has 12 rows of padding on either side.
    for (let y = far; y < near; y++) {
      const inset = 24 + (near - y - 0.5) * 126 / 90
      for (let x = Math.ceil(inset - 0.5); x + 0.5 < 384 - inset; x++) {
        ctx.fillStyle = colors[sample(x + 0.5, y + 0.5, correct).color]
        ctx.fillRect(x, y - far + 12, 1, 1)
      }
    }
  }

  function mount(host) {
    const doc = host.ownerDocument
    const root = doc.createElement('div')
    root.className = 'pixel-sample'
    root.innerHTML = `
      <div class="px-head">
        <strong>同一像素，采到哪一格？</strong>
        <button type="button" data-reset>复位</button>
      </div>
      <div class="px-nav">
        <label>像素行 <b>y = 187</b>
          <input type="range" aria-label="像素行 y" min="158" max="247" value="187">
        </label>
        <div class="px-presets">
          <button type="button" data-row="158">远端</button>
          <button type="button" data-row="203">中段</button>
          <button type="button" data-row="247">近端</button>
        </div>
      </div>
      <div class="px-key">
        <span>屏幕 · 点按桥面选行</span>
        <span>原贴图</span>
      </div>
      <div class="px-views"></div>
      <div class="px-options">
        <label><input type="checkbox">显示对角线 AC</label>
        <span class="px-point"></span>
      </div>
      <div class="px-note" aria-live="polite"></div>`
    host.append(root)
    const find = selector => root.querySelector(selector)
    const slider = find('input[type=range]'), edge = find('input[type=checkbox]')
    const choices = [...root.querySelectorAll('[data-row]')]
    const views = ['屏幕线性', '透视校正'].map((name, index) => {
      const panel = doc.createElement('div')
      panel.className = 'px-panel'
      panel.innerHTML = `
        <div class="px-pair" role="img">
          <div class="px-image">
            <canvas width="384" height="114"></canvas>
            <svg viewBox="0 0 384 114" aria-hidden="true">
              <path class="px-cut" d="M24 102L234 12"/>
              <path class="px-cross" d="M24 102L234 12"/>
              <text x="8" y="106">A</text><text x="241" y="17">C</text>
            </svg>
            <i class="px-line"></i><i class="px-mark"></i>
          </div>
          <div class="px-map"><i></i></div>
        </div>
        <div class="px-caption">
          <strong>${name}</strong><span class="px-uv"></span><span class="px-cell"></span>
        </div>`
      find('.px-views').append(panel)
      const image = panel.querySelector('.px-image')
      paint(image.querySelector('canvas'), index === 1)
      image.onclick = event => {
        const rect = image.getBoundingClientRect()
        const offset = Math.floor((event.clientY - rect.top) * 114 / rect.height)
        slider.value = String(far - 12 + offset)
        draw()
      }
      return (point, y) => {
        const {u, v, col, row, color} = point
        const uv = 'u = ' + u.toFixed(6) + '　v = ' + v.toFixed(6)
        const cell = (color ? '浅' : '深') + '色格 (' + col + ', ' + row + ')'
        panel.querySelector('.px-uv').textContent = uv
        panel.querySelector('.px-cell').textContent = cell
        panel.querySelector('.px-pair').setAttribute('aria-label', name + '，第 ' + y + ' 行，' + uv + '，' + cell)
        image.style.setProperty('--px-y', (y + 0.5 - far + 12) / 114 * 100 + '%')
        const square = panel.querySelector('.px-map i')
        square.style.left = col / 8 * 100 + '%'
        square.style.top = (11 - row) / 12 * 100 + '%'
      }
    })
    function draw() {
      const y = +slider.value
      const a = sample(sampleX, y + 0.5, false), b = sample(sampleX, y + 0.5, true)
      Object.assign(root.dataset, {
        y, linear: a.v.toFixed(6), correct: b.v.toFixed(6), diagonal: edge.checked
      })
      views[0](a, y)
      views[1](b, y)
      find('.px-nav b').textContent = 'y = ' + y
      find('.px-point').textContent = '中心 (192.5, ' + (y + 0.5) + ')'
      choices.forEach(btn => btn.setAttribute('aria-pressed', String(+btn.dataset.row === y)))
      const same = a.col === b.col && a.row === b.row
      const diagnosis = same ? '取到同一格，v 仍有差异。' :
        a.color === b.color ? '格子不同，颜色恰好相同。把 y 调到 202 再看。' :
        '同一个像素采到了两种颜色。'
      find('.px-note').textContent = '桥面深度 Z ≈ ' + b.z.toFixed(3) +
        '，两种 v 相差 ' + Math.abs(a.v - b.v).toFixed(6) + '。' + diagnosis
    }
    slider.oninput = draw
    edge.onchange = draw
    choices.forEach(btn => { btn.onclick = () => { slider.value = btn.dataset.row; draw() } })
    find('[data-reset]').onclick = () => {
      slider.value = '187'
      edge.checked = false
      draw()
    }
    draw()
  }
  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="pixel-sample"]').forEach(mount)
})()

// 与 BridgePath 的 Harbor、Steps、Weighted 共用坐标系和出队规则。
;(() => {
  const tiles = ['...D...', '...#...', 'S..B..G', '...#...', '...#...'].join('')
  const start = tiles.indexOf('S'), goal = tiles.indexOf('G'), bridge = tiles.indexOf('B')
  const x = n => n % 7, y = n => Math.floor(n / 7)
  const coord = n => `(${x(n)},${y(n)})`
  const distance = n => Math.abs(x(n) - x(goal)) + Math.abs(y(n) - y(goal))
  const blocked = (n, gates) => tiles[n] === '#' || (n === bridge && gates !== 'open') ||
    (tiles[n] === 'D' && gates === 'closed')
  const names = {bfs: 'BFS', dijkstra: 'Dijkstra', astar: 'A*'}

  // 小地图直接排序，便于保留每次有效出队后的候选和已知花费。
  function search(mode, {gates, toll, k}) {
    const fifo = mode === 'bfs', scale = mode === 'astar' ? k : 0
    const queue = [], frames = [], best = new Map(), parent = new Map()
    let serial = 0
    function push(n, g, from) {
      best.set(n, g)
      parent.set(n, from)
      queue.push({n, g, f: g + scale * distance(n), serial: serial++})
    }
    function trace(n) {
      const path = []
      for (; n !== undefined; n = parent.get(n)) path.push(n)
      return path.reverse()
    }
    function capture(current) {
      if (!fifo) queue.sort((a, b) => a.f - b.f || b.g - a.g || a.serial - b.serial)
      const waiting = queue.filter(item => item.g === best.get(item.n))
      frames.push({current, waiting, costs: new Map(best), path: current ? trace(current.n) : []})
    }
    push(start, 0)
    capture()
    while (queue.length) {
      const item = queue.shift(), {n, g} = item
      if (best.get(n) !== g) continue
      if (n !== goal) {
        for (const next of [n + 1, n - 7, n + 7, n - 1]) {
          if (!tiles[next] || Math.abs(x(n) - x(next)) > 1 || blocked(next, gates)) continue
          const bill = g + (next === bridge ? toll : 1)
          if (best.has(next) && (fifo || bill >= best.get(next))) continue
          push(next, bill, n)
        }
      }
      capture(item)
      if (n === goal) break
    }
    const reached = frames.at(-1).current.n === goal
    // G 不可达时额外选择部分终点，不能把这段路计作到达 G 的结果。
    const end = reached ? goal : [...best.keys()].sort((a, b) =>
      distance(a) - distance(b) || best.get(a) - best.get(b) || a - b)[0]
    const path = trace(end)
    return {frames, reached, end, path, bill: best.get(end), hops: path.length - 1, pops: frames.length - 1}
  }

  function drawing(gates, frame, path, active) {
    const cx = n => 45 + 51 * x(n), cy = n => 45 + 51 * y(n)
    const waiting = new Set(frame.waiting.map(item => item.n))
    const cells = [], labels = []
    for (let n = 0; n < tiles.length; n++) {
      const tile = tiles[n], wall = tile === '#', closed = blocked(n, gates)
      const px = cx(n), py = cy(n), onPath = path.includes(n)
      const kind = closed ? 'blocked' : waiting.has(n) ? 'waiting' : frame.costs.has(n) ? 'taken' : 'empty'
      const rect = `x="${px - 23}" y="${py - 23}" width="46" height="46" rx="7"`
      if (y(n) === 0) cells.push(`<text class="pc-axis" x="${px}" y="11">${x(n)}</text>`)
      if (x(n) === 0) cells.push(`<text class="pc-axis" x="10" y="${py}">${y(n)}</text>`)
      cells.push(`<rect class="pc-tile pc-${kind}" ${rect}/>`)
      if (wall) {
        cells.push(`<path class="pc-wall" d="M${px - 13} ${py + 3}l16 -16m-16 26l26 -26m-16 26l16 -16"/>`)
        continue
      }
      const label = (tile === '.' ? '' : tile) + (closed ? '×' : frame.costs.get(n) ?? '')
      if (onPath) labels.push(`<circle class="pc-stop" cx="${px}" cy="${py}" r="18"/>`)
      if (label) labels.push(`<text class="${onPath ? 'pc-route-text' : 'pc-value'}" x="${px}" y="${py}">${label}</text>`)
      if (n === active) labels.push(`<rect class="pc-active" ${rect}/>`)
    }
    const line = path.map(n => `${cx(n)},${cy(n)}`).join(' ')
    return cells.join('') + `<polyline class="pc-route" points="${line}"/>` + labels.join('')
  }

  function lesson({gates, toll, k}, results) {
    const {bfs, dijkstra, astar} = results
    if (!bfs.reached) return `两条通道都已关闭，G 不可达。额外选出离 G 最近的可达格 ${coord(dijkstra.end)}，这段部分路径走 ${dijkstra.hops} 步，花 ${dijkstra.bill} 点。`
    if (gates === 'door') return `桥已收起，只能走上门 D。多走上下各两步，三条路线都要 ${bfs.hops} 步，花 ${bfs.bill} 点。`
    if (toll === 1) return '每步都花 1 点，步数最少也就最省。把进桥代价调到 9，看看谁还会直走。'
    if (k === 3) return `A* 把剩余距离放大 3 倍，先取出经桥到达的 G，比绕行多花 ${astar.bill - dijkstra.bill} 点。选 A*，停在第 ${astar.frames.findIndex(f => f.current?.n === bridge)} 次出队看桥格 B。`
    return `直行要付 5 + ${toll} = ${bfs.bill} 点。绕行多走 ${dijkstra.hops - bfs.hops} 步，却省下 ${bfs.bill - dijkstra.bill} 点。Dijkstra 取出 G 时，桥格 B 还在排队。`
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'path-cost'
    el.setAttribute('aria-label', '吊桥寻路与费用对比')
    const group = (name, title, options) => `
      <div class="pc-group" role="group" aria-label="${title}">
        <span>${title}</span>
        ${options.map(([value, text]) => `<button type="button" data-${name}="${value}">${text}</button>`).join('')}
      </div>`
    el.innerHTML = `
      <div class="pc-controls">
        ${group('toll', '进桥代价', [[1, '1'], [9, '9']])}
        ${group('k', 'A* 倍数 k', [[1, '1'], [3, '3']])}
        ${group('gates', '通道', [['open', '都开'], ['door', '只开上门'], ['closed', '全关']])}
        <button type="button" data-reset>重置</button>
      </div>
      <div class="pc-heading"><strong>最终路线</strong><span>点选算法，回看出队顺序</span></div>
      <div class="pc-results" role="group" aria-label="最终结果，选择要回看的算法">
        ${Object.entries(names).map(([id, name]) => `
          <button type="button" data-mode="${id}">
            <strong>${name}</strong><span></span><small></small>
          </button>`).join('')}
      </div>
      <div class="pc-body">
        <div class="pc-figure">
          <svg viewBox="0 0 378 276" role="img"></svg>
          <div class="pc-key"><span>连线为路径</span><span>虚框待出队</span><span>斜纹为墙</span></div>
        </div>
        <div class="pc-replay">
          <div class="pc-readout"><strong></strong><span></span></div>
          <input type="range" min="0" step="1" aria-label="已有效出队的次数">
          <div class="pc-steps">
            <button type="button" data-step="first">开头</button>
            <button type="button" data-step="prev">上一步</button>
            <button type="button" data-step="next">下一步</button>
            <button type="button" data-step="last">结果</button>
          </div>
          <div class="pc-status" role="status"><strong></strong><div></div></div>
          <div class="pc-guide"></div>
        </div>
      </div>
      <div class="pc-note"></div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const slider = find('input'), svg = find('svg')
    const defaults = {gates: 'open', toll: 1, k: 1, mode: 'dijkstra'}
    const state = {...defaults}
    let results

    function draw() {
      const {gates, mode, k} = state, run = results[mode]
      const i = Number(slider.value), done = i === run.pops
      const frame = run.frames[i], {current, waiting} = frame
      const path = done ? run.path : frame.path
      const active = done ? run.end : current?.n
      const count = `${i} / ${run.pops}`
      el.dataset.pop = String(i)
      find('.pc-readout strong').textContent = names[mode] + ' 出队回放'
      find('.pc-readout span').textContent = count
      slider.setAttribute('aria-valuetext', `已出队 ${i} 次，共 ${run.pops} 次`)
      for (const b of el.querySelectorAll('[data-step]')) {
        b.disabled = ['first', 'prev'].includes(b.dataset.step) ? !i : done
      }
      let headline, detail
      if (!current) {
        headline = '起点 S 已入队，花费为 0'
        detail = '每次取出一格，按右、上、下、左检查邻格。取出 G 就停止。'
      } else if (done && !run.reached) {
        headline = `队列已空，部分终点为 ${coord(run.end)}`
        detail = `最后取出 ${coord(current.n)}。连线指向另外选出的停靠格，距 G 还有 ${distance(run.end)} 格。`
      } else {
        const {n, g, f} = current
        headline = `${done ? '到达 G' : '取出'} ${coord(n)} · ${path.length - 1} 步，花 ${g} 点`
        detail = mode === 'astar' ? `f = ${g} + ${k} × ${distance(n)} = ${f}。` :
          mode === 'bfs' ? '先入队的格子先取出。' : '优先取出累计花费最小的格子。'
        const tied = run.frames[i - 1].waiting[1]
        if (mode === 'astar' && n === bridge && tied?.f === f && tied.g < g) {
          detail += `与 ${coord(tied.n)} 同分，桥格的 g 更大（${g} > ${tied.g}），先出队。`
        } else if (!done) detail += `接下来取 ${coord(waiting[0].n)}。`
        else detail += `仍有 ${waiting.length} 格待取，搜索结束。`
      }
      find('.pc-status strong').textContent = headline
      find('.pc-status div').textContent = detail
      svg.innerHTML = drawing(gates, frame, path, active)
      svg.setAttribute('aria-label', `${names[mode]}，${headline}。${path.length ? '路径为 ' + path.map(coord).join(' → ') : '尚未开始'}`)
    }

    function refresh() {
      const {gates, toll, mode, k} = state
      results = {}
      for (const key of Object.keys(names)) {
        const run = results[key] = search(key, state)
        const card = find(`[data-mode="${key}"]`)
        card.querySelector('span').textContent = run.reached ? `${run.hops} 步 · ${run.bill} 点` : 'G 不可达'
        const via = run.reached ? (run.path.includes(bridge) ? '过桥' : '上门') + ' · ' : ''
        card.querySelector('small').textContent = `${via}出队 ${run.pops}`
      }
      for (const key of Object.keys(state)) {
        el.dataset[key] = state[key]
        for (const button of el.querySelectorAll(`[data-${key}]`)) {
          button.setAttribute('aria-pressed', String(button.dataset[key] === String(state[key])))
          if (key === 'toll') button.disabled = gates !== 'open'
        }
      }
      const crossing = gates === 'open' ? `进桥 B 花 ${toll} 点` : '桥 B 已收起'
      const rule = mode === 'astar' ? `A* 按 g + ${k} × 到 G 的横纵格数之和排序。` : ''
      find('.pc-guide').textContent = `格内数字为从 S 出发的累计花费 g。${crossing}，其他可走格每次进入花 1 点。${rule}`
      find('.pc-note').textContent = lesson(state, results)
      slider.max = results[mode].pops
      slider.value = slider.max
      draw()
    }
    slider.oninput = draw
    for (const button of el.querySelectorAll('button')) button.onclick = () => {
      const d = button.dataset
      if (d.step) {
        const at = Number(slider.value)
        slider.value = {first: 0, prev: at - 1, next: at + 1, last: slider.max}[d.step]
        draw()
        return
      }
      if (d.reset !== undefined) Object.assign(state, defaults)
      if (d.toll) state.toll = Number(d.toll)
      if (d.gates) state.gates = d.gates
      if (d.mode) state.mode = d.mode
      if (d.k) Object.assign(state, {k: Number(d.k), mode: 'astar'})
      refresh()
    }
    refresh()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="path-cost"]').forEach(mount)
})()

;(() => {
  // WaveDirector / harbor.csv，按 02Pressure.cs 和 03Pace.cs 的顺序逐秒复算。
  const phases = { Build: '增援', Drain: '停派', Rest: '休息' }

  function update(previous, hit, busy) {
    const carry = busy ? previous : Math.max(0, previous - 20)
    return { previous, hit, busy, score: Math.min(100, carry + 2 * hit) }
  }

  function replay(high, pause, interrupt) {
    const hitsA = { 1: 12, 2: 18 }
    const hitsB = { 3: 6, 11: 9, 12: 8 }
    if (interrupt) hitsB[7] = 1
    let a = 0, b = 0, phase = 'Build', resumeAt = -1
    return Array.from({length: 15}, (_, t) => {
      const A = update(a, hitsA[t] || 0, t >= 1 && t <= 4)
      const B = update(b, hitsB[t] || 0, t in hitsB)
      a = A.score
      b = B.score
      const peak = Math.max(a, b)
      const quiet = !A.busy && !B.busy && peak <= 20
      const before = phase
      const expired = before === 'Rest' && t >= resumeAt
      if (phase === 'Build' && peak >= high) {
        phase = 'Drain'
      } else if (phase === 'Drain' && quiet) {
        phase = 'Rest'
        resumeAt = t + pause
      } else if (phase === 'Rest' && !quiet) {
        phase = 'Drain'
        resumeAt = -1
      } else if (expired) {
        phase = 'Build'
        resumeAt = -1
      }
      const due = t % 2 === 0
      return { t, A, B, peak, before, phase, expired, resumeAt, due, proposal: due && phase === 'Build' }
    })
  }

  function explain(step, high, pause) {
    const { t, peak, before, phase, resumeAt, due } = step
    if (phase === 'Drain') {
      if (before === 'Build') return `压力 ${peak} 达到阈值 ${high}，当秒停派。即使到了偶数秒，也不再提议。`
      if (step.expired) return `休息原定本秒结束，但 B 同时受伤 ${step.B.hit} 点。先检查交战，再检查到期，所以直接回到停派阶段。`
      if (before === 'Rest') return `压力只有 ${peak}，但 B 重新交战，原定的休息结束时间作废。等全员脱战且压力不超过 20，再重新计时。`
      if (step.A.busy || step.B.busy) return '仍有人交战。要等全员脱战，且队伍压力降到 20 或以下，才能开始休息。'
      return `两人都已脱战，压力 ${peak} 仍高于 20，继续停派。`
    }
    if (phase === 'Rest') {
      if (before === 'Drain') return `两人都已脱战，压力 ${peak} ≤ 20。从第 ${t} 秒起休息 ${pause} 秒，最早第 ${resumeAt} 秒恢复增援。`
      return `休息还剩 ${resumeAt - t} 秒。即使压力已降到 ${peak}，也要等到第 ${resumeAt} 秒才能恢复增援。`
    }
    const reason = before === 'Rest' ? '休息到期，当秒恢复增援。' : `压力 ${peak} 低于停派阈值 ${high}。`
    return reason + (due ? '正好是偶数秒，提出增援。' : '本秒是奇数秒，要等到下一个偶数秒再检查。')
  }

  function player(name, reading) {
    const { busy, previous, hit, score } = reading
    const sum = busy ? `${previous} + 2 × ${hit}` : `max(0, ${previous} − 20)`
    return `<div><b>${name} · ${busy ? '交战，受伤 ' + hit : '脱战'}</b><span>${sum} = <b>${score}</b></span></div>`
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'wave-pressure'
    el.setAttribute('aria-label', '逐秒查看队伍压力与增援提议')
    el.innerHTML = `
      <div class="wp-settings">
        <div role="group" aria-label="停派阈值">停派阈值
          <button type="button" data-threshold="60">60</button>
          <button type="button" data-threshold="61">61</button>
        </div>
        <div role="group" aria-label="休息时长">休息
          <button type="button" data-rest="3">3 秒</button>
          <button type="button" data-rest="2">2 秒</button>
        </div>
        <button type="button" data-reset>重置</button>
      </div>
      <label class="wp-interrupt"><input type="checkbox">第 7 秒让 B 再受伤 1 点，重新交战</label>
      <div class="wp-head"><strong>队伍压力取两人较高值</strong><span>点选一列查看该秒</span></div>
      <div class="wp-chart" role="img">
        <div class="wp-axis">
          <div><span class="wp-high"></span><span class="wp-low">20</span><span class="wp-zero">0</span></div>
          <span>秒</span><span>阶段</span><span>提议</span>
        </div>
        <div class="wp-track"></div>
      </div>
      <div class="wp-key">
        <span data-stage="Build">Build 增援</span><span data-stage="Drain">Drain 停派</span><span data-stage="Rest">Rest 休息</span>
        <span>✓ 提议　× 未提议　· 奇数秒</span>
      </div>
      <div class="wp-step">
        <button type="button" data-prev>上一秒</button>
        <input type="range" min="0" max="14" value="6" step="1" aria-label="查看第几秒">
        <button type="button" data-next>下一秒</button>
      </div>
      <div class="wp-report" role="status" aria-atomic="true">
        <div class="wp-current"></div>
        <div class="wp-players"></div>
        <div class="wp-reason"></div>
        <div class="wp-result"></div>
      </div>
      <div class="wp-note">只在偶数秒且处于 Build 时提议。实际生成还要检查预算和位置。</div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const slider = find('input[type=range]')
    const interrupt = find('input[type=checkbox]')
    const track = find('.wp-track')
    const options = el.querySelectorAll('[data-threshold], [data-rest]')
    let high = 60, pause = 3

    function draw() {
      const time = Number(slider.value)
      const tape = replay(high, pause, interrupt.checked)
      const step = tape[time]
      const times = tape.filter(s => s.proposal).map(s => s.t)
      const { A, B, phase, peak, proposal } = step
      Object.assign(el.dataset, { time, phase, pressure: peak, proposal, times: times.join(',') })
      for (const button of options) {
        const { threshold, rest } = button.dataset
        button.setAttribute('aria-pressed', String(threshold ? high === +threshold : pause === +rest))
      }
      slider.setAttribute('aria-valuetext', `第 ${time} 秒`)
      find('[data-prev]').disabled = time === 0
      find('[data-next]').disabled = time === tape.length - 1
      el.style.setProperty('--wp-high', high / 75 * 100 + '%')
      find('.wp-high').textContent = high
      track.innerHTML = tape.map(s => `
        <div class="wp-tick" data-t="${s.t}" aria-current="${s.t === time}">
          <div class="wp-well"><div class="wp-bar" style="height:${s.peak / 75 * 100}%"><span>${s.peak || ''}</span></div></div>
          <span class="wp-time">${s.t}</span>
          <span class="wp-stage" data-stage="${s.phase}">${s.phase[0]}</span>
          <span class="wp-mark" data-yes="${s.proposal}">${s.proposal ? '✓' : s.due ? '×' : '·'}</span>
        </div>`).join('')
      find('.wp-chart').setAttribute('aria-label', `从第 0 到第 14 秒，队伍压力依次为 ${tape.map(s => s.peak).join('、')}。停派阈值 ${high}，休息 ${pause} 秒。用滑杆逐秒查看阶段和提议。`)
      find('.wp-current').innerHTML = `<strong>第 ${time} 秒</strong><span>队伍压力 <b>${peak}</b></span>
        <b data-stage="${phase}">${phases[phase]} ${phase}</b><b>${proposal ? '提出增援' : '不提议'}</b>`
      find('.wp-players').innerHTML = player('A', A) + player('B', B)
      find('.wp-reason').textContent = explain(step, high, pause)
      find('.wp-result').textContent = `共 ${times.length} 次提议，出现在第 ${times.join('、')} 秒。`
    }

    function seek(time) {
      slider.value = String(time)
      draw()
    }
    for (const button of options) button.onclick = () => {
      if (button.dataset.threshold) high = Number(button.dataset.threshold)
      else pause = Number(button.dataset.rest)
      draw()
    }
    slider.oninput = draw
    interrupt.onchange = draw
    track.onclick = event => {
      const tick = event.target.closest('[data-t]')
      if (tick) seek(tick.dataset.t)
    }
    find('[data-prev]').onclick = () => seek(Number(slider.value) - 1)
    find('[data-next]').onclick = () => seek(Number(slider.value) + 1)
    find('[data-reset]').onclick = () => {
      high = 60
      pause = 3
      interrupt.checked = false
      seek(6)
    }
    draw()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="wave-pressure"]').forEach(mount)
})()

;(() => {
  const f = Math.fround
  const cm = value => String(Number((value * 100).toFixed(5)))
  const methods = [
    ['early', '先转单精度再相减'],
    ['late', '先用双精度相减再转单精度'],
    ['sum', '逐步累加单精度世界坐标']
  ]

  function sample(base) {
    // 前两条曲线每步都从双精度位置取样。只有第三条沿用上一步存下的单精度位置。
    let stored = f(base)
    return Array.from({ length: 11 }, (_, i) => {
      const x = base + i * 0.01
      if (i) stored = f(stored + f(0.01))
      return { x, early: f(f(x) - f(base)), late: f(x - base), sum: f(stored - f(base)) }
    })
  }

  function marker(key, current = false) {
    const size = current ? 6 : 3
    if (key === 'early') return `<rect x="${-size}" y="${-size}" width="${2 * size}" height="${2 * size}" rx="1"/>`
    if (key === 'late') return `<circle r="${size}"/>`
    const r = size + 2
    return `<path d="M0 ${-r} L${r} ${r * 0.75} H${-r} Z"/>`
  }

  function plot(points, step, keys) {
    const x = i => i * 10 + '%'
    const y = meters => (1 - meters / 0.125) * 100 + '%'
    let svg = ''
    for (let n = 0; n <= 4; n++) {
      const height = y(n / 32)
      svg += `<line class="os-grid" y1="${height}" y2="${height}" x2="100%"/>
        <text x="-12" y="${height}" dy="4" text-anchor="end">${n * 3.125}</text>`
    }
    for (let i = 0; i <= 10; i++) {
      const focus = i === step
      svg += `<line class="${focus ? 'os-guide' : 'os-grid'}" x1="${x(i)}" x2="${x(i)}" y2="100%"/>
        <text class="${focus ? 'os-selected' : i % 2 ? 'os-odd' : ''}" x="${x(i)}" y="100%" dy="24" text-anchor="middle">${i}</text>`
    }
    // 仅连接离散采样点。重合时，空心方框和三角仍能包住实心圆。
    for (const key of keys) {
      svg += `<g class="os-${key}">`
      points.forEach((point, i) => {
        if (i) svg += `<line x1="${x(i - 1)}" y1="${y(points[i - 1][key])}" x2="${x(i)}" y2="${y(point[key])}"/>`
      })
      svg += '</g>'
    }
    for (const key of keys) {
      points.forEach((point, i) => {
        svg += `<svg class="os-${key}" x="${x(i)}" y="${y(point[key])}" width="1" height="1" overflow="visible">${marker(key, i === step)}</svg>`
      })
    }
    return svg
  }

  function explain(base, points, step, compare) {
    const here = points[step], last = points[Math.max(0, step - 1)]
    if (!base) return '在原点附近，单精度足以分出这 10 步。图中数值经过舍入，曲线重合也可能有微小误差。换到 1000000 米试试。'
    const gap = 2 ** (Math.floor(Math.log2(base)) - 23)
    const interval = '从相机向右，单精度世界坐标每隔 ' + cm(gap) + ' cm 才有一个可取值。'
    let detail
    if (!step) detail = '浮标和相机重合。向前走一步，看看 1 cm 能否跨过半个间隔。'
    else if (here.early === 0) detail = '浮标只走了 ' + step + ' cm，还没越过中点 ' + cm(gap / 2) + ' cm，转成单精度后和相机同坐标。'
    else if (here.early === last.early) detail = '前后两步都舍入到 ' + f(here.x) + ' 米，这一步画面没动。'
    else {
      const delta = here.early - last.early
      const why = gap < 0.01 ? '这一步跳了 ' + delta / gap + ' 格。' : '这一步跨过了相邻值的中点。'
      detail = why + '先转单精度会移动 ' + cm(delta) + ' px，先相减约移动 1 px。'
    }
    if (compare && step) detail += gap / 2 > 0.01
      ? '逐步累加时，每次加的 1 cm 都被舍掉，下一步仍从原处出发。'
      : '逐步累加时，每次都从舍入后的位置出发，误差会累积。'
    return interval + detail
  }

  function mount(host) {
    const root = host.ownerDocument.createElement('section')
    root.className = 'origin-step'
    root.innerHTML = `
      <div class="os-row">
        <label>相机 X（米）<select aria-label="相机 X 坐标，单位米">
          <option>0</option><option>65536</option><option selected>1000000</option><option>1048576</option>
        </select></label>
        <button type="button" data-reset>重置</button>
      </div>
      <div class="os-row os-controls">
        <label>第 <b></b> 步<input type="range" min="0" max="10" step="1" value="3" aria-label="浮标移动步数"></label>
        <button type="button" data-prev>上一步</button>
        <button type="button" data-next>下一步</button>
      </div>
      <div class="os-graph">
        <div class="os-row"><span>相对位置（cm）</span><span>步数 →</span></div>
        <div class="os-plot"><svg role="img"></svg></div>
      </div>
      <div class="os-scale">每步向右 1 cm，按 100 px/m 应移动 1 px。</div>
      <div class="os-results">
        ${methods.map(([key, title]) => `
          <div class="os-result os-${key}">
            <strong><svg viewBox="-10 -10 20 20" aria-hidden="true">${marker(key, true)}</svg>${title}</strong>
            <span class="os-equation"></span>
            <b></b><span class="os-delta"></span>
          </div>`).join('')}
      </div>
      <label class="os-option"><input type="checkbox">对比逐步累加 0.01 米的轨迹</label>
      <div class="os-note" role="status"></div>`
    host.append(root)
    const get = selector => root.querySelector(selector)
    const baseInput = get('select'), slider = get('input[type=range]'), compare = get('input[type=checkbox]')
    const prev = get('[data-prev]'), next = get('[data-next]'), chart = get('.os-plot > svg')
    function draw() {
      const base = Number(baseInput.value), step = Number(slider.value)
      const points = sample(base), now = points[step], before = points[Math.max(0, step - 1)]
      Object.assign(root.dataset, { base, step, early: cm(now.early), late: cm(now.late), sum: cm(now.sum) })
      get('.os-controls b').textContent = step
      slider.setAttribute('aria-valuetext', '第 ' + step + ' 步，共 10 步')
      prev.disabled = step === 0
      next.disabled = step === 10
      get('.os-result.os-sum').hidden = !compare.checked
      const visible = methods.slice(0, compare.checked ? 3 : 2)
      const coords = { early: f(now.x), late: now.x.toFixed(2), sum: f(base + now.sum) }
      const summary = []
      for (const [key, name] of visible) {
        const row = get('.os-result.os-' + key)
        const value = cm(now[key]) + ' cm'
        const world = key === 'late' ? coords[key] : Number(coords[key].toFixed(7))
        row.querySelector('.os-equation').textContent = '(' + world + ' − ' + base + ') m'
        row.querySelector('b').textContent = value
        row.querySelector('.os-delta').textContent = '本步 ' + cm(now[key] - before[key]) + ' px'
        summary.push(name + '为 ' + value)
      }
      chart.innerHTML = plot(points, step, visible.map(([key]) => key))
      const result = '第 ' + step + ' 步，' + summary.join('，') + '。'
      chart.setAttribute('aria-label', '横轴为移动步数，纵轴为相对位置。' + result)
      const note = get('.os-note')
      note.innerHTML = '<span></span>'
      note.firstChild.textContent = result
      note.append(explain(base, points, step, compare.checked))
    }
    slider.oninput = baseInput.onchange = compare.onchange = draw
    prev.onclick = () => { slider.stepDown(); draw() }
    next.onclick = () => { slider.stepUp(); draw() }
    get('[data-reset]').onclick = () => {
      baseInput.value = '1000000'
      slider.value = '3'
      compare.checked = false
      draw()
    }
    get('.os-graph').onclick = event => {
      const box = chart.getBoundingClientRect()
      slider.value = String(Math.round((event.clientX - box.left) * 10 / box.width))
      draw()
    }
    draw()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="origin-step"]').forEach(mount)
})()

// Top-down slice of ShoulderCam's final pose. All points use [X, Z] in metres.
;(() => {
  const lens = [0.8, -4], near = [lens[0], lens[1] + 0.1]
  const pivot = [0, 0], muzzle = [0, 0.5]
  const target = { name: '靶箱', min: [0.4, 10.5], max: [1.2, 11.5] }
  const at = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t)
  const fmt = n => n.toFixed(2).replace('-', '−')
  const point = p => '(' + p.map(fmt).join(', ') + ')'

  // Intersect the closed segment with each box. Touching a corner counts.
  function firstHit(a, b, boxes) {
    let hit = { name: '无', p: b, t: Infinity }
    for (const { name, min, max } of boxes) {
      let enter = 0, exit = 1
      for (let i = 0; i < 2; i++) {
        const d = b[i] - a[i]
        if (d === 0) {
          if (a[i] < min[i] || a[i] > max[i]) exit = -1
          continue
        }
        const u = (min[i] - a[i]) / d, v = (max[i] - a[i]) / d
        enter = Math.max(enter, Math.min(u, v))
        exit = Math.min(exit, Math.max(u, v))
      }
      if (enter <= exit + 1e-12 && enter < hit.t) hit = { name, p: at(a, b, enter), t: enter }
    }
    return hit
  }

  function trace(cm) {
    const wall = { name: '墙', min: [(cm - 30) / 100, 2.5], max: [(cm + 30) / 100, 3] }
    const boxes = [wall, target]
    const aim = firstHit(near, [near[0], near[1] + 50], boxes)
    const impact = firstHit(muzzle, aim.p, boxes)
    const gunAt = z => at(muzzle, aim.p, (z - muzzle[1]) / (aim.p[1] - muzzle[1]))
    return { wall, aim, impact, gunAt, blocked: impact.name === wall.name }
  }

  const line = (cls, a, b) => `<path class="sr-${cls}" d="M${a} L${b}"/>`
  const ring = ([x, y], r, cls) => `<circle cx="${x}" cy="${y}" r="${r}" class="sr-${cls}"/>`
  const mark = ([x, y]) => `<path class="sr-impact" d="M${x - 4} ${y - 4}l8 8m0 -8l-8 8"/>`
  const arrow = ([x, y], cls) => `<path class="sr-${cls}" d="M${x} ${y - 5}l4 9 -4 -2 -4 2Z"/>`
  function box(project, { min, max }, cls) {
    const [x, bottom] = project(min), [right, y] = project(max)
    return `<rect class="sr-${cls}" x="${x}" y="${y}" width="${right - x}" height="${bottom - y}"/>`
  }

  function overview({ wall, aim, impact, blocked }) {
    const map = ([x, z]) => [88 + x * 68, 201 - z * 15.5]
    const eye = map(near), gun = map(muzzle), end = map(impact.p), goal = map(aim.p)
    return `<path class="sr-grid" d="M20 15v248 M88 15v248 M156 15v248
      M9 46h168 M9 77h168 M9 108h168 M9 139h168 M9 170h168 M9 201h168 M9 232h168 M9 263h168"/>
      ${box(map, target, 'target')}
      ${box(map, wall, 'wall')}
      ${box(map, { min: [-0.9, 2.2], max: [1, 3.2] }, 'frame')}
      <path class="sr-leader" d="M51 30H108 M46 134l12 15 M48 184l40 9 M48 220l40 -19 M82 263h48"/>
      <text x="11" y="35">靶箱</text><text x="11" y="138">近墙</text>
      <text x="11" y="189">枪口</text><text x="11" y="225">支点</text>
      <text x="11" y="268">右肩相机</text>
      <path class="sr-axis" d="M23 78v24h25m-5 -4l5 4 -5 4M19 83l4 -5 4 5"/>
      <text x="12" y="70">+Z</text><text x="52" y="107">+X</text>
      ${line('sight', eye, goal)}
      ${arrow(map([near[0], 5.2]), 'teal')}
      ${blocked ? line('extension', end, goal) : ''}
      ${line('shot', gun, end)}
      ${ring(map(pivot), 3, 'pivot')}
      ${ring(gun, 3.6, 'muzzle')}
      <g transform="translate(${map(lens)})">
        <path class="sr-lens" d="M-8 6V-2h16v8ZM-4 -2l-2 -4H6L4 -2"/>
      </g>
      ${ring(goal, 8, 'goal')}
      ${mark(end)}`
  }

  function closeup({ wall, gunAt, impact, blocked }) {
    const map = ([x, z]) => [149 + x * 130, 436 - z * 130]
    const bottom = 2.2, top = 3.2
    let grid = ''
    for (let i = -4; i <= 5; i++) {
      const x = map([i / 5, 0])[0]
      grid += line('grid', [x, 20], [x, 150])
      if (i % 2 === 0) grid += `<text x="${x}" y="172" text-anchor="middle">${i / 5}</text>`
    }
    for (let i = 22; i <= 32; i++) {
      const y = map([0, i / 10])[1]
      grid += line(i === 25 ? 'front' : 'grid', [32, y], [279, y])
      if (i % 5 === 0) grid += `<text x="25" y="${y + 5}" text-anchor="end">${(i / 10).toFixed(1)}</text>`
    }
    const edge = map(gunAt(wall.min[1]))
    return `${grid}
      <text x="4" y="19">Z ↑</text><text x="277" y="172">X →</text>
      ${box(map, wall, 'wall')}
      <text x="${map(wall.min)[0] + 39}" y="84" text-anchor="middle">墙</text>
      ${line('sight', map([near[0], bottom]), map([near[0], top]))}
      ${arrow(map([near[0], 3.08]), 'teal')}
      ${blocked ? line('extension', map(impact.p), map(gunAt(top))) : ''}
      ${line('shot', map(gunAt(bottom)), map(blocked ? impact.p : gunAt(top)))}
      ${arrow(map(gunAt(2.32)), 'orange')}
      ${blocked ? mark(map(impact.p)) : ring(edge, 3.5, 'orange')}`
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'shoulder-ray'
    el.innerHTML = `
      <div class="sr-controls">
        <label>墙中心 X <b></b><input type="range" min="-50" max="0" value="0" step="1" aria-label="墙中心 X 坐标"></label>
        <div role="group" aria-label="每次移动一厘米">
          <button type="button" data-step="-1" aria-label="向左移 1 厘米">−1 cm</button>
          <button type="button" data-step="1" aria-label="向右移 1 厘米">+1 cm</button>
        </div>
      </div>
      <div class="sr-stops" role="group" aria-label="墙的位置">
        <button type="button" data-cm="-50">左移 0.5 m</button>
        <button type="button" data-cm="-14">左移 14 cm</button>
        <button type="button" data-cm="0" data-reset>重置</button>
      </div>
      <div class="sr-panels">
        <div class="sr-map"><strong>俯视 · Z 轴压缩</strong><svg viewBox="0 0 186 284" role="img"></svg></div>
        <div class="sr-results">
          <div><strong>① 相机虚线</strong>镜头 (0.8, −4)<br>近面起点 (0.8, −3.9)<b></b></div>
          <div><strong>② 枪口实线</strong>支点 (0, 0)<br>枪口起点 (0, 0.5)<b></b></div>
        </div>
        <div class="sr-zoom"><strong>近墙放大 · 等比例</strong><svg viewBox="0 0 310 183" role="img"></svg></div>
      </div>
      <div class="sr-key">坐标 (X, Z)，单位米，Y 固定为 1.6。靶上的圆环是瞄点，叉号是枪口射线的首个交点。</div>
      <div class="sr-note">到墙前缘时，枪口到瞄点的连线经过
        <span>X = 0.8 × (2.5 − 0.5) ÷ (10.5 − 0.5) = 0.16 m</span>。
        <div role="status"></div>
      </div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const slider = find('input'), steps = el.querySelectorAll('[data-step]'), stops = el.querySelectorAll('[data-cm]')
    const full = find('.sr-map svg'), detail = find('.sr-zoom svg')
    const [camera, gun] = el.querySelectorAll('.sr-results b')
    function draw() {
      const cm = Number(slider.value)
      const state = trace(cm)
      const { aim, impact, wall, gunAt, blocked } = state
      const delta = Math.round((gunAt(wall.min[1])[0] - wall.max[0]) * 100)
      const centre = fmt(cm / 100) + ' m'
      el.dataset.cm = slider.value
      el.dataset.aim = point(aim.p)
      el.dataset.impact = point(impact.p)
      el.dataset.hit = impact.name
      find('label b').textContent = centre
      slider.setAttribute('aria-valuetext', centre)
      for (const b of steps) b.disabled = cm + Number(b.dataset.step) < -50 || cm + Number(b.dataset.step) > 0
      for (const b of stops) b.setAttribute('aria-pressed', String(b.dataset.cm === slider.value))
      camera.textContent = aim.name + ' ' + point(aim.p)
      gun.textContent = impact.name + ' ' + point(impact.p)
      full.setAttribute('aria-label', '相机瞄准' + camera.textContent + '，枪口先击中' + gun.textContent)
      full.innerHTML = overview(state)
      detail.innerHTML = closeup(state)
      const extent = '墙的 X 范围为 [' + fmt(wall.min[0]) + ', ' + fmt(wall.max[0]) + '] m。'
      const result = !blocked
        ? `弹道从墙右侧通过，在前缘处与墙角水平相隔 ${delta} cm，最终击中靶箱。`
        : delta === 0
          ? '恰好擦到右下角，图中接触边界也算撞墙。再向左移 1 cm 试试。'
          : '弹道在墙前缘停止，细点线是延长线。试试把墙向左移到刚好擦边。'
      detail.setAttribute('aria-label', extent + result)
      find('[role=status]').textContent = extent + result
    }
    slider.oninput = draw
    for (const b of steps) b.onclick = () => { slider.stepUp(Number(b.dataset.step)); draw() }
    for (const b of stops) b.onclick = () => { slider.value = b.dataset.cm; draw() }
    draw()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="shoulder-ray"]').forEach(mount)
})()

// FootRig 的侧视截面。髋在原点，目标沿 −Y 移动，极点位于 ±Z。
;(() => {
  const bone = 0.5
  const fixed = n => n.toFixed(3)
  const signed = n => (n < 0 ? '−' : n > 0 ? '+' : '') + fixed(Math.abs(n))

  function solve(target, pole) {
    const reach = Math.min(target, 2 * bone)
    // 两骨等长，膝在髋踝连线的垂直平分面上。
    const drop = reach / 2
    const z = pole * Math.sqrt(Math.max(0, bone * bone - drop * drop))
    return { target, pole, reach, drop, z, gap: target - reach }
  }

  function sideView({ target, pole, reach, drop, z, gap }) {
    const origin = 160, hip = 42, scale = 200
    const knee = origin + z * scale, y = hip + drop * scale
    const ankle = hip + reach * scale, goal = hip + target * scale
    const mirror = 2 * origin - knee
    const labelSide = z < 0 ? -1 : 1
    let grid = ''
    for (let i = 0; i <= 6; i++) grid += `M40 ${hip + i * 40}h240 M${40 + i * 40} ${hip}v240 `
    return `
      <path class="lr-grid" d="${grid}" />
      <text class="lr-side" x="15" y="23">← 身后 −Z</text>
      <text class="lr-side" x="305" y="23" text-anchor="end">+Z 身前 →</text>
      <text x="160" y="23" text-anchor="middle">髋 R</text>
      <path class="lr-axis" d="M160 42V282 M24 242H${gap ? 213 : 296}" />
      <text class="lr-side" x="16" y="235">伸直 1 m</text>
      <g transform="translate(160 42) scale(${pole} 1)">
        <path class="lr-arrow" d="M15 0H54 M46 -5L54 0L46 5"/>
      </g>
      <text class="lr-highlight" x="${origin + pole * 102}" y="47" text-anchor="middle">P.z = ${pole > 0 ? '+' : '−'}1 m</text>
      ${z ? `
        <path class="lr-alt" d="M160 42L${mirror} ${y}L160 ${ankle}" />
        <circle class="lr-alt-knee" cx="${mirror}" cy="${y}" r="5" />
        <path class="lr-plane" d="M160 42L${knee} ${y}L160 ${ankle}Z" />
        <path class="lr-offset" d="M160 ${y}H${knee} M160 ${y - 8}h${8 * pole}v8" />` : ''}
      ${gap ? `<path class="lr-gap" d="M160 ${ankle}V${goal}" />` : ''}
      <path class="lr-bones" d="M160 42L${knee} ${y}L160 ${ankle}" />
      <circle class="lr-joint" cx="160" cy="42" r="7" />
      <circle class="lr-knee" cx="${knee}" cy="${y}" r="7" />
      <text x="${knee + labelSide * 15}" y="${y + 5}" text-anchor="${labelSide > 0 ? 'start' : 'end'}">膝 K</text>
      <circle class="lr-joint" cx="160" cy="${ankle}" r="6" />
      <path class="lr-target" d="M160 ${goal - 12}l12 12-12 12-12-12Z" />
      ${gap ? `
        <text x="180" y="${ankle - 6}">脚踝</text>
        <text class="lr-warn" x="140" y="${goal + 13}" text-anchor="end">目标 T</text>
        <path class="lr-bracket" d="M207 ${ankle}h6V${goal}h-6" />
        <text class="lr-warn" x="221" y="${(ankle + goal) / 2 + 5}">差 ${gap.toFixed(2)} m</text>` :
        `<text x="160" y="${ankle + 32}" text-anchor="middle">脚踝 = 目标 T</text>`}
    `
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'leg-reach'
    el.innerHTML = `
      <div class="lr-head">
        <strong>大腿和小腿各 0.5 m</strong>
        <button type="button" data-reset>重置</button>
      </div>
      <div class="lr-main">
        <div class="lr-controls">
          <div class="lr-poles" role="group" aria-label="极点位置">
            <span>极点 P</span>
            <button type="button" data-pole="1">身前 +Z</button>
            <button type="button" data-pole="-1">身后 −Z</button>
          </div>
          <label>
            <span>目标 T 在髋下方 <b></b></span>
            <input type="range" min="40" max="120" step="1" value="80" aria-label="目标与髋的垂直距离">
          </label>
          <div class="lr-presets" role="group" aria-label="常用目标距离">
            <button type="button" data-cm="80">0.8 m</button>
            <button type="button" data-cm="100">1.0 m</button>
            <button type="button" data-cm="120">1.2 m</button>
          </div>
        </div>
        <div class="lr-plot">
          <svg viewBox="0 0 320 310" role="img"></svg>
          <div class="lr-key">侧视，+Y 向上。每格 0.2 m。<br>○ 脚踝　◇ 目标　<span></span></div>
        </div>
        <div class="lr-values">
          <div>膝盖下降 <b data-n="drop"></b></div>
          <div>膝盖前后偏移 Z <b data-n="z"></b></div>
          <div>脚踝下降 <b data-n="reach"></b></div>
          <div>离目标还差 <b data-n="gap"></b></div>
        </div>
      </div>
      <div class="lr-note" role="status"></div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const slider = find('input'), svg = find('svg')
    const poles = el.querySelectorAll('[data-pole]'), presets = el.querySelectorAll('[data-cm]')
    let pole = 1

    function draw() {
      const state = solve(Number(slider.value) / 100, pole)
      const { target, reach, drop, z, gap } = state
      const distance = target.toFixed(2) + ' m'
      find('label b').textContent = distance
      slider.setAttribute('aria-valuetext', distance)
      for (const button of poles) button.setAttribute('aria-pressed', String(Number(button.dataset.pole) === pole))
      for (const button of presets) button.setAttribute('aria-pressed', String(button.dataset.cm === slider.value))
      for (const key of ['drop', 'z', 'reach', 'gap']) {
        el.dataset[key] = fixed(state[key])
        find(`[data-n="${key}"]`).textContent = (key === 'z' ? signed(z) : fixed(state[key])) + ' m'
      }
      el.dataset.target = fixed(target)
      el.dataset.pole = String(pole)
      el.dataset.short = String(gap > 0)
      svg.innerHTML = sideView(state)
      svg.setAttribute('aria-label', `极点在身${pole > 0 ? '前' : '后'}，膝盖坐标 (0, −${fixed(drop)}, ${signed(z)})，脚踝在髋下方 ${fixed(reach)} 米，离目标还差 ${fixed(gap)} 米。`)
      find('.lr-key span').textContent = z ? '虚线为另一种弯法' : '两种弯法重合'
      find('.lr-note').textContent = gap > 0
        ? `腿已伸直，脚踝只能下降 1 m，还差 ${gap.toFixed(2)} m。换极点也够不到更远的目标。`
        : !z ? '脚踝刚好够到目标。髋、膝、踝排成直线，切换极点也不会改变膝的位置。'
          : `两段等长，膝盖位于髋和踝的中间高度，向${pole > 0 ? '前' : '后'}偏 ${fixed(Math.abs(z))} m。切换极点，膝盖换到另一侧，脚踝仍在目标上。`
    }
    slider.oninput = draw
    for (const button of poles) button.onclick = () => { pole = Number(button.dataset.pole); draw() }
    for (const button of presets) button.onclick = () => { slider.value = button.dataset.cm; draw() }
    find('[data-reset]').onclick = () => { pole = 1; slider.value = '80'; draw() }
    draw()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="leg-reach"]').forEach(mount)
})()

;(() => {
  const heights = [40, 72, 48, 64, 40, 56]
  const viewHeight = 96
  const id = i => i + 101

  function cumulative(rows) {
    const edges = [0]
    for (const h of rows) edges.push(edges[edges.length - 1] + h)
    return edges
  }

  const initial = cumulative(heights)
  const estimated = cumulative(heights.map(() => 40))
  const limit = initial[heights.length] - viewHeight

  // Two half-open intervals that only touch have no visible pixels in common.
  function visible(edges, top) {
    const rows = []
    for (let i = 0; i < edges.length - 1; i++) {
      const start = Math.max(top, edges[i])
      const end = Math.min(top + viewHeight, edges[i + 1])
      if (start < end) rows.push({i, start, size: end - start})
    }
    return rows
  }

  function lane(edges, rows, actual) {
    const x = actual ? 32 : 180
    const axis = actual ? 26 : 284
    const side = actual ? 'end' : 'start'
    let shapes = `<text class="rw-title" x="${x + 49}" y="-24">${actual ? '实际行高' : '固定 40 px'}</text>`
    for (const [i, y] of edges.entries()) {
      shapes += `<text class="rw-tick" x="${axis}" y="${y + 4}" text-anchor="${side}">${y}</text>`
      if (i === heights.length) break
      const h = edges[i + 1] - y
      const part = rows.find(r => r.i === i)
      shapes += `<rect class="rw-track" x="${x}" y="${y}" width="98" height="${h}" />`
      if (part) {
        shapes += `<rect class="rw-fill" x="${x}" y="${part.start}" width="98" height="${part.size}" />
          <rect class="rw-edge" x="${actual ? x + 93 : x}" y="${part.start}" width="5" height="${part.size}" />`
      }
      shapes += `<text class="${part ? 'rw-hit' : 'rw-id'}" x="${x + 49}" y="${y + h / 2 + 5}">${id(i)}</text>`
    }
    return `<g class="${actual ? 'rw-real' : 'rw-fixed'}">${shapes}</g>`
  }

  function draw(edges, real, fixed, top) {
    const boundary = y => `<g transform="translate(155 ${y})">
      <path d="M-34 0H34" /><rect x="-18" y="-10" width="36" height="20" rx="5" />
      <text y="4">${y}</text></g>`
    return `<g transform="translate(0 42)">
      ${lane(edges, real, true)}${lane(estimated, fixed, false)}
      <g class="rw-window">
        <path class="rw-brace" d="M155 ${top}v${viewHeight}" />
        ${boundary(top)}${boundary(top + viewHeight)}
      </g></g>`
  }

  const list = rows => rows.map(r => id(r.i)).join('、')
  function compare(real, fixed) {
    if (!fixed.length) return '固定行高把列表总长算成了 240 px。在同一偏移处，六行都已超出视口。'
    const diff = (a, b) => list(a.filter(r => !b.some(other => other.i === r.i)))
    const lost = diff(real, fixed), extra = diff(fixed, real)
    if (!lost && !extra) return '两边行号恰好相同。再向下滚动，看看哪一边先换行。'
    return '固定行高会' + [lost && '漏掉 ' + lost + ' 号', extra && '多算 ' + extra + ' 号'].filter(Boolean).join('，') + '。'
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'row-window'
    el.setAttribute('aria-label', '背包列表的可见范围')
    el.innerHTML = `
      <div class="rw-scroll">
        <span>起始偏移 <b data-start></b></span>
        <div class="rw-range">
          <button type="button" data-step="-1" aria-label="起始偏移减少 1 像素">−1</button>
          <input type="range" min="0" max="${limit}" step="1" value="88" aria-label="首行增高前的滚动偏移">
          <button type="button" data-step="1" aria-label="起始偏移增加 1 像素">+1</button>
        </div>
        <div class="rw-jump" role="group" aria-label="跳到指定偏移，单位为像素">
          <button type="button" data-at="64">64</button>
          <button type="button" data-at="88">88</button>
          <button type="button" data-at="112">112</button>
          <button type="button" data-reset>重置</button>
        </div>
      </div>
      <div class="rw-options">
        <label><input type="checkbox" data-grow>首行增高 32 px</label>
        <label><input type="checkbox" data-pin checked>锚定首个可见行</label>
      </div>
      <div class="rw-body">
        <div class="rw-summary" role="status" aria-atomic="true">
          <strong data-window></strong>
          <div class="rw-line rw-real">实际可见 <b data-actual></b></div>
          <div class="rw-line rw-fixed">固定估算 <b data-guess></b></div>
          <div data-diff></div>
        </div>
        <div class="rw-picture">
          <svg viewBox="0 0 310 410" role="img"></svg>
          <div>两侧从上到下标出累计高度，中间标出视口的上下边界。单位为像素。</div>
        </div>
        <div class="rw-detail">
          <strong>顶边落在哪一行？</strong>
          <div data-anchor></div>
          <strong>哪几行占满了 96 px？</strong>
          <div data-parts role="list"></div>
          <div data-edge></div>
        </div>
      </div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const set = (name, value) => {
      find('[data-' + name + ']').textContent = value.replace(/ (px|号)/g, '\u00a0$1')
    }
    const slider = find('input[type=range]'), grow = find('[data-grow]'), pin = find('[data-pin]')
    const jumps = el.querySelectorAll('[data-at]')
    const steps = el.querySelectorAll('[data-step]')
    const svg = find('svg')

    function render() {
      const start = Number(slider.value)
      const anchor = visible(initial, start)[0].i
      const inside = start - initial[anchor]
      const edges = cumulative([heights[0] + (grow.checked ? 32 : 0), ...heights.slice(1)])
      const top = pin.checked ? edges[anchor] + inside : start
      const bottom = top + viewHeight
      const real = visible(edges, top), fixed = visible(estimated, top)
      const first = real[0].i, last = real[real.length - 1].i
      const interval = `[${top}, ${bottom})`

      set('start', start + ' px')
      slider.setAttribute('aria-valuetext', start + ' 像素')
      for (const btn of jumps) btn.setAttribute('aria-pressed', String(btn.dataset.at === slider.value))
      for (const btn of steps) btn.disabled = Number(btn.dataset.step) < 0 ? start === 0 : start === limit
      el.dataset.offset = String(top)
      el.dataset.inside = String(top - edges[first])
      el.dataset.visible = list(real)
      el.dataset.fixed = list(fixed)
      set('window', '视口 ' + interval + ' px')
      set('actual', list(real))
      set('guess', list(fixed) || '无')
      set('diff', compare(real, fixed))
      svg.setAttribute('aria-label', `视口 ${interval}。实际行边界为 ${edges.join('、')} 像素。固定行高的边界为 ${estimated.join('、')} 像素。`)
      svg.innerHTML = draw(edges, real, fixed, top)

      let note = `${id(anchor)} 号从 ${initial[anchor]} px 开始。起始偏移落在该行内 ${start} − ${initial[anchor]} = ${inside} px 处。`
      if (!grow.checked) {
        note += '试着增高首行，再切换锚定。'
      } else if (anchor === 0) {
        note += '增高的是这一行本身，行顶仍在 0 px。'
      } else if (pin.checked) {
        note += `增高后，同一行从 ${edges[anchor]} px 开始。要保持行内位置，偏移应为 ${edges[anchor]} + ${inside} = ${top} px。`
      } else {
        note += `增高后仍用 ${start} px，顶边就落在 ${id(first)} 号行内 ${top - edges[first]} px 处。`
      }
      set('anchor', note)
      find('[data-parts]').innerHTML = real.map(r => `
        <div class="rw-part" role="listitem">
          <span>${id(r.i)} 号</span>
          <svg viewBox="0 0 ${viewHeight} 6" preserveAspectRatio="none" aria-hidden="true">
            <rect width="${r.size}" height="6" />
          </svg>
          <b>${r.size} px</b>
        </div>`).join('')
      if (bottom === edges[last + 1] && last + 1 < heights.length) {
        set('edge', `${id(last + 1)} 号恰好从 ${bottom} px 开始，只碰到底边。偏移再加 1 px，它才会露出。`)
      } else if (first > 0 && top === edges[first]) {
        set('edge', `${id(first - 1)} 号恰好在 ${top} px 结束，只碰到顶边，已经看不到了。`)
      } else {
        set('edge', '行底要低于视口顶边，行顶要高于视口底边。只碰到边界的行不计入。')
      }
    }
    slider.oninput = grow.onchange = pin.onchange = render
    for (const btn of jumps) btn.onclick = () => { slider.value = btn.dataset.at; render() }
    for (const btn of steps) btn.onclick = () => {
      slider.value = Number(slider.value) + Number(btn.dataset.step)
      render()
    }
    find('[data-reset]').onclick = () => {
      slider.value = '88'
      grow.checked = false
      pin.checked = true
      render()
    }
    render()
  }
  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="row-window"]').forEach(mount)
})()

// One fixed anchor, a 1 kg tip and a single taut distance constraint.
;(() => {
  const mm = m => (1000 * m).toFixed(6)
  const fixed = n => Math.abs(n) < 5e-10 ? '0' : n.toFixed(9)

  function solve(h) {
    const alpha = 1 / 3600
    const scaled = alpha / (h * h)
    // Work in extension from the 1 m rest length, positive downwards.
    let pbd = 10 * h * h, xpbd = pbd, lambda = 0
    const rows = [{pbd, xpbd, lambda}]
    for (let i = 1; i <= 4; i++) {
      const delta = (-xpbd - scaled * lambda) / (1 + scaled)
      pbd -= pbd * 0.5
      xpbd += delta
      lambda += delta
      rows.push({pbd, xpbd, lambda, delta})
    }
    return {rows, scaled}
  }

  function chart(rows, limit) {
    // The chart and its buttons share five equal columns. Keep markers round
    // on narrow layouts by scaling only the line segments with the SVG.
    const y = c => 100 * c / limit
    const trace = key => rows.map((r, i) => `${10 + 20 * i},${y(r[key])}`).join(' ')
    const dots = rows.map(({pbd, xpbd}, i) => {
      const same = Math.abs(pbd - xpbd) < 1e-12
      return `<div class="rs-column${same ? ' rs-same' : ''}">
        <span class="rs-dot rs-pbd" style="top:${y(pbd)}%"></span>
        <span class="rs-dot rs-xpbd" style="top:${y(xpbd)}%"></span>
      </div>`
    }).join('')
    const grid = [0, 1, 2, 3].map(i =>
      `<div class="rs-tick" style="top:${i / 3 * 100}%"><span>${Math.round(i * limit * 1000 / 3)}</span></div>`
    ).join('')
    return `${grid}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline class="rs-pbd" points="${trace('pbd')}" vector-effect="non-scaling-stroke" />
      <polyline class="rs-xpbd" points="${trace('xpbd')}" vector-effect="non-scaling-stroke" />
    </svg>${dots}`
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'rope-step'
    el.setAttribute('aria-label', '首个子步内的绳子伸长量对比')
    const result = (key, name) => `<div class="rs-result rs-${key}">
      <div class="rs-name"><span class="rs-dot"></span>${name}</div>
      <div><b></b> mm</div>
      <div class="rs-back"></div>
    </div>`
    el.innerHTML = `
      <div class="rs-controls">
        <strong>首个子步 h</strong>
        <div role="group" aria-label="子步时长">
          <button type="button" data-rate="60">1/60 秒</button>
          <button type="button" data-rate="30">1/30 秒</button>
        </div>
        <button type="button" data-reset>重置</button>
      </div>
      <div class="rs-setup">绳顶固定，1 kg 的端点从原长 1 m 处静止下落。向下为正，重力加速度为 10 m/s²。</div>
      <div class="rs-predict"></div>
      <div class="rs-heading"><strong>剩余伸长量 C（mm）</strong><span></span></div>
      <div class="rs-pair">${result('pbd', 'PBD')}${result('xpbd', 'XPBD')}</div>
      <div class="rs-plot">
        <div class="rs-graph" role="img"></div>
        <div class="rs-steps" role="group" aria-label="选择查看的求解轮次">
          ${[0, 1, 2, 3, 4].map(i => `<button type="button" data-round="${i}">${i ? i + ' 轮' : '预测'}</button>`).join('')}
        </div>
      </div>
      <div class="rs-key"></div>
      <div class="rs-note" role="status"></div>
      <details>
        <summary>核对本轮计算</summary>
        <div class="rs-math"></div>
      </details>`
    host.append(el)
    const find = sel => el.querySelector(sel)
    const graph = find('.rs-graph')
    let rate, round, rows, scaled

    function draw(nextRate, nextRound) {
      if (rate !== nextRate) {
        rate = nextRate
        const step = solve(1 / rate)
        rows = step.rows
        scaled = step.scaled
        const tick = rate === 60 ? 1 : 4
        graph.innerHTML = chart(rows, 3 * tick / 1000)
        find('.rs-key').textContent = `向下每格 ${tick} mm。方块嵌入圆环时，两者等长。`
        graph.setAttribute('aria-label', ['pbd', 'xpbd'].map(key =>
          `${key.toUpperCase()} 从预测到第 4 轮的伸长量依次为 ${rows.map(r => mm(r[key])).join('、')} 毫米`
        ).join('。'))
        find('.rs-predict').textContent = `预测 y = 1 + 10h² = ${fixed(1 + rows[0].pbd)} m`
        for (const btn of el.querySelectorAll('button[data-round]')) {
          const r = rows[Number(btn.dataset.round)]
          btn.setAttribute('aria-label', `${btn.textContent}，PBD 伸长 ${mm(r.pbd)} 毫米，XPBD 伸长 ${mm(r.xpbd)} 毫米`)
        }
      }
      round = nextRound
      const cur = rows[round], prev = rows[round - 1]
      el.dataset.rate = rate
      el.dataset.round = round
      for (const key of ['rate', 'round']) {
        for (const btn of el.querySelectorAll(`button[data-${key}]`)) {
          btn.setAttribute('aria-pressed', String(btn.dataset[key] === el.dataset[key]))
        }
      }
      graph.querySelectorAll('.rs-column').forEach((col, i) => col.classList.toggle('rs-active', round === i))
      const title = round ? `第 ${round} 轮后` : '预测后'
      find('.rs-heading span').textContent = title
      for (const key of ['pbd', 'xpbd']) {
        const card = find('.rs-result.rs-' + key)
        el.dataset[key] = mm(cur[key])
        card.querySelector('b').textContent = el.dataset[key]
        card.querySelector('.rs-back').textContent = prev ? `收回 ${mm(prev[key] - cur[key])} mm` : '尚未修正'
      }
      find('.rs-note').textContent = !round
        ? '重力只在预测时算一次。点「1 轮」，看两种方法各收回多少。'
        : round === 1
          ? `第一轮，PBD 收回一半，XPBD 收回${rate === 60 ? '一半' : '五分之四'}。点「4 轮」，哪条绳子还会变短？`
          : 'PBD 每轮都把剩余伸长减半。XPBD 保留累计量 λ，第一轮后 C + αλ / h² 已经为零，后续无需修正。多段绳的约束会相互牵动，结果仍可能随轮数变化。'
      const common = `柔度 α = 1/3600 m/N，α / h² = ${scaled}。端点的逆质量为 1 kg⁻¹。每个子步开始时令 λ = 0。`
      find('.rs-math').textContent = !prev
        ? `${common}\n初始伸长 C = 10h² = ${mm(cur.pbd)} mm。`
        : [
            `PBD 本轮收回一半，剩下 ${mm(prev.pbd)} ÷ 2 ≈ ${mm(cur.pbd)} mm。`,
            common,
            'XPBD 用本轮开始时的伸长 C（米）和累计量 λ 求修正。',
            'Δλ = (−C − αλ / h²) / (1 + α / h²)',
            `≈ (−${fixed(prev.xpbd)} − ${scaled} × (${fixed(prev.lambda)})) / (1 + ${scaled})`,
            `≈ ${fixed(cur.delta)} kg·m。本轮结束时 λ ≈ ${fixed(cur.lambda)} kg·m。`,
            '仅显示时取近似值，下一轮用未舍入的结果。'
          ].join('\n')
    }

    for (const btn of el.querySelectorAll('button[data-rate]')) btn.onclick = () => draw(Number(btn.dataset.rate), round)
    for (const btn of el.querySelectorAll('button[data-round]')) btn.onclick = () => draw(rate, Number(btn.dataset.round))
    find('[data-reset]').onclick = () => draw(60, 1)
    draw(60, 1)
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="rope-step"]').forEach(mount)
})()

// Two independent targets. All shot times and timeline comparisons are in ms.
;(() => {
  const bows = [
    { id: 'fast', name: '快弩', damage: 40, interval: 400 },
    { id: 'heavy', name: '重弩', damage: 100, interval: 1000 }
  ]
  const seconds = ms => ms / 1000 + ' 秒'

  function timeline(hp, bow) {
    const count = Math.ceil(hp / bow.damage)
    const hits = Array.from({ length: count }, (_, i) => ({
      t: i * bow.interval,
      left: Math.max(0, hp - (i + 1) * bow.damage)
    }))
    return { ...bow, hits, end: hits[count - 1].t, excess: count * bow.damage - hp }
  }

  function verdict(a, b) {
    if (a.end === b.end) {
      return a.end === 0
        ? ['首发同时击倒', '两把弩都只需一发，等待时间为 0 秒。']
        : [seconds(a.end) + ' 同时击倒', `快弩等了 ${a.hits.length - 1} 个短间隔，重弩等了 ${b.hits.length - 1} 个长间隔。`]
    }
    const [first, last] = a.end < b.end ? [a, b] : [b, a]
    const shots = last.hits.filter(h => h.t <= first.end)
    return [
      first.name + '早 ' + seconds(last.end - first.end) + ' 击倒',
      `${seconds(first.end)}时，${last.name}打了 ${shots.length} 发，靶子剩 ${shots.at(-1).left} 点。`
    ]
  }

  // Keep strokes and marker sizes independent of the time and health scales.
  function plot(hp, row, stop, ticks) {
    const x = t => 100 * t / stop + '%'
    const y = hpLeft => 100 * (hp - hpLeft) / hp + '%'
    const steps = row.hits.map(h => `H${h.t}V${hp - h.left}`).join('')
    const marks = row.hits.map(h =>
      `<i class="tc-hit" data-ms="${h.t}" style="left:${x(h.t)};top:${y(h.left)}"></i>`).join('')
    const scale = ticks.map(t => `<span class="tc-tick" style="left:${x(t)}"><span>${t / 1000}</span></span>`).join('')
    return `<div class="tc-plot" role="img" aria-label="${row.name}命中后的剩余生命。初始 ${hp} 点。${row.hits.map(h => seconds(h.t) + '剩 ' + h.left + ' 点').join('，')}">
      <span class="tc-top">${hp}</span><span class="tc-bottom">0</span>
      ${scale}<span class="tc-unit">秒</span>
      <svg viewBox="0 0 ${stop} ${hp}" preserveAspectRatio="none" aria-hidden="true">
        <path class="tc-area" d="M0 0${steps}H0Z"/>
        <path class="tc-stair" d="M0 0${steps}" vector-effect="non-scaling-stroke"/>
      </svg>
      <span class="tc-now"></span>${marks}
    </div>`
  }

  function mount(host) {
    const el = host.ownerDocument.createElement('section')
    el.className = 'ttk-clock'
    el.setAttribute('aria-label', '比较持续 DPS 同为 100 的两把弩')
    el.innerHTML = `
      <div class="tc-tools">
        <label>靶子生命 <b></b><input type="range" min="1" max="400" step="1" value="250" aria-label="靶子初始生命"></label>
        <div role="group" aria-label="切换生命值">
          ${[100, 101, 200, 201, 250].map(n => `<button type="button" data-hp="${n}">${n}</button>`).join('')}
        </div>
        <button type="button" data-reset>重置</button>
      </div>
      <div class="tc-summary" role="status"><strong></strong><span></span></div>
      <div class="tc-key">两把弩持续 DPS 都是 100，各打一只无甲靶。无前摇，每发必中且无暴击。阶梯表示剩余生命，点表示命中，虚线标出回看时刻。</div>
      <div class="tc-charts"></div>
      <div class="tc-steps">
        <b></b>
        <div role="group" aria-label="按命中时刻回看">
          <button type="button" data-step="first">首发</button>
          <button type="button" data-step="prev">上一步</button>
          <button type="button" data-step="next">下一步</button>
          <button type="button" data-step="last">末发</button>
        </div>
      </div>
      <div class="tc-log" role="status"></div>
      <div class="tc-rule">首发在 0 秒命中。击倒时间 =（发数 − 1）× 间隔。</div>`
    host.append(el)
    const find = selector => el.querySelector(selector)
    const slider = find('input')
    const presets = el.querySelectorAll('[data-hp]')
    const controls = el.querySelectorAll('[data-step]')
    let rows, times, stop, current

    function seek(index) {
      current = index
      const time = times[index]
      el.dataset.timeMs = time
      el.style.setProperty('--tc-x', 100 * time / stop + '%')
      find('.tc-steps b').textContent = '回看 ' + seconds(time)
      for (const button of controls) {
        const earlier = ['first', 'prev'].includes(button.dataset.step)
        button.disabled = earlier ? index === 0 : index === times.length - 1
      }
      for (const marker of el.querySelectorAll('.tc-hit')) {
        const t = Number(marker.dataset.ms)
        marker.classList.toggle('tc-future', t > time)
        marker.classList.toggle('tc-active', t === time)
      }
      find('.tc-log').innerHTML = `<span class="tc-sr">${seconds(time)}</span>` + rows.map(row => {
        const shots = row.hits.filter(h => h.t <= time)
        const hit = shots.at(-1)
        const before = shots.at(-2)?.left ?? Number(slider.value)
        const state = hit.t === time
          ? `第 ${shots.length} 发，${before} → ${hit.left}${hit.left === 0 ? '，击倒' : ''}`
          : hit.left === 0 ? '已在 ' + seconds(row.end) + '击倒' : '等待，剩 ' + hit.left + ' 点'
        return `<div class="tc-${row.id}"><b>${row.name}</b> ${state}</div>`
      }).join('')
    }

    function draw() {
      const hp = Number(slider.value)
      el.dataset.hp = hp
      find('label b').textContent = hp + ' 点'
      slider.setAttribute('aria-valuetext', hp + ' 点')
      for (const button of presets) button.setAttribute('aria-pressed', button.dataset.hp === slider.value)
      rows = bows.map(bow => timeline(hp, bow))
      // One step per distinct instant. Simultaneous shots update both rows.
      times = [...new Set(rows.flatMap(row => row.hits.map(h => h.t)))].sort((a, b) => a - b)
      stop = Math.max(1, Math.ceil(times.at(-1) / 1000)) * 1000
      const spacing = stop === 1000 ? 200 : stop === 2000 ? 500 : 1000
      const ticks = Array.from({ length: 1 + stop / spacing }, (_, i) => i * spacing)
      const [title, explanation] = verdict(...rows)
      find('.tc-summary strong').textContent = title
      find('.tc-summary span').textContent = explanation
      find('.tc-charts').innerHTML = rows.map(row => {
        el.dataset[row.id + 'Ms'] = row.end
        return `<div class="tc-row tc-${row.id}">
          <div class="tc-caption">
            <span><b>${row.name}</b> 每发 ${row.damage} 点 · 间隔 ${seconds(row.interval)}</span>
            <span><b>${seconds(row.end)}击倒</b> · ${row.hits.length} 发 · 溢出 ${row.excess}</span>
          </div>
          ${plot(hp, row, stop, ticks)}
        </div>`
      }).join('')
      seek(times.length - 1)
    }

    slider.oninput = draw
    for (const button of presets) button.onclick = () => { slider.value = button.dataset.hp; draw() }
    for (const button of controls) button.onclick = () => {
      seek({ first: 0, prev: current - 1, next: current + 1, last: times.length - 1 }[button.dataset.step])
    }
    find('[data-reset]').onclick = () => { slider.value = slider.defaultValue; draw() }
    draw()
  }

  if (typeof dv !== 'undefined') mount(dv.container)
  else document.querySelectorAll('[data-wiki-demo="ttk-clock"]').forEach(mount)
})()
