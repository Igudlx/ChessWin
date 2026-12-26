const $=s=>document.querySelector(s), G={p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'}, N={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const game=new Chess();
let redo=[],side='w',flipped=false,sel=null,best=null,counted=false,pieces=[];
const store={get(k){try{return +localStorage.getItem(k)||0}catch{return 0}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
let streak=store.get('cw-s'),record=store.get('cw-b');

const worker=new Worker(URL.createObjectURL(new Blob([window.SF_SRC],{type:'text/javascript'})));
let busy=false,pending=false,score='';
worker.postMessage('uci');
worker.onmessage=e=>{
  const l=String(e.data);
  const m=l.match(/score (cp|mate) (-?\d+)/);
  if(m&&!pending){
    const v=+m[2],white=game.turn()==='w'?v:-v,mine=side==='w'?white:-white;
    score=m[1]==='mate'?(mine>0?'You have mate in ':'Opponent has mate in ')+Math.abs(v):'Your advantage: '+(mine>0?'+':'')+(mine/100).toFixed(1);
    const pct=m[1]==='mate'?(mine>0?100:0):50+50*Math.tanh(mine/500);
    $('#fill').style.height=pct+'%';$('#score').textContent=score;
  }
  if(l.startsWith('bestmove')){
    busy=false;
    if(pending)return think();
    const u=l.split(' ')[1];
    if(u&&u!=='(none)'){best={from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]};showBest()}
  }
};
worker.onerror=()=>$('#tip').textContent='Engine failed to load. Try Chrome, Edge or Firefox.';
function think(){
  if(busy){pending=true;worker.postMessage('stop');return}
  pending=false;
  if(game.game_over())return;
  busy=true;
  worker.postMessage('position fen '+game.fen());
  worker.postMessage('go movetime 2000');
}

function xy(sq){let x=sq.charCodeAt(0)-97,y=8-sq[1];return flipped?[7-x,7-y]:[x,y]}
function drawBoard(){
  const box=$('#squares');box.innerHTML='';
  const hist=game.history({verbose:true}),last=hist[hist.length-1];
  const hints=sel?game.moves({square:sel,verbose:true}).map(m=>m.to):[];
  for(let y=0;y<8;y++)for(let x=0;x<8;x++){
    const f=flipped?7-x:x,r=flipped?y+1:8-y,sq='abcdefgh'[f]+r,p=game.get(sq),d=document.createElement('div');
    d.className='sq'+((x+y)%2?' dk':'')+(last&&(sq===last.from||sq===last.to)?' last':'')+(sq===sel?' sel':'')+(hints.includes(sq)?' hint':'')+(p&&p.type==='k'&&p.color===game.turn()&&game.in_check()?' check':'');
    d.textContent=(y===7?'abcdefgh'[f]:'')+(x===0?r:'');
    d.onclick=()=>click(sq);box.append(d);
  }
}
function place(p){const[x,y]=xy(p.sq);p.el.style.left=x*12.5+'%';p.el.style.top=y*12.5+'%';p.el.style.zIndex=y}
function drawPieces(){
  const want=[];
  game.SQUARES.forEach(sq=>{const p=game.get(sq);if(p)want.push({sq,key:p.color+p.type})});
  const free=new Set(pieces),next=[];
  const rest=want.filter(w=>{const m=pieces.find(p=>p.sq===w.sq&&p.key===w.key);if(m){free.delete(m);next.push(m)}return !m});
  rest.forEach(w=>{
    let m=[...free].find(p=>p.key===w.key);
    if(m){free.delete(m);m.sq=w.sq}else{
      const el=document.createElement('div');el.className='pc '+w.key[0];el.innerHTML='<span>'+G[w.key[1]]+'\uFE0E</span>';
      m={...w,el};$('#pieces').append(el);
    }
    next.push(m);
  });
  free.forEach(p=>{p.el.classList.add('gone');setTimeout(()=>p.el.remove(),350)});
  pieces=next;pieces.forEach(place);
}
function showBest(){
  if(!best||game.turn()!==side)return;
  const p=game.get(best.from),a=xy(best.from),b=xy(best.to);
  $('#tip').textContent='Move your '+N[p.type]+' from '+best.from+' to '+best.to+(best.promotion?', promote to '+N[best.promotion]:'');
  $('#arrow').innerHTML=`<line x1="${a[0]+.5}" y1="${a[1]+.5}" x2="${b[0]+.5}" y2="${b[1]+.5}"/><circle cx="${b[0]+.5}" cy="${b[1]+.5}" r=".4"/>`;
  $('#go').disabled=false;
}
function render(){
  best=null;$('#arrow').innerHTML='';$('#go').disabled=true;
  drawBoard();drawPieces();
  const mine=game.turn()===side,over=game.game_over();
  $('#turn').textContent=over?'Game over':mine?'Your turn':'Opponent’s turn';
  $('#tip').textContent=over?(game.in_checkmate()?(mine?'Checkmated':'You won!'):'Draw'):mine?'Finding your best move…':'Make their move on the board';
  const all=game.history().concat(redo.slice().reverse().map(m=>m.san)),n=game.history().length,list=$('#moves');
  list.innerHTML='';
  for(let i=0;i<all.length;i+=2)list.insertAdjacentHTML('beforeend',`<li><span>${i/2+1}.</span><span class="${i===n-1?'cur':''}">${all[i]}</span><span class="${i+1===n-1?'cur':''}">${all[i+1]||''}</span></li>`);
  const c=list.querySelector('.cur');if(c)list.scrollTop=c.parentNode.offsetTop-list.offsetTop-90;
  $('#undo').disabled=!n;$('#redo').disabled=!redo.length;
  if(game.in_checkmate()&&!counted){counted=true;result(!mine)}
  think();
}
function click(sq){
  const p=game.get(sq);
  if(sel&&move({from:sel,to:sq,promotion:$('#promo').value}))return;
  sel=p&&p.color===game.turn()&&sel!==sq?sq:null;drawBoard();
}
function move(m){
  if(!game.move(m))return false;
  redo=[];sel=null;render();return true;
}
function undo(){const m=game.undo();if(m){redo.push(m);sel=null;render()}}
function again(){const m=redo.pop();if(m){game.move({from:m.from,to:m.to,promotion:m.promotion});sel=null;render()}}
function playBest(){if(best&&game.turn()===side)move({...best,promotion:best.promotion||'q'})}
function result(won){
  streak=won?streak+1:0;record=Math.max(record,streak);store.set('cw-s',streak);store.set('cw-b',record);
  paintStreak();toast(won?'Victory! 🔥':'Streak reset');if(won)party();
}
function paintStreak(){const s=$('#streak');s.textContent=streak;$('#best').textContent=record;s.classList.remove('pop');void s.offsetWidth;s.classList.add('pop')}
function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');setTimeout(()=>e.classList.remove('show'),1800)}
function party(){
  const c=$('#confetti'),x=c.getContext('2d');c.width=innerWidth;c.height=innerHeight;
  const bits=Array.from({length:160},()=>({x:innerWidth/2,y:innerHeight/2,vx:Math.random()*16-8,vy:Math.random()*-16,c:`hsl(${Math.random()*360} 90% 60%)`}));
  let t=0;(function f(){x.clearRect(0,0,c.width,c.height);bits.forEach(b=>{b.x+=b.vx;b.y+=b.vy;b.vy+=.35;x.fillStyle=b.c;x.fillRect(b.x,b.y,8,12)});if(++t<140)requestAnimationFrame(f);else x.clearRect(0,0,c.width,c.height)})();
}
function pick(group,b){document.querySelectorAll(group+' button').forEach(o=>o.classList.toggle('on',o===b))}
document.querySelectorAll('#side button').forEach(b=>b.onclick=()=>{pick('#side',b);side=b.dataset.s;flipped=side==='b';render()});
document.querySelectorAll('#mode button').forEach(b=>b.onclick=()=>{pick('#mode',b);document.body.classList.toggle('d3',b.dataset.m==='3d')});
$('#undo').onclick=undo;$('#redo').onclick=again;$('#go').onclick=playBest;
$('#flip').onclick=()=>{flipped=!flipped;render()};
$('#new').onclick=()=>{game.reset();redo=[];sel=null;counted=false;render()};
$('#win').onclick=()=>{counted=true;result(true)};$('#loss').onclick=()=>{counted=true;result(false)};
addEventListener('keydown',e=>{
  if(e.key==='ArrowLeft')undo();else if(e.key==='ArrowRight')again();
  else if(e.code==='Space'){e.preventDefault();playBest()}
  else if(e.key==='f')$('#flip').click();
  else if(e.key==='3')document.querySelector('#mode button:not(.on)').click();
});
paintStreak();render();
