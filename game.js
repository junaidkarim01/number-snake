(() => {
  // ---------- Canvas ----------
  const cv=document.getElementById('game'), ctx=cv.getContext('2d');
  const COLS=17, ROWS=17, LOGICAL=510, CELL=LOGICAL/COLS;
  const DPR=Math.min(2,window.devicePixelRatio||1);
  cv.width=LOGICAL*DPR; cv.height=LOGICAL*DPR; ctx.scale(DPR,DPR);

  const el=id=>document.getElementById(id);
  const lerp=(a,b,t)=>a+(b-a)*t, rint=(a,b)=>Math.floor(Math.random()*(b-a+1))+a, key=(x,y)=>x+','+y;

  // ---------- Config tables ----------
  const SPEED={slow:215, normal:165, fast:120};
  const DIFF={
    easy:  {obstacles:[0,3],  lives:3, maxOff:9, label:'easy'},
    medium:{obstacles:[6,9],  lives:3, maxOff:6, label:'medium'},
    hard:  {obstacles:[12,16],lives:2, maxOff:3, label:'hard'}
  };
  const THEMES={
    garden:{ page:'radial-gradient(120% 80% at 50% -10%, #1d6b3a 0%, #0d3a20 45%, #061d11 100%)',
      board:['#2e8b46','#2a8141'], snake:['#a3e635','#3f9a2e'], outline:'#0c5a26', head:'#b6f05a',
      tongue:'#ff4d6d', accent:'#ffd54a', obs:'#8a8a93', obsEdge:'#54545c'},
    neon:{ page:'radial-gradient(120% 80% at 50% -10%, #2a1259 0%, #120832 45%, #05010f 100%)',
      board:['#171340','#141038'], snake:['#22d3ee','#a855f7'], outline:'#0b2a5e', head:'#67e8f9',
      tongue:'#f472b6', accent:'#f0abfc', obs:'#3a2c6e', obsEdge:'#7c3aed'},
    candy:{ page:'radial-gradient(120% 80% at 50% -10%, #ff8fc7 0%, #b14d8e 45%, #5e2348 100%)',
      board:['#caa9f7','#c09cf3'], snake:['#fb7185','#db2777'], outline:'#7a1f4d', head:'#fda4c0',
      tongue:'#fde047', accent:'#fde047', obs:'#8b5cf6', obsEdge:'#5b21b6'},
    ocean:{ page:'radial-gradient(120% 80% at 50% -10%, #0ea5b7 0%, #075e7a 45%, #042f3d 100%)',
      board:['#0d6a88','#0b5f7d'], snake:['#86efac','#16a34a'], outline:'#064e3b', head:'#bbf7d0',
      tongue:'#fb7185', accent:'#38bdf8', obs:'#0a3550', obsEdge:'#0b7faf'}
  };
  let T=THEMES.garden;

  const config={mode:'addsub', difficulty:'medium', speed:'normal', theme:'garden'};
  const bestKey=()=>'nsBest_'+config.mode+'_'+config.difficulty;   // best score per mode + difficulty
  const getBest=()=>+(localStorage.getItem(bestKey())||0);

  // ---------- Audio ----------
  let actx;
  function beep(f,dur=0.09,type='square',vol=0.12){ try{ if(!actx)actx=new(window.AudioContext||window.webkitAudioContext)();
    const o=actx.createOscillator(),g=actx.createGain(); o.type=type;o.frequency.value=f;
    g.gain.setValueAtTime(vol,actx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001,actx.currentTime+dur);
    o.connect(g);g.connect(actx.destination);o.start();o.stop(actx.currentTime+dur);}catch(e){} }
  const sGood=()=>{beep(660,0.07);setTimeout(()=>beep(990,0.10),55);};
  const sBad=()=>beep(180,0.2,'sawtooth',0.18);
  const sMove=()=>beep(110,0.018,'sine',0.03);
  const sCrash=()=>{[300,160].forEach((f,i)=>setTimeout(()=>beep(f,0.18,'sawtooth',0.2),i*90));};
  const sOver=()=>{[440,330,220].forEach((f,i)=>setTimeout(()=>beep(f,0.16),i*130));};
  const sWin=()=>{[523,659,784,1046,1318].forEach((f,i)=>setTimeout(()=>beep(f,0.13,'triangle',0.15),i*100));};
  const sCombo=()=>{[784,1046].forEach((f,i)=>setTimeout(()=>beep(f,0.08,'square',0.13),i*60));};

  // ---------- State ----------
  let snake, prevSnake, dir, nextDir, foods, obstacles, obsSet, problem,
      score, lives, tickMs, streak, state='menu',
      acc, lastTime, particles, popups, shake, flash, time=0;

  // ---------- Theme ----------
  function applyTheme(name){ T=THEMES[name]||THEMES.garden;
    document.body.style.background=T.page;
    document.documentElement.style.setProperty('--accent',T.accent);
  }

  // ---------- Obstacles ----------
  function genObstacles(){
    const [lo,hi]=DIFF[config.difficulty].obstacles, n=rint(lo,hi);
    const occ=new Set();
    // keep spawn corridor clear (column 8 + turning room)
    for(let y=0;y<ROWS;y++) occ.add(key(8,y));
    for(let y=10;y<=15;y++){ occ.add(key(7,y)); occ.add(key(9,y)); }
    const obs=[]; let tries=0;
    while(obs.length<n && tries++<600){
      const x=rint(1,COLS-2), y=rint(1,ROWS-2), len=rint(2,4), dr=Math.random()<0.5?[1,0]:[0,1];
      const cells=[]; let ok=true;
      for(let i=0;i<len;i++){ const cx=x+dr[0]*i, cy=y+dr[1]*i, k=key(cx,cy);
        if(cx<1||cx>=COLS-1||cy<1||cy>=ROWS-1||occ.has(k)){ok=false;break;} cells.push({cx,cy,k}); }
      if(!ok) continue;
      for(const c of cells){ if(obs.length>=n)break; occ.add(c.k); obs.push({x:c.cx,y:c.cy}); }
    }
    obstacles=obs; obsSet=new Set(obs.map(o=>key(o.x,o.y)));
  }

  // ---------- Math ----------
  function makeProblem(){
    const d=config.difficulty, m=config.mode;
    let ops = m==='addsub'?['+','−'] : m==='muldiv'?['×','÷'] : ['+','−','×','÷'];
    const op=ops[rint(0,ops.length-1)]; let a,b,ans;
    if(op==='+'){ const mx=d==='easy'?10:d==='medium'?40:99; a=rint(1,mx); b=rint(1,mx); ans=a+b; }
    else if(op==='−'){ const mx=d==='easy'?10:d==='medium'?40:99; a=rint(2,mx); b=rint(1,a); ans=a-b; }
    else if(op==='×'){ const mx=d==='easy'?5:d==='medium'?10:12; a=rint(2,mx); b=rint(2,mx); ans=a*b; }
    else { const mx=d==='easy'?5:d==='medium'?10:12; b=rint(2,mx); ans=rint(2,mx); a=b*ans; }
    return {a,b,op,ans};
  }
  function isFree(x,y){
    if(obsSet.has(key(x,y))) return false;
    if(snake.some(s=>s.x===x&&s.y===y)) return false;
    if(foods&&foods.some(f=>f.x===x&&f.y===y)) return false;
    return true;
  }
  function freeCells(){ return COLS*ROWS - snake.length - obstacles.length; }
  function spawnFoods(){
    foods=[];
    const maxOff=DIFF[config.difficulty].maxOff, vals=new Set([problem.ans]); let g=0;
    while(vals.size<4 && g++<300){ let v=problem.ans+rint(1,maxOff)*(Math.random()<0.5?-1:1);
      if(v<0)v=Math.abs(v); if(v!==problem.ans)vals.add(v); }
    const arr=[...vals];
    for(let i=arr.length-1;i>0;i--){const j=rint(0,i);[arr[i],arr[j]]=[arr[j],arr[i]];}
    let placedCorrect=false;
    for(const v of arr){ let x,y,gg=0; do{x=rint(0,COLS-1);y=rint(0,ROWS-1);gg++;}while(!isFree(x,y)&&gg<400);
      if(gg>=400) continue;
      const correct=v===problem.ans; if(correct)placedCorrect=true;
      foods.push({x,y,val:v,correct,phase:Math.random()*6}); }
    return placedCorrect;
  }
  function newProblem(){
    if(freeCells()<6){ return win(); }
    problem=makeProblem();
    if(!spawnFoods()){ return win(); }
    el('problem').innerHTML='<span class="q">'+problem.a+' <span class="op">'+problem.op+
      '</span> '+problem.b+'</span> <span class="eq">= ?</span>';
  }

  // ---------- HUD ----------
  function updateHUD(){
    el('score').textContent=score; el('best').textContent=Math.max(getBest(),score);
    el('lives').textContent='❤️'.repeat(Math.max(0,lives))+'🖤'.repeat(Math.max(0,DIFF[config.difficulty].lives-lives));
  }

  // ---------- FX ----------
  function burst(cx,cy,color,n=16){ for(let i=0;i<n;i++){ const a=Math.random()*Math.PI*2,sp=1+Math.random()*3.6;
    particles.push({x:cx,y:cy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:1,color,size:2+Math.random()*4}); } }
  function popup(cx,cy,text,color){ popups.push({x:cx,y:cy,text,color,life:1}); }

  // ---------- Input ----------
  function setDir(nx,ny){ if(state!=='playing')return; if(nx===-dir.x&&ny===-dir.y)return; nextDir={x:nx,y:ny}; }
  const km={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],
    w:[0,-1],s:[0,1],a:[-1,0],d:[1,0],W:[0,-1],S:[0,1],A:[-1,0],D:[1,0]};
  window.addEventListener('keydown',e=>{
    if(km[e.key]){e.preventDefault();setDir(...km[e.key]);}
    if(e.key==='p'||e.key==='P'||e.key==='Escape') togglePause();
  });
  document.querySelectorAll('#pad button').forEach(b=>b.addEventListener('click',()=>{
    setDir(...{up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]}[b.dataset.dir]); }));
  let tsx,tsy;
  cv.addEventListener('touchstart',e=>{const t=e.touches[0];tsx=t.clientX;tsy=t.clientY;},{passive:true});
  cv.addEventListener('touchmove',e=>{ if(tsx==null)return; const t=e.touches[0],dx=t.clientX-tsx,dy=t.clientY-tsy;
    if(Math.abs(dx)>24||Math.abs(dy)>24){ if(Math.abs(dx)>Math.abs(dy))setDir(dx>0?1:-1,0); else setDir(0,dy>0?1:-1); tsx=null; } },{passive:true});

  // ---------- Step ----------
  function step(){
    prevSnake=snake.map(s=>({...s}));
    dir=nextDir;
    let hx=snake[0].x+dir.x, hy=snake[0].y+dir.y;
    hx=(hx+COLS)%COLS; hy=(hy+ROWS)%ROWS;            // wrap-around walls
    const head={x:hx,y:hy};
    if(obsSet.has(key(hx,hy))) return die('You crashed into a rock!',false);
    if(snake.some(s=>s.x===hx&&s.y===hy)) return die('You ran into yourself!',false);

    snake.unshift(head); sMove();
    const f=foods.find(f=>f.x===hx&&f.y===hy);
    if(!f){ snake.pop(); return; }
    const cx=(hx+0.5)*CELL, cy=(hy+0.5)*CELL;
    if(f.correct){
      streak++;
      const mult=Math.min(5,1+Math.floor((streak-1)/3));
      const gain=10*mult; score+=gain;
      burst(cx,cy,'#ffe27a',20); popup(cx,cy,'+'+gain,'#bff06a');
      if(mult>1){ popup(cx,cy-CELL,'🔥 COMBO x'+mult,T.accent); sCombo(); } else sGood();
      flash=1;
      newProblem();
    } else {
      snake.pop(); streak=0; lives--;
      burst(cx,cy,'#f87171',18); popup(cx,cy,'✗ -1',T.accent==='#fde047'?'#ffffff':'#fca5a5');
      sBad(); shake=11;
      if(lives<=0) return die('Out of lives!',false);
      foods=foods.filter(z=>z!==f);
      let x,y,g=0; do{x=rint(0,COLS-1);y=rint(0,ROWS-1);g++;}while(!isFree(x,y)&&g<300);
      if(g<300){ let nv,gg=0; do{nv=problem.ans+rint(1,DIFF[config.difficulty].maxOff)*(Math.random()<0.5?-1:1);
        if(nv<0)nv=Math.abs(nv);gg++;}while((nv===problem.ans||foods.some(z=>z.val===nv))&&gg<60);
        foods.push({x,y,val:nv,correct:false,phase:Math.random()*6}); }
    }
    updateHUD();
  }

  function saveBest(){ if(score>getBest()) localStorage.setItem(bestKey(),String(score)); }
  function die(msg,isWin){
    state='end'; saveBest(); updateHUD(); el('pauseBtn').style.display='none';
    el('overLogo').textContent=isWin?'🏆':'💀';
    const t=el('overTitle'); t.textContent=isWin?'You Win!':'Game Over'; t.className=isWin?'win':'';
    el('finalScore').textContent=score; el('overMsg').textContent=msg;
    isWin?sWin():(sCrash(),setTimeout(sOver,260)); shake=14;
    setTimeout(()=>el('overScreen').classList.remove('hidden'),520);
  }
  function win(){ return die('You filled the whole board! 🐍',true); }

  // ---------- Draw ----------
  function drawBackground(){
    for(let y=0;y<ROWS;y++) for(let x=0;x<COLS;x++){
      ctx.fillStyle=((x+y)&1)?T.board[0]:T.board[1]; ctx.fillRect(x*CELL,y*CELL,CELL+0.5,CELL+0.5); }
    let lg=ctx.createLinearGradient(0,0,0,LOGICAL); lg.addColorStop(0,'rgba(255,255,255,.10)'); lg.addColorStop(.4,'rgba(255,255,255,0)');
    ctx.fillStyle=lg; ctx.fillRect(0,0,LOGICAL,LOGICAL);
    let vg=ctx.createRadialGradient(LOGICAL/2,LOGICAL/2,LOGICAL*0.25,LOGICAL/2,LOGICAL/2,LOGICAL*0.72);
    vg.addColorStop(0,'rgba(0,0,0,0)'); vg.addColorStop(1,'rgba(0,0,0,.34)');
    ctx.fillStyle=vg; ctx.fillRect(0,0,LOGICAL,LOGICAL);
  }
  function rr(x,y,w,h,r){ ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);
    ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath(); }
  function drawObstacles(){
    for(const o of obstacles){ const x=o.x*CELL+2, y=o.y*CELL+2, s=CELL-4;
      ctx.fillStyle='rgba(0,0,0,.28)'; rr(x+1,y+3,s,s,7); ctx.fill();           // shadow
      ctx.fillStyle=T.obsEdge; rr(x,y,s,s,7); ctx.fill();                        // edge
      ctx.fillStyle=T.obs; rr(x+1.5,y+1.5,s-3,s-5,6); ctx.fill();               // face
      ctx.fillStyle='rgba(255,255,255,.18)'; rr(x+3,y+3,s-6,s*0.3,4); ctx.fill(); // bevel
    }
  }
  function drawApple(cx,cy,r,val){
    ctx.save();
    ctx.fillStyle='rgba(0,0,0,.22)'; ctx.beginPath();ctx.ellipse(cx,cy+r*0.9,r*0.8,r*0.28,0,0,7);ctx.fill();
    const g=ctx.createRadialGradient(cx-r*0.35,cy-r*0.4,r*0.15,cx,cy,r);
    g.addColorStop(0,'#ff7b6b');g.addColorStop(.55,'#ef3e36');g.addColorStop(1,'#b81d1d'); ctx.fillStyle=g;
    ctx.beginPath();ctx.moveTo(cx,cy-r*0.55);
    ctx.bezierCurveTo(cx-r*1.15,cy-r*1.1,cx-r*1.25,cy+r*0.75,cx,cy+r*0.95);
    ctx.bezierCurveTo(cx+r*1.25,cy+r*0.75,cx+r*1.15,cy-r*1.1,cx,cy-r*0.55);ctx.fill();
    ctx.strokeStyle='#7a4a23';ctx.lineWidth=r*0.16;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(cx,cy-r*0.5);ctx.quadraticCurveTo(cx+r*0.12,cy-r*0.95,cx+r*0.32,cy-r*1.0);ctx.stroke();
    ctx.fillStyle='#43b34a';ctx.beginPath();ctx.ellipse(cx+r*0.55,cy-r*0.95,r*0.42,r*0.2,-0.6,0,7);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.55)';ctx.beginPath();ctx.ellipse(cx-r*0.38,cy-r*0.3,r*0.26,r*0.4,-0.5,0,7);ctx.fill();
    ctx.font='900 '+(r*0.95)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=r*0.22;ctx.strokeStyle='rgba(90,0,0,.55)';ctx.strokeText(val,cx,cy+r*0.12);
    ctx.fillStyle='#fff';ctx.fillText(val,cx,cy+r*0.12); ctx.restore();
  }
  function snakePoints(t){
    const pts=[];
    for(let i=0;i<snake.length;i++){
      const cur=snake[i], p=prevSnake[i]||prevSnake[prevSnake.length-1]||cur;
      const wrapped=Math.abs(p.x-cur.x)>1||Math.abs(p.y-cur.y)>1; // edge wrap -> snap, no streak
      const x=wrapped?(cur.x+0.5)*CELL:lerp((p.x+0.5)*CELL,(cur.x+0.5)*CELL,t);
      const y=wrapped?(cur.y+0.5)*CELL:lerp((p.y+0.5)*CELL,(cur.y+0.5)*CELL,t);
      pts.push({x,y});
    }
    return pts;
  }
  function strokeSplit(pts,w,style){ // break the path where segments are non-adjacent (wrap)
    ctx.lineWidth=w;ctx.lineJoin='round';ctx.lineCap='round';ctx.strokeStyle=style;
    ctx.beginPath();ctx.moveTo(pts[0].x,pts[0].y);
    for(let i=1;i<pts.length;i++){ const d=Math.hypot(pts[i].x-pts[i-1].x,pts[i].y-pts[i-1].y);
      if(d>CELL*1.7) ctx.moveTo(pts[i].x,pts[i].y); else ctx.lineTo(pts[i].x,pts[i].y); }
    if(pts.length===1) ctx.lineTo(pts[0].x+0.1,pts[0].y);
    ctx.stroke();
  }
  function drawSnake(t){
    const pts=snakePoints(t), head=pts[0];
    strokeSplit(pts,CELL*0.92,T.outline);
    const g=ctx.createLinearGradient(head.x,head.y,pts[pts.length-1].x,pts[pts.length-1].y);
    g.addColorStop(0,T.snake[0]);g.addColorStop(1,T.snake[1]); strokeSplit(pts,CELL*0.74,g);
    ctx.save();ctx.globalAlpha=.32; strokeSplit(pts.map(p=>({x:p.x,y:p.y-CELL*0.16})),CELL*0.22,'#ffffff');ctx.restore();
    // head
    ctx.save();
    ctx.fillStyle=T.head; ctx.beginPath();ctx.arc(head.x,head.y,CELL*0.46,0,7);ctx.fill();
    ctx.lineWidth=CELL*0.10;ctx.strokeStyle=T.outline;ctx.stroke();
    ctx.strokeStyle=T.tongue;ctx.lineWidth=CELL*0.07;ctx.lineCap='round';
    const tl=CELL*0.55, fk=(Math.sin(time/90)*0.5+0.5)*CELL*0.12;
    ctx.beginPath();ctx.moveTo(head.x,head.y);ctx.lineTo(head.x+dir.x*(tl+fk),head.y+dir.y*(tl+fk));ctx.stroke();
    const px=-dir.y, py=dir.x, eo=CELL*0.18, ef=CELL*0.12;
    for(const s of [1,-1]){ const ex=head.x+px*eo*s+dir.x*ef, ey=head.y+py*eo*s+dir.y*ef;
      ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(ex,ey,CELL*0.13,0,7);ctx.fill();
      ctx.fillStyle='#0c2a12';ctx.beginPath();ctx.arc(ex+dir.x*CELL*0.04,ey+dir.y*CELL*0.04,CELL*0.07,0,7);ctx.fill(); }
    ctx.restore();
  }
  function draw(t){
    ctx.save();
    if(shake>0){ ctx.translate((Math.random()-0.5)*shake,(Math.random()-0.5)*shake); shake*=0.85; if(shake<0.4)shake=0; }
    drawBackground(); drawObstacles();
    if(flash>0){ ctx.fillStyle='rgba(190,255,140,'+(flash*0.16)+')'; ctx.fillRect(0,0,LOGICAL,LOGICAL); flash*=0.9; if(flash<0.02)flash=0; }
    for(const f of foods){ const cx=(f.x+0.5)*CELL, cy=(f.y+0.5)*CELL+Math.sin(time/420+f.phase)*2.2; drawApple(cx,cy,CELL*0.40,f.val); }
    drawSnake(t);
    for(let i=particles.length-1;i>=0;i--){ const p=particles[i]; p.x+=p.vx;p.y+=p.vy;p.vy+=0.13;p.life-=0.03;
      if(p.life<=0){particles.splice(i,1);continue;} ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;
      ctx.beginPath();ctx.arc(p.x,p.y,p.size,0,7);ctx.fill();ctx.globalAlpha=1; }
    for(let i=popups.length-1;i>=0;i--){ const u=popups[i]; u.y-=0.7;u.life-=0.02; if(u.life<=0){popups.splice(i,1);continue;}
      ctx.globalAlpha=Math.max(0,u.life); ctx.font='900 '+(CELL*0.55)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.lineWidth=4;ctx.strokeStyle='rgba(0,0,0,.5)';ctx.strokeText(u.text,u.x,u.y);
      ctx.fillStyle=u.color;ctx.fillText(u.text,u.x,u.y);ctx.globalAlpha=1; }
    ctx.restore();
  }

  // ---------- Loop ----------
  function loop(ts){
    if(!lastTime)lastTime=ts;
    const dt=Math.min(100,ts-lastTime); lastTime=ts; time+=dt;
    if(state==='playing'){ acc+=dt; while(acc>=tickMs){ step(); acc-=tickMs; if(state!=='playing')break; } }
    draw(state==='playing'?Math.min(1,acc/tickMs):1);
    requestAnimationFrame(loop);
  }

  // ---------- Flow ----------
  function startGame(){
    if(!actx){try{actx=new(window.AudioContext||window.webkitAudioContext)();}catch(e){}}
    applyTheme(config.theme);
    genObstacles();
    snake=[{x:8,y:12},{x:8,y:13},{x:8,y:14}]; prevSnake=snake.map(s=>({...s}));
    dir={x:0,y:-1}; nextDir={x:0,y:-1};
    score=0; streak=0; lives=DIFF[config.difficulty].lives; tickMs=SPEED[config.speed];
    particles=[]; popups=[]; shake=0; flash=0; acc=0;
    el('menuScreen').classList.add('hidden'); el('overScreen').classList.add('hidden'); el('pauseScreen').classList.add('hidden');
    el('pauseBtn').style.display='block'; chrome(true);
    newProblem(); updateHUD(); state='playing';
  }
  function chrome(show){ el('hud').style.display=show?'flex':'none'; el('problemBar').style.display=show?'block':'none'; requestAnimationFrame(fitBoard); }
  function updateMenuBest(){ el('menuBest').textContent=getBest(); }
  // size the square board to the largest square that fits the leftover space (fully responsive)
  function fitBoard(){ const a=el('boardArea'); if(!a)return;
    const s=Math.max(120,Math.floor(Math.min(a.clientWidth,a.clientHeight)));
    const sw=el('stageWrap'); sw.style.width=s+'px'; sw.style.height=s+'px'; }
  window.addEventListener('resize',()=>requestAnimationFrame(fitBoard));
  window.addEventListener('orientationchange',()=>setTimeout(fitBoard,200));
  function gotoMenu(){ state='menu'; el('pauseBtn').style.display='none'; chrome(false); updateMenuBest();
    el('overScreen').classList.add('hidden'); el('pauseScreen').classList.add('hidden');
    el('menuScreen').classList.remove('hidden'); }
  function togglePause(){
    if(state==='playing'){ state='paused'; el('pauseScreen').classList.remove('hidden'); }
    else if(state==='paused'){ state='playing'; el('pauseScreen').classList.add('hidden'); lastTime=0; }
  }

  // menu segmented controls
  document.querySelectorAll('.seg').forEach(seg=>{
    const k=seg.dataset.key;
    seg.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
      seg.querySelectorAll('button').forEach(x=>x.classList.remove('on'));
      b.classList.add('on'); config[k]=b.dataset.val; if(k==='theme') applyTheme(b.dataset.val); updateMenuBest();
    }));
  });
  el('playBtn').addEventListener('click',startGame);
  el('againBtn').addEventListener('click',startGame);
  el('overMenuBtn').addEventListener('click',gotoMenu);
  el('pauseMenuBtn').addEventListener('click',gotoMenu);
  el('resumeBtn').addEventListener('click',togglePause);
  el('pauseBtn').addEventListener('click',togglePause);

  // boot: idle menu render
  applyTheme('garden'); genObstacles();
  snake=[{x:8,y:12},{x:8,y:13},{x:8,y:14}]; prevSnake=snake.map(s=>({...s}));
  dir={x:0,y:-1}; nextDir={x:0,y:-1}; foods=[]; score=0; streak=0; lives=3; tickMs=165;
  particles=[]; popups=[]; shake=0; flash=0; acc=0; updateHUD();
  chrome(false); updateMenuBest(); fitBoard(); requestAnimationFrame(fitBoard);
  requestAnimationFrame(loop);
})();
