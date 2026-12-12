'use strict';
const $=s=>document.querySelector(s);
let session=JSON.parse(localStorage.getItem('lairs-session')||'null');
let S=null,es=null;
let ui={tool:'monster',mode:null,tab:'explore',payment:null,checkSel:{},penaltySel:new Set(),conserveSel:new Set(),scoreSel:null,lastPendingKey:''};
const coord=i=>'ABCDEF'[Math.floor(i/6)]+(i%6+1);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3400)}
async function api(path,body){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'请求失败');return d}
async function act(type,payload={}){try{const d=await api('/api/action',{code:session.code,token:session.token,type,payload});S=d.state;afterState();return d}catch(e){toast(e.message);throw e}}
function connectSSE(){if(es)es.close();if(!session)return;es=new EventSource(`/api/events?code=${session.code}&token=${session.token}`);
 es.addEventListener('state',e=>{S=JSON.parse(e.data);afterState()});
 es.onerror=()=>{setTimeout(async()=>{if(!session)return;try{const d=await api('/api/state',{code:session.code,token:session.token});S=d.state;afterState()}catch{}},2500)}}
async function restore(){if(!session){render();return}try{const d=await api('/api/state',{code:session.code,token:session.token});S=d.state;connectSSE();afterState()}catch{session=null;localStorage.removeItem('lairs-session');render()}}
function afterState(){
 // reset transient selections when pending changes
 const key=S.pending?JSON.stringify([S.pending.kind,S.pending.cell,S.pending.player,S.turn]):'';
 if(key!==ui.lastPendingKey){ui.lastPendingKey=key;ui.checkSel={};ui.penaltySel=new Set(recommendPenalty());ui.mode=null;ui.payment=null}
 if(S.phase==='scoring'&&ui.scoreSel===null)ui.scoreSel=new Set(S.optimal?S.optimal.ids:[]);
 if(S.phase!=='scoring'&&S.phase!=='finished')ui.scoreSel=null;
 render();
}
function me(){return S.players[S.me]}function op(){return S.players[1-S.me]}
function myCubes(){return me().explorer.cubes}
function cubeLabel(c){return c.type==='basic'?'白':c.type==='quickness'?'迅':'感'}
function cubeName(c){return c.type==='basic'?'基础方块':c.type==='quickness'?'迅捷方块':'感知方块'}
function capacity(c){return c.zone==='conserved'?2:c.zone==='fresh'?1:0}
function recommendPayment(cost){
 const cubes=myCubes();
 if(cost.attr){const a=cubes.find(c=>c.type===cost.attr&&capacity(c)>0);if(a)return{[a.id]:1}}
 const order=[...cubes].sort((x,y)=>{
   const score=c=>(c.type==='basic'?0:2)+(c.zone==='conserved'?1:0);return score(x)-score(y)});
 const sel={};let need=cost.any;
 for(const c of order){if(!need)break;const take=Math.min(capacity(c),need);if(take){sel[c.id]=take;need-=take}}
 return sel;
}
function paymentIds(sel){const ids=[];for(const[id,n]of Object.entries(sel))for(let i=0;i<n;i++)ids.push(id);return ids}
function recommendPenalty(){
 if(!S||!S.pending||S.pending.kind!=='penalty'||S.pending.player!==S.me)return[];
 const spec=S.pending.spec,cubes=myCubes().filter(c=>c.zone!=='fatigued');
 const primary=cubes.filter(c=>spec.eligible==='any'||c.zone==='fresh'||c.zone==='conserved')
   .sort((a,b)=>(a.type==='basic'?0:1)-(b.type==='basic'?0:1));
 const sel=[];for(const c of primary){if(sel.length>=spec.count)break;sel.push(c.id)}
 if(sel.length<spec.count)for(const c of cubes){if(sel.length>=spec.count)break;if(!sel.includes(c.id))sel.push(c.id)}
 return sel;
}
function featureHTML(f,known){
 if(!f)return'';
 if(f==='chest')return`<img class="feat" src="/assets/chest.png" alt="宝箱"><span class="feat-label">宝箱</span>`;
 if(f==='monster')return`<img class="feat" src="/assets/monster-token.webp" alt="怪物"><span class="feat-label">怪物</span>${known&&known.monsterTarget?`<span class="mtarget">${known.monsterTarget}</span>`:''}`;
 if(f==='trap')return`<img class="feat" src="/assets/trap-tile.webp" alt="陷阱"><span class="feat-label">陷阱</span>`;
 if(f==='start')return`<span class="badge start">入</span><span class="feat-label">起点</span>`;
 if(f==='exit')return`<span class="badge exit">出</span><span class="feat-label">出口</span>`;
 return'';
}
function wallClasses(walls){return walls.map((w,d)=>w?'wall-'+'nesw'[d]:'').join(' ')}
function ownWallsAround(lair,i){
 const r=Math.floor(i/6),c=i%6,w=lair.walls;
 return[r===0||w.includes(`h${r-1}-${c}`),c===5||w.includes(`v${r}-${c}`),r===5||w.includes(`h${r}-${c}`),c===0||w.includes(`v${r}-${c-1}`)];
}
function targetsFor(mode){
 if(!S||S.current!==S.me||!me().explorer.started)return new Set();
 const pos=me().explorer.pos,r=Math.floor(pos/6),c=pos%6,out=new Set();
 if(mode==='backtrack'){
   // BFS through known empty using known walls
   const seen=new Set([pos]),q=[pos];
   while(q.length){const i=q.shift(),k=S.myKnown[i];if(!k)continue;
     [[-1,0],[0,1],[1,0],[0,-1]].forEach(([dr,dc],d)=>{if(k.walls[d])return;const nr=Math.floor(i/6)+dr,nc=i%6+dc;if(nr<0||nr>5||nc<0||nc>5)return;const j=nr*6+nc;
       if(!S.myKnown[j]||j===pos)return;out.add(j);if(!S.myKnown[j].feature&&!seen.has(j)){seen.add(j);q.push(j)}})}
   return out;
 }
 [[-1,0],[0,1],[1,0],[0,-1]].forEach(([dr,dc],d)=>{
   const nr=r+dr,nc=c+dc;if(nr<0||nr>5||nc<0||nc>5)return;const j=nr*6+nc;
   const known=S.myKnown[pos];
   if(known&&known.walls[d])return; // known wall blocks; unknown edge may still be wall (server will reject with message) -- but own pos cell is known so walls known
   if(mode==='peer'&&S.myKnown[j])return;
   out.add(j);
 });
 return out;
}
function exploreBoard(){
 const targets=ui.mode?targetsFor(ui.mode):(S.pending&&S.pending.kind==='hustle'&&S.pending.player===S.me?targetsFor('creep'):new Set());
 const pos=me().explorer.pos;
 let cells='';
 for(let i=0;i<36;i++){const k=S.myKnown[i];
   cells+=`<div class="cell ${k?'known':'unknown'} ${k?wallClasses(k.walls):''} ${targets.has(i)?'target':''}" data-cell="${i}">
     <span class="coord">${coord(i)}</span>${k?featureHTML(k.feature,k):'?'}
     ${pos===i?`<img class="pos" src="/assets/explorer-${S.me===0?'orange':'purple'}.png" alt="我">`:''}</div>`;
 }
 return`<div class="board explore">${cells}</div>`;
}
function lairBoard(lair,title,opponentPos,editor=false){
 let cells='';
 for(let i=0;i<36;i++){const r=Math.floor(i/6),c=i%6,f=lair.features[i];
   cells+=`<div class="cell known ${wallClasses(ownWallsAround(lair,i))}" ${editor?`data-edit-cell="${i}"`:''}>
     <span class="coord">${coord(i)}</span>${featureHTML(f)}
     ${opponentPos===i?`<img class="pos" src="/assets/explorer-${S.me===0?'purple':'orange'}.png" alt="对手">`:''}
     ${editor&&r<5?`<button class="edge h" data-wall="h${r}-${c}" title="切换墙" aria-label="切换横墙"></button>`:''}
     ${editor&&c<5?`<button class="edge v" data-wall="v${r}-${c}" title="切换墙" aria-label="切换竖墙"></button>`:''}
   </div>`;
 }
 return`<div class="board lair">${cells}</div>`;
}
function cubeZonesHTML(){
 const zones=[['conserved','保留'],['fresh','新鲜'],['spent','已花费'],['fatigued','疲劳']];
 return`<div class="cube-zones">${zones.map(([z,label])=>`<div class="zone"><h4>${label}</h4>${myCubes().filter(c=>c.zone===z).map(c=>`<span class="cube ${c.type}" title="${cubeName(c)}">${cubeLabel(c)}</span>`).join('')||'<span class="hint">—</span>'}</div>`).join('')}</div>`;
}
function treasureCard(id,opts={}){
 const t=S.treasures[id];
 return`<button class="tcard ${opts.sel?'sel':''}" ${opts.attr||''}><img src="/assets/treasures/t${String(id).padStart(2,'0')}.webp" alt="${esc(t.name)}">
 <div class="tinfo"><b>${esc(t.zh)}</b> · 基础 ${t.base} 分<br>${t.typeZh}${t.keyword?` · <span class="kw-${t.keyword}">${t.keyword==='harmony'?'Harmony 和谐':'Discord 纷争'}</span>`:''}<br>${esc(t.bonusZh)}</div></button>`;
}
function achievementsHTML(p){
 const a=p.explorer.achievements;
 const eligible=a.chests>=3||a.monsters>=3||(a.chests>=2&&a.monsters>=2);
 return`<div class="ach"><span>🧰 宝箱 ${a.chests}/3</span><span>👹 怪物 ${a.monsters}/3</span><span>🪤 陷阱 ${a.traps}/3</span>
 <span>${eligible?'✅ 已满足离开条件':'离开需：3宝箱 / 3怪物 / 2+2'}</span></div>`;
}
function logHTML(tab=true){return`<div class="card" ${tab?'data-tabpanel="log"':''}><h3>对局日志</h3><div class="log" id="logBox">${S.log.map(l=>`<div>${esc(l.text)}</div>`).join('')}</div></div>`}
function panelHTML(){
 const myTurn=S.current===S.me,pend=S.pending;
 const inHazard=(()=>{const pos=me().explorer.pos;const k=pos!==null?S.myKnown[pos]:null;return k&&(k.feature==='monster'||k.feature==='trap')?k.feature:null})();
 const onExit=(()=>{const pos=me().explorer.pos;const k=pos!==null?S.myKnown[pos]:null;return k&&k.feature==='exit'})();
 const onChest=(()=>{const pos=me().explorer.pos;const k=pos!==null?S.myKnown[pos]:null;return k&&k.feature==='chest'})();
 const a=me().explorer.achievements,eligible=a.chests>=3||a.monsters>=3||(a.chests>=2&&a.monsters>=2);
 let actions='';
 if(S.phase==='playing'){
  if(!myTurn)actions=`<p class="hint">等待 ${esc(op().name)} 行动…${pend?'（对方正在结算）':''}</p>`;
  else if(pend&&pend.kind==='hustle')actions=`<p class="hint">疾行中：还可移动 ${pend.movesLeft} 格，点击相邻格移动（进非空格将停止）。</p>
    <div class="actions"><button id="stopHustle">停止疾行</button><button id="endTurn">结束回合</button></div>`;
  else if(pend)actions=`<p class="hint">请完成上方/弹窗中的结算。</p>`;
  else actions=`<div class="actions">
    <button data-mode="creep" class="${ui.mode==='creep'?'sel':''}">潜行 Creep<small>任意 1 方块 · 进相邻格</small></button>
    <button data-mode="hustle" class="${ui.mode==='hustle'?'sel':''}">疾行 Hustle<small>任意 2 或迅捷 1 · 至多 3 格</small></button>
    <button data-mode="backtrack" class="${ui.mode==='backtrack'?'sel':''}">回溯 Backtrack<small>迅捷 1 · 穿已知空格</small></button>
    <button data-mode="peer" class="${ui.mode==='peer'?'sel':''}">探查 Peer<small>任意 2 或感知 1 · 探明相邻格</small></button>
    ${inHazard?`<button id="fightBtn" class="primary">${inHazard==='monster'?'战斗（检定）':'拆除陷阱（检定）'}<small>花方块买骰，总和 ≥ 目标</small></button>`:''}
    ${onChest?`<button id="openChestHere" class="primary">开启宝箱<small>抽 1 暗牌 + 展示区选 1</small></button>`:''}
    ${onExit?`<button id="declareExit" class="primary" ${eligible?'':'disabled'}>宣告离开地牢<small>${eligible?'免费，回合立即结束':'尚未满足离开条件'}</small></button>`:''}
    <button id="conserveBtn">保留 Conserve<small>至多 3 个新鲜移入保留，结束回合</small></button>
    <button id="endTurn">结束回合<small>可提前结束</small></button>
  </div>${ui.mode?`<p class="hint">${ui.mode==='hustle'?'点击「确认支付」开始疾行，然后逐格点击移动。':'点击棋盘上高亮的目标格。'}${inHazard?' 你在危险格上：只能战斗/拆除、离开该格或结束回合。':''}</p>`:''}
  ${ui.payment?paymentHTML():''}`;
 }
 return`<div class="panel" data-tabpanel="panel">
  <div class="card"><div class="turn-banner">${S.phase==='playing'?(myTurn?'🟢 你的回合':'⚪ '+esc(op().name)+' 的回合'):'探索阶段'}</div>
   <p class="hint">你：${esc(me().name)}${me().explorer.pos!==null?` · 位置 ${coord(me().explorer.pos)}`:''} ｜ 对手：${esc(op().name)}${op().explorer&&op().explorer.pos!==null?` · 位置 ${coord(op().explorer.pos)}`:''} ${op().connected?'· 在线':'· 离线'}${S.finalTurnPlayer!==null&&S.phase==='playing'?' · ⏳ 最后回合阶段':''}</p>
   ${achievementsHTML(me())}<div style="height:8px"></div>${cubeZonesHTML()}
   <p class="hint">对手成就：宝箱 ${op().explorer.achievements.chests} · 怪物 ${op().explorer.achievements.monsters} · 陷阱 ${op().explorer.achievements.traps} · 宝藏收藏 ${op().explorer.collectionCount} 张（隐藏）</p>
  </div>
  <div class="card"><h3>行动</h3>${actions}</div>
  <div class="card"><h3>宝藏展示区 <small class="hint">牌堆 ${S.deckCount} 张${S.deckTopBase?`（顶牌基础分 ${S.deckTopBase}）`:''}</small></h3>
   <div class="treasures">${S.display.map(id=>treasureCard(id)).join('')||'<span class="hint">展示区为空</span>'}</div></div>
  <div class="card"><h3>我的宝藏收藏（${S.myCollection.length} 张，对手不可见）</h3>
   <div class="treasures">${S.myCollection.map(id=>treasureCard(id)).join('')||'<span class="hint">还没有宝藏，开宝箱获得</span>'}</div></div>
 </div>`;
}
function paymentHTML(){
 const p=ui.payment,sel=p.sel,ids=paymentIds(sel);
 const cubes=myCubes().filter(c=>capacity(c)>0);
 return`<div style="margin-top:12px;border-top:1px solid #33525e;padding-top:10px">
  <b>${esc(p.title)}</b><p class="hint">点击方块调整花费次数（保留方块可花两次：先入新鲜、再入已花费）。已选 ${ids.length} 次花费。</p>
  <div>${cubes.map(c=>`<button class="cube ${c.type} ${sel[c.id]?'sel':''}" data-pay-cube="${c.id}" title="${cubeName(c)}（${c.zone==='conserved'?'保留':'新鲜'}）">${cubeLabel(c)}${sel[c.id]>1?'×'+sel[c.id]:''}</button>`).join('')}</div>
  <div class="row" style="display:flex;gap:10px;margin-top:10px"><button class="primary" id="confirmPayment">确认支付</button><button id="cancelPayment">取消</button></div></div>`;
}
function tabsHTML(){
 return`<div class="tabs">${[['explore','探索地图'],['lair','我的地牢'],['panel','行动与宝藏'],['log','日志']].map(([t,label])=>`<button data-tab="${t}" class="${ui.tab===t?'sel':''}">${label}</button>`).join('')}</div>`;
}
function render(){
 const app=$('#app');
 $('#roomInfo').innerHTML=session&&S?`房间码 <b>${S.code}</b> · ${esc(me().name)}${S.players.length<2?' · 等待朋友加入，把房间码发给他':''}`:'';
 $('#undoBtn').style.display=session?'':'none';$('#restartBtn').style.display=session?'':'none';$('#leaveBtn').style.display=session?'':'none';
 const banner=$('#requestBanner');
 if(S&&S.pendingRequest){const r=S.pendingRequest;
   banner.innerHTML=r.from===S.me?`已请求${r.type==='undo'?'撤销上一个动作':'重开一局'}，等待对方确认…`
     :`${esc(op().name)} 请求${r.type==='undo'?'撤销上一个动作':'重开一局'}，同意吗？ <button class="primary" id="reqAccept">同意</button><button id="reqReject">拒绝</button>`;
 }else banner.innerHTML='';
 if(!session||!S){renderLobby(app);renderModal();return}
 if(S.phase==='building')renderBuilding(app);
 else if(S.phase==='chooseFirst')renderChooseFirst(app);
 else if(S.phase==='playing')renderPlaying(app);
 else renderScoring(app);
 renderModal();
 const lb=$('#logBox');if(lb)lb.scrollTop=lb.scrollHeight;
 document.querySelectorAll('[data-tabpanel]').forEach(el=>el.classList.toggle('active',el.dataset.tabpanel===ui.tab));
}
function renderLobby(app){
 app.innerHTML=`<div class="hero"><img src="/assets/hall.webp" alt=""><div class="hero-text">
  <h1>Lairs · 双人地牢对决</h1><p>各自秘密建造地牢，再探索对方的地牢：探明地图、击败怪物、开启宝箱、抢先逃出并赢得更高分。</p></div></div>
 <div class="lobby">
  <div class="card"><h2>创建房间</h2><label>你的昵称</label><input id="createName" maxlength="16" placeholder="例如：zhang">
   <div class="row"><button class="primary" id="createBtn">创建并进入</button></div>
   <p class="hint">创建后把 6 位房间码发给朋友，他打开同一链接输入房间码即可加入，不用注册。</p></div>
  <div class="card"><h2>加入房间</h2><label>你的昵称</label><input id="joinName" maxlength="16" placeholder="例如：朋友">
   <label>房间码</label><input id="joinCode" maxlength="6" placeholder="6 位房间码" style="text-transform:uppercase">
   <div class="row"><button class="primary" id="joinBtn">加入对局</button></div>
   <p class="hint">断线或刷新后，用同一浏览器打开本页会自动回到原对局。</p></div>
 </div>`;
 $('#createBtn').onclick=async()=>{try{const d=await api('/api/create',{name:$('#createName').value.trim()||'玩家1'});session={code:d.code,token:d.token};localStorage.setItem('lairs-session',JSON.stringify(session));S=d.state;connectSSE();afterState()}catch(e){toast(e.message)}};
 $('#joinBtn').onclick=async()=>{try{const d=await api('/api/join',{name:$('#joinName').value.trim()||'玩家2',code:$('#joinCode').value.trim().toUpperCase()});session={code:d.code,token:d.token};localStorage.setItem('lairs-session',JSON.stringify(session));S=d.state;connectSSE();afterState()}catch(e){toast(e.message)}};
}
const TOOLS=[['start','起点',''],['exit','出口',''],['chest','宝箱','/assets/chest.png'],['monster','怪物','/assets/monster-token.webp'],['trap','陷阱','/assets/trap-tile.webp'],['erase','橡皮','']];
function renderBuilding(app){
 const draft=S.myDraft,counts=t=>draft.features.filter(f=>f===t).length;
 const need={start:1,exit:1,chest:3,monster:3,trap:3};
 app.innerHTML=`${tabsHTML()}<div class="layout build">
  <div class="board-wrap" data-tabpanel="explore"><h3>建造你的地牢 <small class="hint">墙 ${draft.walls.length}/17–20</small></h3>
   ${me().submitted?lairBoard(S.myLair,'我的地牢',null):lairBoard(draft,'我的地牢',null,true)}
   <p class="hint">选工具后点格子放特征；点格子边缘的细条切换墙（外围默认是墙）。每格至多 1 个特征。</p></div>
  <div class="panel" data-tabpanel="panel">
   <div class="card"><h3>建造工具</h3><div class="tools">
    ${TOOLS.map(([t,label,img])=>`<button data-tool="${t}" class="${ui.tool===t?'sel':''}">${img?`<img src="${img}" alt="">`:''}${label}${need[t]?` ${counts(t)}/${need[t]}`:''}</button>`).join('')}
   </div>
   <div style="display:flex;gap:10px;flex-wrap:wrap"><button id="randomLair">🎲 随机生成合法地牢</button><button id="clearLair">清空</button></div></div>
   <div class="card"><h3>合法性检查</h3>
    ${S.draftIssues.length?`<div class="issues">${S.draftIssues.map(i=>'• '+esc(i)).join('<br>')}</div>`:'<div class="ok">✅ 地牢合法，可以提交！</div>'}
    <p class="hint">规则：全部格子从起点可达；到每个目标（出口+3宝箱）至少有一条至多经过 1 怪 + 1 陷阱的路径（Peril 规则）。先提交者选择谁先探索。</p>
    <button class="primary" id="submitLair" ${me().submitted||S.draftIssues.length||S.players.length<2?'disabled':''}>${me().submitted?'已提交，等待对方':'提交地牢'}</button>
    <p class="hint">${S.players.length<2?`等待朋友加入：房间码 ${S.code}`:op().submitted?'对手已提交地牢':`对手 ${esc(op().name)} 正在建造…`}</p></div>
   ${logHTML(false)}
  </div></div>`;
 document.querySelectorAll('[data-tool]').forEach(b=>b.onclick=()=>{ui.tool=b.dataset.tool;render()});
 document.querySelectorAll('[data-edit-cell]').forEach(el=>el.onclick=e=>{
   if(e.target.dataset.wall)return;
   const i=+el.dataset.editCell,d=JSON.parse(JSON.stringify(S.myDraft));
   d.features[i]=ui.tool==='erase'?null:(d.features[i]===ui.tool?null:ui.tool);
   saveDraft(d);
 });
 document.querySelectorAll('[data-wall]').forEach(b=>b.onclick=e=>{e.stopPropagation();const d=JSON.parse(JSON.stringify(S.myDraft));const w=b.dataset.wall;
   d.walls=d.walls.includes(w)?d.walls.filter(x=>x!==w):[...d.walls,w];saveDraft(d)});
 const rl=$('#randomLair');if(rl)rl.onclick=randomLair;
 const cl=$('#clearLair');if(cl)cl.onclick=()=>saveDraft({features:Array(36).fill(null),walls:[]});
 const sb=$('#submitLair');if(sb)sb.onclick=()=>act('submitLair').catch(()=>{});
}
let saveTimer=null;
function saveDraft(d){S.myDraft=d;render();clearTimeout(saveTimer);saveTimer=setTimeout(()=>act('saveDraft',d).catch(()=>{}),250)}
function localValidate(lair){
 // mirror of server validation for random generation
 const count=t=>lair.features.filter(f=>f===t).length;
 if(count('start')!==1||count('exit')!==1||count('chest')!==3||count('monster')!==3||count('trap')!==3)return false;
 if(lair.walls.length<17||lair.walls.length>20)return false;
 const wall=(a,b)=>{const r1=Math.floor(a/6),c1=a%6,r2=Math.floor(b/6),c2=b%6;return lair.walls.includes(r1===r2?`v${r1}-${Math.min(c1,c2)}`:`h${Math.min(r1,r2)}-${c1}`)};
 const nbrs=i=>{const r=Math.floor(i/6),c=i%6,out=[];[[-1,0],[0,1],[1,0],[0,-1]].forEach(([dr,dc])=>{const nr=r+dr,nc=c+dc;if(nr<0||nr>5||nc<0||nc>5)return;const j=nr*6+nc;if(!wall(i,j))out.push(j)});return out};
 const start=lair.features.indexOf('start'),seen=new Set([start]),q=[start];
 while(q.length){const i=q.pop();for(const j of nbrs(i))if(!seen.has(j)){seen.add(j);q.push(j)}}
 if(seen.size<36)return false;
 for(const goal of lair.features.map((f,i)=>['exit','chest'].includes(f)?i:-1).filter(i=>i>=0)){
   const seen2=new Set([start+',0,0']),q2=[[start,0,0]];let ok=false;
   while(q2.length&&!ok){const[i,m,t]=q2.shift();for(const j of nbrs(i)){let nm=m+(lair.features[j]==='monster'?1:0),nt=t+(lair.features[j]==='trap'?1:0);if(nm>1||nt>1)continue;const k=`${j},${nm},${nt}`;if(seen2.has(k))continue;seen2.add(k);if(j===goal){ok=true;break}q2.push([j,nm,nt])}}
   if(!ok)return false;
 }
 return true;
}
function randomLair(){
 const allWalls=[];for(let r=0;r<5;r++)for(let c=0;c<6;c++)allWalls.push(`h${r}-${c}`);for(let r=0;r<6;r++)for(let c=0;c<5;c++)allWalls.push(`v${r}-${c}`);
 for(let attempt=0;attempt<3000;attempt++){
   const cells=[...Array(36).keys()].sort(()=>Math.random()-.5);
   const features=Array(36).fill(null);
   features[cells[0]]='start';features[cells[1]]='exit';
   cells.slice(2,5).forEach(i=>features[i]='chest');cells.slice(5,8).forEach(i=>features[i]='monster');cells.slice(8,11).forEach(i=>features[i]='trap');
   const walls=[...allWalls].sort(()=>Math.random()-.5).slice(0,17+Math.floor(Math.random()*4));
   const lair={features,walls};
   if(localValidate(lair)){saveDraft(lair);toast('已生成合法地牢，可继续微调');return}
 }
 toast('随机生成失败，请重试');
}
function renderChooseFirst(app){
 app.innerHTML=`<div class="card" style="max-width:640px;margin:30px auto;text-align:center">
  <h2>双方地牢建造完成</h2>
  ${S.chooser===S.me?`<p>你先完成建造，由你选择谁先探索：</p><div style="display:flex;gap:12px;justify-content:center">
   <button class="primary" id="firstMe">我先探索</button><button id="firstOp">让 ${esc(op().name)} 先探索</button></div>`
  :`<p>等待 ${esc(op().name)} 选择谁先探索…</p>`}
  <div style="height:14px"></div>${lairBoard(S.myLair,'我的地牢',null)}</div>${logHTML()}`;
 const a=$('#firstMe'),b=$('#firstOp');
 if(a)a.onclick=()=>act('chooseFirst',{first:S.me}).catch(()=>{});
 if(b)b.onclick=()=>act('chooseFirst',{first:1-S.me}).catch(()=>{});
}
function renderPlaying(app){
 app.innerHTML=`${tabsHTML()}<div class="layout">
  <div class="board-wrap" data-tabpanel="explore"><h3>探索地图（${esc(op().name)} 的地牢）<small class="hint">已探明 ${S.myKnown.filter(Boolean).length}/36</small></h3>${exploreBoard()}
   <p class="hint">自动记录已探明格的墙与特征；怪物格右上角数字是剩余目标值。</p></div>
  <div class="board-wrap" data-tabpanel="lair"><h3>我的地牢<small class="hint">对手位置可见</small></h3>${lairBoard(S.myLair,'我的地牢',op().explorer.started?op().explorer.pos:null)}</div>
  ${panelHTML()}
 </div><div style="height:14px"></div>${logHTML()}`;
 bindPlaying();
}
function bindPlaying(){
 document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
   const mode=b.dataset.mode;ui.mode=ui.mode===mode?null:mode;ui.payment=null;
   if(ui.mode==='hustle')ui.payment={action:'hustleStart',title:'疾行 Hustle：任意 2 方块，或 1 个迅捷方块',cost:{any:2,attr:'quickness'},sel:recommendPayment({any:2,attr:'quickness'})};
   render();
 });
 document.querySelectorAll('[data-cell]').forEach(el=>el.onclick=()=>{
   const cell=+el.dataset.cell;
   if(S.pending&&S.pending.kind==='hustle'){act('hustleMove',{cell}).catch(()=>{});return}
   if(!ui.mode)return;
   if(!targetsFor(ui.mode).has(cell)){toast('该格不是当前行动的合法目标（可能有墙或未探明）');return}
   const costs={creep:{any:1},backtrack:{any:99,attr:'quickness'},peer:{any:2,attr:'perception'}};
   const titles={creep:`潜行到 ${coord(cell)}：任意 1 方块`,backtrack:`回溯到 ${coord(cell)}：1 个迅捷方块`,peer:`探查 ${coord(cell)}：任意 2 方块，或 1 个感知方块`};
   ui.payment={action:ui.mode,cell,title:titles[ui.mode],cost:costs[ui.mode],sel:recommendPayment(costs[ui.mode].any===99?{any:1,attr:'quickness'}:costs[ui.mode])};
   ui.tab='panel';render();
 });
 const cp=$('#confirmPayment');if(cp)cp.onclick=async()=>{const p=ui.payment;ui.payment=null;ui.mode=null;
   await act(p.action,{cell:p.cell,cubeIds:paymentIds(p.sel)}).catch(()=>{})};
 const xp=$('#cancelPayment');if(xp)xp.onclick=()=>{ui.payment=null;ui.mode=null;render()};
 document.querySelectorAll('[data-pay-cube]').forEach(b=>b.onclick=()=>{
   const c=myCubes().find(x=>x.id===b.dataset.payCube),sel=ui.payment.sel;
   sel[c.id]=((sel[c.id]||0)+1)%(capacity(c)+1);if(!sel[c.id])delete sel[c.id];render();
 });
 const on=(id,fn)=>{const el=$(id);if(el)el.onclick=fn};
 on('#stopHustle',()=>act('stopHustle').catch(()=>{}));
 on('#endTurn',()=>act('endTurn').catch(()=>{}));
 on('#fightBtn',()=>act('fight').catch(()=>{}));
 on('#openChestHere',()=>act('openChest').catch(()=>{}));
 on('#declareExit',()=>act('declareExit').catch(()=>{}));
 on('#conserveBtn',()=>{ui.conserveSel=new Set();ui.showConserve=true;render()});
}
function renderScoring(app){
 const finished=S.phase==='finished';
 let body='';
 if(!finished){
   if(me().scoreChoice)body=`<p>已提交计分选择，等待 ${esc(op().name)}…</p>`;
   else body=`<p>选择至多 4 张宝藏正面全额计分（基础+奖励，奖励只看正面牌的类型/关键词），其余翻面每张 1 分。系统已给出最优推荐，可自行调整。</p>
    <div class="treasures" style="flex-wrap:wrap">${S.myCollection.map(id=>treasureCard(id,{sel:ui.scoreSel&&ui.scoreSel.has(id),attr:`data-score-card="${id}"`})).join('')||'<span class="hint">没有宝藏</span>'}</div>
    <p class="hint">已选正面 ${ui.scoreSel?ui.scoreSel.size:0}/4 张${S.optimal?` · 最优推荐宝藏分 ${S.optimal.score}`:''}</p>
    <div style="display:flex;gap:10px"><button id="optimalBtn">用最优推荐</button><button class="primary" id="submitScore">提交计分</button></div>`;
 }else{
   const r=S.results;
   body=`<h2>${r.winner===S.me?'🏆 你获胜！':'🏆 '+esc(S.players[r.winner].name)+' 获胜'}</h2>
   <table class="score"><tr><th>玩家</th><th>宝藏</th><th>怪物</th><th>离开</th><th>总分</th></tr>
   ${r.players.map((x,i)=>`<tr><td>${esc(S.players[i].name)}</td><td>${x.treasure.treasureScore}</td><td>${x.monsterScore}</td><td>${x.exitScore}</td><td><b>${x.total}</b></td></tr>`).join('')}</table>
   ${r.players.map((x,i)=>`<h3>${esc(S.players[i].name)} 的宝藏（正面 ${x.faceup.length} 张，翻面 ${x.treasure.facedown} 张）</h3>
     <div class="treasures" style="flex-wrap:wrap">${x.collection.map(id=>treasureCard(id,{sel:x.faceup.includes(id)})).join('')||'<span class="hint">无</span>'}</div>
     <p class="hint">${x.treasure.details.map(d=>`${S.treasures[d.id].zh} ${d.base}+${d.bonus}`).join('；')}</p>`).join('')}
   <button class="primary" id="restartBtn2">再来一局（需对方确认）</button>`;
 }
 app.innerHTML=`${tabsHTML()}<div class="layout">
  <div class="board-wrap" data-tabpanel="explore"><h3>探索地图</h3>${exploreBoard()}</div>
  <div class="board-wrap" data-tabpanel="lair"><h3>${finished?'对手的地牢（已揭晓）':'我的地牢'}</h3>${lairBoard(finished&&S.opponentLair?S.opponentLair:S.myLair,'',null)}</div>
  <div class="panel" data-tabpanel="panel"><div class="card"><h3>${finished?'最终计分':'计分阶段'}</h3>${body}</div></div>
 </div><div style="height:14px"></div>${logHTML()}`;
 document.querySelectorAll('[data-score-card]').forEach(b=>b.onclick=()=>{const id=+b.dataset.scoreCard;
   if(ui.scoreSel.has(id))ui.scoreSel.delete(id);else{if(ui.scoreSel.size>=4){toast('至多 4 张正面');return}ui.scoreSel.add(id)}render()});
 const ob=$('#optimalBtn');if(ob)ob.onclick=()=>{ui.scoreSel=new Set(S.optimal.ids);render()};
 const ss=$('#submitScore');if(ss)ss.onclick=()=>act('submitScore',{faceup:[...ui.scoreSel]}).catch(()=>{});
 const rb=$('#restartBtn2');if(rb)rb.onclick=()=>act('requestRestart').catch(()=>{});
}
function modalBox(html){$('#modal').innerHTML=`<div class="modal-bg"><div class="modal-box">${html}</div></div>`}
function renderModal(){
 const m=$('#modal');if(!S||!session){m.innerHTML='';return}
 if(ui.showRules){
   m.innerHTML=`<div class="modal-bg"><div class="modal-box"><h2>规则速查（基础版）</h2>
   <p class="hint">建造：6×6 地牢放起点、出口、3宝箱、3怪物、3陷阱与 17–20 面墙；全部可达且 Peril 规则成立。先建好者选先手。<br>
   回合：刷新能量（已花费→新鲜，疲劳→已花费）后花方块行动。潜行任意1；疾行任意2/迅捷1（至多3格，进非空格停）；回溯迅捷1（穿已知空格）；探查任意2/感知1（探明相邻格可免费进入）；保留至多3个新鲜并结束回合。保留方块下回合可花两次。<br>
   危险：进未知危险立即受打击；进已知危险必须战斗/拆除。检定花方块买骰（骰面 1,2,2,3,3,4），总和≥目标成功。怪物失败目标值减骰点；陷阱失败陷阱移除。疲劳惩罚无法完全履行时，先尽量按要求疲劳，不足部分任选方块补足。<br>
   宝箱：抽1暗牌+展示区选1。出口：3宝箱/3怪物/2+2 时站在出口免费离开，先离开4分且对方打最后回合，后离开2分。<br>
   计分：宝藏至多4张正面全额、其余每张1分；第2怪+2、第3怪再+4；平局先离开者胜。</p>
   <div class="dice-row"><img src="/assets/dice-1.webp" alt="骰面1"><img src="/assets/dice-2.webp" alt="骰面2"><img src="/assets/dice-3.webp" alt="骰面3"><img src="/assets/dice-4.webp" alt="骰面4"></div><p class="hint">基础骰六面：1、2、2、3、3、4。</p><img class="rules-img" src="/assets/screen-rules.webp" alt="屏风规则速查">
   <div class="hazard-cards"><img src="/assets/monster-card.webp" alt="饥饿史莱姆"><img src="/assets/trap-card.webp" alt="油腻陷坑"></div>
   <div class="row"><button class="primary" id="closeModal">关闭</button></div></div></div>`;
   $('#closeModal').onclick=()=>{ui.showRules=false;render()};return;
 }
 if(ui.showConserve){
   const fresh=myCubes().filter(c=>c.zone==='fresh'),conserved=myCubes().filter(c=>c.zone==='conserved').length;
   modalBox(`<h2>保留方块并结束回合</h2><p class="hint">至多把 3 个新鲜方块移入保留槽（当前已保留 ${conserved} 个，槽位共 3 个）。保留方块下回合可花费两次。</p>
    <div>${fresh.map(c=>`<button class="cube ${c.type} ${ui.conserveSel.has(c.id)?'sel':''}" data-conserve="${c.id}">${cubeLabel(c)}</button>`).join('')||'<span class="hint">没有新鲜方块</span>'}</div>
    <div class="row"><button class="primary" id="confirmConserve">保留 ${ui.conserveSel.size} 个并结束回合</button><button id="cancelConserve">取消</button></div>`);
   document.querySelectorAll('[data-conserve]').forEach(b=>b.onclick=()=>{const id=b.dataset.conserve;
     if(ui.conserveSel.has(id))ui.conserveSel.delete(id);else if(ui.conserveSel.size<Math.min(3,3-conserved))ui.conserveSel.add(id);else toast('保留槽不足');render()});
   $('#confirmConserve').onclick=async()=>{ui.showConserve=false;await act('conserve',{cubeIds:[...ui.conserveSel]}).catch(()=>{})};
   $('#cancelConserve').onclick=()=>{ui.showConserve=false;render()};return;
 }
 const pend=S.pending;
 if(!pend||pend.player!==S.me||S.phase!=='playing'){m.innerHTML='';return}
 if(pend.kind==='penalty'){
   const cubes=myCubes().filter(c=>c.zone!=='fatigued');
   modalBox(`<h2>⚡ 疲劳惩罚</h2><p>${pend.hazard==='monster'?'饥饿史莱姆打击：疲劳任意 2 个方块。':'油腻陷坑打击：疲劳 2 个新鲜方块（保留方块算新鲜）；若新鲜不足，不足部分任选其他方块补足。'}</p>
    <p class="hint">已为你推荐选择，可点击调整。当前已选 ${ui.penaltySel.size} 个。</p>
    <div>${cubes.map(c=>`<button class="cube ${c.type} ${ui.penaltySel.has(c.id)?'sel':''}" data-penalty="${c.id}" title="${cubeName(c)}">${cubeLabel(c)}</button>`).join('')}</div>
    <p class="hint">${cubes.map(c=>`${cubeLabel(c)}=${c.zone==='conserved'?'保留':c.zone==='fresh'?'新鲜':'已花费'}`).join(' · ')}</p>
    <div class="row"><button class="primary" id="confirmPenalty">确认疲劳</button></div>`);
   document.querySelectorAll('[data-penalty]').forEach(b=>b.onclick=()=>{const id=b.dataset.penalty;
     ui.penaltySel.has(id)?ui.penaltySel.delete(id):ui.penaltySel.add(id);render()});
   $('#confirmPenalty').onclick=()=>act('resolvePenalty',{cubeIds:[...ui.penaltySel]}).catch(()=>{});
 }else if(pend.kind==='check'){
   const target=pend.hazard==='monster'?(S.myKnown[pend.cell].monsterTarget||6):5;
   const dice=paymentIds(ui.checkSel).length;
   modalBox(`<h2>${pend.hazard==='monster'?'👹 战斗：饥饿史莱姆':'🪤 拆除：油腻陷坑'}</h2>
    <p>目标值 <b>${target}</b>。花方块买骰（1 方块 1 骰，骰面 1,2,2,3,3,4），总和 ≥ ${target} 成功。可以买 0 骰（必败）。${pend.hazard==='monster'?'失败受打击且目标值减去骰点总和。':'失败受打击且陷阱移除。'}</p>
    <p class="hint">点击方块调整买骰花费（保留方块可花两次买 2 骰）。将掷 ${dice} 骰。</p>
    <div>${myCubes().filter(c=>capacity(c)>0).map(c=>`<button class="cube ${c.type} ${ui.checkSel[c.id]?'sel':''}" data-check-cube="${c.id}">${cubeLabel(c)}${ui.checkSel[c.id]>1?'×'+ui.checkSel[c.id]:''}</button>`).join('')||'<span class="hint">没有可花费方块，只能 0 骰</span>'}</div>
    <div class="row"><button class="primary" id="confirmCheck">掷 ${dice} 骰检定</button></div>`);
   document.querySelectorAll('[data-check-cube]').forEach(b=>b.onclick=()=>{const c=myCubes().find(x=>x.id===b.dataset.checkCube);
     ui.checkSel[c.id]=((ui.checkSel[c.id]||0)+1)%(capacity(c)+1);if(!ui.checkSel[c.id])delete ui.checkSel[c.id];render()});
   $('#confirmCheck').onclick=async()=>{const d=await act('resolveCheck',{cubeIds:paymentIds(ui.checkSel)}).catch(()=>null);
     if(d&&d.result)toast(`掷骰 ${d.result.rolls.join('+')||0} = ${d.result.total}（目标 ${d.result.target}）`)};
 }else if(pend.kind==='chest'){
   modalBox(`<h2>🧰 宝箱 ${coord(pend.cell)}</h2><p>开启后先抽 1 张暗牌宝藏，再从展示区选 1 张。</p>
    <div class="row"><button class="primary" id="openChest">开启宝箱</button><button id="declineChest">暂不开启</button></div>`);
   $('#openChest').onclick=()=>act('openChest').catch(()=>{});
   $('#declineChest').onclick=()=>act('declineChest').catch(()=>{});
 }else if(pend.kind==='chestDisplay'){
   modalBox(`<h2>选择展示区宝藏</h2><p class="hint">暗牌已加入你的收藏。现在从展示区选 1 张，选后展示区补牌。</p>
    <div class="treasures" style="flex-wrap:wrap">${S.display.map(id=>treasureCard(id,{attr:`data-display="${id}"`})).join('')}</div>`);
   document.querySelectorAll('[data-display]').forEach(b=>b.onclick=()=>act('chooseDisplay',{treasureId:+b.dataset.display}).catch(()=>{}));
 }else if(pend.kind==='peerMove'){
   const k=S.myKnown[pend.cell];
   modalBox(`<h2>探查结果 ${coord(pend.cell)}</h2><p>该格是${k.feature?'特征：'+({monster:'怪物',trap:'陷阱',chest:'宝箱',exit:'出口',start:'起点'}[k.feature]):'空格'}。要免费进入吗？</p>
    <div class="row"><button class="primary" id="peerEnter">免费进入</button><button id="peerDecline">不进入</button></div>`);
   $('#peerEnter').onclick=()=>act('peerEnter').catch(()=>{});
   $('#peerDecline').onclick=()=>act('peerDecline').catch(()=>{});
 }else m.innerHTML='';
}
document.addEventListener('click',e=>{
 const tab=e.target.closest('[data-tab]');if(tab){ui.tab=tab.dataset.tab;render();return}
 if(e.target.id==='reqAccept')act('respondRequest',{accept:true}).catch(()=>{});
 if(e.target.id==='reqReject')act('respondRequest',{accept:false}).catch(()=>{});
});
$('#rulesBtn').onclick=()=>{ui.showRules=true;render()};
$('#undoBtn').onclick=()=>{if(session)act('requestUndo').catch(()=>{})};
$('#restartBtn').onclick=()=>{if(session)act('requestRestart').catch(()=>{})};
$('#leaveBtn').onclick=()=>{if(confirm('离开房间？本浏览器将清除重连令牌。')){session=null;S=null;localStorage.removeItem('lairs-session');if(es)es.close();render()}};
restore();
