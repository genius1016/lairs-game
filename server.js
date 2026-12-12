'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const PORT=process.env.PORT||3000, TEST=process.env.LAIRS_TEST==='1';
const PUBLIC=path.join(__dirname,'public');
const TREASURES=[
{id:0,name:"Sun Shard",zh:"太阳碎片",base:1,type:"shard",typeZh:"碎片",keyword:null,bonusZh:"+2 分 / 每张你拥有的其他碎片（不同名）"},
{id:1,name:"Hero's Crown",zh:"英雄之冠",base:1,type:"crown",typeZh:"王冠",keyword:null,bonusZh:"若你是先离开地牢的玩家，+4 分"},
{id:2,name:"Tranquil Goblet",zh:"宁静高脚杯",base:1,type:"cup",typeZh:"杯",keyword:"harmony",bonusZh:"若你有其他杯，+4 分"},
{id:3,name:"Warrior's Amulet",zh:"战士护符",base:1,type:"amulet",typeZh:"护符",keyword:null,bonusZh:"+1 分 / 每只已击败的怪物"},
{id:4,name:"Moon Shard",zh:"月亮碎片",base:1,type:"shard",typeZh:"碎片",keyword:null,bonusZh:"+2 分 / 每张你拥有的其他碎片（不同名）"},
{id:5,name:"Tome of Divinity",zh:"神性典籍",base:1,type:"book",typeZh:"书",keyword:"harmony",bonusZh:"若你有其他书，+3 分"},
{id:6,name:"Chalice of Blood",zh:"鲜血圣杯",base:1,type:"cup",typeZh:"杯",keyword:"discord",bonusZh:"+2 分 / 每只已击败的怪物"},
{id:7,name:"Cursed Amulet",zh:"诅咒护符",base:1,type:"amulet",typeZh:"护符",keyword:"discord",bonusZh:"若你有其他护符，+4 分"},
{id:8,name:"Crystal Orb",zh:"水晶宝珠",base:1,type:"orb",typeZh:"宝珠",keyword:"harmony",bonusZh:"若你有其他宝珠，+4 分"},
{id:9,name:"Shadow Orb",zh:"暗影宝珠",base:1,type:"orb",typeZh:"宝珠",keyword:"discord",bonusZh:"若你有其他宝珠，+3 分"},
{id:10,name:"Star Shard",zh:"星辰碎片",base:1,type:"shard",typeZh:"碎片",keyword:null,bonusZh:"+2 分 / 每张你拥有的其他碎片（不同名）"},
{id:11,name:"Book of Secrets",zh:"秘密之书",base:1,type:"book",typeZh:"书",keyword:"discord",bonusZh:"若你有其他书，+4 分"},
{id:12,name:"Thief's Amulet",zh:"盗贼护符",base:1,type:"amulet",typeZh:"护符",keyword:null,bonusZh:"+1 分 / 每个已开启的宝箱"},
{id:13,name:"Hunter's Bestiary",zh:"猎手图鉴",base:2,type:"book",typeZh:"书",keyword:null,bonusZh:"若已击败至少 2 只怪物，+2 分"},
{id:14,name:"Cartographer's Scroll",zh:"制图师卷轴",base:2,type:"scroll",typeZh:"卷轴",keyword:null,bonusZh:"若你的地图没有未知格，+3 分"},
{id:15,name:"Scroll of Truth",zh:"真理卷轴",base:2,type:"scroll",typeZh:"卷轴",keyword:"harmony",bonusZh:"若你没有 Discord（纷争）物品，+3 分"},
{id:16,name:"Orb of Sight",zh:"洞察宝珠",base:2,type:"orb",typeZh:"宝珠",keyword:null,bonusZh:"+1 分 / 每个已拆除的陷阱"},
{id:17,name:"Gladewalker's Tiara",zh:"林间行者头冠",base:2,type:"crown",typeZh:"王冠",keyword:null,bonusZh:"若你有其他王冠 +1 分；若地图没有未知格再 +3 分"},
{id:18,name:"Demon Statue",zh:"恶魔雕像",base:2,type:"statue",typeZh:"雕像",keyword:"discord",bonusZh:"+1 分 / 每件你拥有的其他雕像"},
{id:19,name:"Scroll of Harmony",zh:"和谐卷轴",base:3,type:"scroll",typeZh:"卷轴",keyword:null,bonusZh:"+2 分 / 每件你拥有的其他 Harmony（和谐）物品"},
{id:20,name:"Idol of Discord",zh:"纷争神像",base:3,type:"statue",typeZh:"雕像",keyword:"discord",bonusZh:"+2 分 / 每件你拥有的 Discord（纷争）物品（含本牌）"},
{id:21,name:"King's Crown",zh:"国王之冠",base:3,type:"crown",typeZh:"王冠",keyword:null,bonusZh:"+1 分 / 每件你拥有的其他王冠"}];
const DIRS=[[-1,0,'北'],[0,1,'东'],[1,0,'南'],[0,-1,'西']];
const rooms=new Map();
const clone=o=>JSON.parse(JSON.stringify(o));
const coord=i=>'ABCDEF'[Math.floor(i/6)]+(i%6+1);
const rc=i=>[Math.floor(i/6),i%6];
function rng(room){room.rngState=(room.rngState+0x6D2B79F5)>>>0;let t=room.rngState;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}
function shuffle(room,a){for(let i=a.length-1;i>0;i--){const j=Math.floor(rng(room)*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function emptyLair(){return{features:Array(36).fill(null),walls:[]}}
function wallBetween(lair,a,b){const[r1,c1]=rc(a),[r2,c2]=rc(b);if(Math.abs(r1-r2)+Math.abs(c1-c2)!==1)return true;const key=r1===r2?`v${r1}-${Math.min(c1,c2)}`:`h${Math.min(r1,r2)}-${c1}`;return lair.walls.includes(key)}
function neighbors(lair,i){const[r,c]=rc(i),out=[];DIRS.forEach(([dr,dc],d)=>{const nr=r+dr,nc=c+dc;if(nr<0||nr>5||nc<0||nc>5)return;const j=nr*6+nc;if(!wallBetween(lair,i,j))out.push({j,d})});return out}
function wallsAround(lair,i){const[r,c]=rc(i);return DIRS.map(([dr,dc])=>{const nr=r+dr,nc=c+dc;if(nr<0||nr>5||nc<0||nc>5)return true;return wallBetween(lair,i,nr*6+nc)})}
function validateLair(lair){
 const issues=[];if(!lair||!Array.isArray(lair.features)||lair.features.length!==36||!Array.isArray(lair.walls))return['地牢数据不完整'];
 const count=t=>lair.features.filter(f=>f===t).length;
 const need={start:1,exit:1,chest:3,monster:3,trap:3},names={start:'起点',exit:'出口',chest:'宝箱',monster:'怪物',trap:'陷阱'};
 for(const t in need)if(count(t)!==need[t])issues.push(`${names[t]}需要 ${need[t]} 个，当前 ${count(t)} 个`);
 if(lair.walls.length<17||lair.walls.length>20)issues.push(`墙需要 17–20 面，当前 ${lair.walls.length} 面`);
 if(new Set(lair.walls).size!==lair.walls.length)issues.push('墙有重复');
 for(const w of lair.walls){const m=/^([hv])(\d)-(\d)$/.exec(w);if(!m||(m[1]==='h'&&(+m[2]>4||+m[3]>5))||(m[1]==='v'&&(+m[2]>5||+m[3]>4)))issues.push('存在无效的墙位置')}
 if(count('start')===1){
  const start=lair.features.indexOf('start'),seen=new Set([start]),q=[start];
  while(q.length){const i=q.pop();for(const{j}of neighbors(lair,i))if(!seen.has(j)){seen.add(j);q.push(j)}}
  if(seen.size<36)issues.push(`有 ${36-seen.size} 个格子从起点不可达`);
  // Peril: BFS over (cell, monsters<=1, traps<=1)
  const goals=lair.features.map((f,i)=>['exit','chest'].includes(f)?i:-1).filter(i=>i>=0);
  for(const goal of goals){
   const seen2=new Set([start+',0,0']),q2=[[start,0,0]];let ok=start===goal;
   while(q2.length&&!ok){const[i,m,t]=q2.shift();for(const{j}of neighbors(lair,i)){let nm=m,nt=t;if(lair.features[j]==='monster')nm++;if(lair.features[j]==='trap')nt++;if(nm>1||nt>1)continue;const k=`${j},${nm},${nt}`;if(seen2.has(k))continue;seen2.add(k);if(j===goal){ok=true;break}q2.push([j,nm,nt])}}
   if(!ok)issues.push(`Peril 规则：到${lair.features[goal]==='exit'?'出口':'宝箱'} ${coord(goal)} 没有一条至多经过 1 怪 + 1 陷阱的路径`);
  }
 }
 return issues;
}
function newCubes(){return[{id:'b1',type:'basic'},{id:'b2',type:'basic'},{id:'b3',type:'basic'},{id:'b4',type:'basic'},{id:'q',type:'quickness'},{id:'p',type:'perception'}].map(c=>({...c,zone:'spent'}))}
function newPlayer(name,token){return{name,token,draft:emptyLair(),lair:null,submitted:false,explorer:null,scoreChoice:null}}
function newExplorer(){return{pos:null,started:false,known:Array(36).fill(null),cubes:newCubes(),achievements:{chests:0,monsters:0,traps:0},collection:[],exited:false,exitOrder:null}}
function log(room,text,privateTo=null){room.log.push({t:Date.now(),text,privateTo});if(room.log.length>400)room.log.splice(0,room.log.length-400)}
function resetGame(room){
 room.phase='building';room.current=null;room.firstBuilder=null;room.chooser=null;room.pending=null;room.pendingRequest=null;room.history=[];room.finalTurnPlayer=null;room.firstExit=null;room.results=null;room.turn=0;
 room.deck=shuffle(room,TREASURES.map(t=>t.id));room.display=room.deck.splice(0,3);room.discard=[];
 room.players.forEach(p=>{p.draft=emptyLair();p.lair=null;p.submitted=false;p.explorer=newExplorer();p.scoreChoice=null});
}
function makeRoom(name,opts={}){
 let code;do{code=Array.from({length:6},()=>'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[crypto.randomInt(31)]).join('')}while(rooms.has(code));
 const room={code,players:[newPlayer(name,crypto.randomBytes(18).toString('hex'))],log:[],version:1,clients:new Set(),rngState:(opts.seed>>>0)||crypto.randomInt(1,2**31),diceQueue:TEST&&Array.isArray(opts.diceQueue)?[...opts.diceQueue]:[]};
 resetGame(room);
 if(TEST&&Array.isArray(opts.deckOrder)){room.deck=[...opts.deckOrder];room.display=room.deck.splice(0,3)}
 rooms.set(code,room);log(room,`${name} 创建了房间 ${code}`);return room;
}
function snapshot(room){
 const{history,clients,pendingRequest,...rest}=room;room.history.push(clone(rest));if(room.history.length>60)room.history.shift();
}
function broadcast(room){room.version++;for(const c of room.clients){try{c.res.write(`event: state\ndata: ${JSON.stringify(view(room,c.idx))}\n\n`)}catch{}}}
function err(msg){const e=new Error(msg);e.status=400;throw e}
function spendSteps(player,ids){
 if(!Array.isArray(ids))err('请选择要花费的方块');
 const zones={};player.explorer.cubes.forEach(c=>zones[c.id]=c.zone);
 for(const id of ids){if(zones[id]==='conserved')zones[id]='fresh';else if(zones[id]==='fresh')zones[id]='spent';else err('所选方块当前不可花费')}
 player.explorer.cubes.forEach(c=>c.zone=zones[c.id]);
}
function payCost(player,ids,cost){
 // cost {any:n} or {any:n,attr:'quickness'|'perception'}
 if(cost.attr&&ids.length===1){const c=player.explorer.cubes.find(x=>x.id===ids[0]);if(c&&c.type===cost.attr){spendSteps(player,ids);return}}
 if(cost.any>10)err('该行动必须花费 1 个指定属性方块');
 if(ids.length!==cost.any)err(`费用需要 ${cost.any} 个任意方块${cost.attr?'，或 1 个指定属性方块':''}`);
 spendSteps(player,ids);
}
function drawTreasure(room){
 if(!room.deck.length){if(!room.discard.length)return null;room.deck=shuffle(room,room.discard);room.discard=[];log(room,'宝藏牌堆抽空，弃牌堆洗混成为新牌堆')}
 return room.deck.shift();
}
function reveal(room,idx,cell){
 const lair=room.players[1-idx].lair,ex=room.players[idx].explorer;
 if(!ex.known[cell]){const f=lair.features[cell];ex.known[cell]={feature:f,walls:wallsAround(lair,cell),monsterTarget:f==='monster'?lair.monsterTargets[cell]:null,cleared:false}}
 return ex.known[cell];
}
function clearFeature(room,idx,cell){
 const lair=room.players[1-idx].lair;lair.features[cell]=null;const k=room.players[idx].explorer.known[cell];if(k){k.cleared=true;k.feature=null;k.monsterTarget=null}
}
function strike(room,idx,cell,hazard){
 const f=hazard||room.players[1-idx].lair.features[cell];
 room.pending={kind:'penalty',player:idx,cell,hazard:f,spec:f==='monster'?{count:2,eligible:'any'}:{count:2,eligible:'fresh'}};
 log(room,`${room.players[idx].name} 受到${f==='monster'?'饥饿史莱姆':'油腻陷坑'}的打击，需要疲劳 2 个${f==='trap'?'新鲜':''}方块`);
}
function resolveEntry(room,idx,cell,wasKnown,via){
 const ex=room.players[idx].explorer;ex.pos=cell;const known=reveal(room,idx,cell);const f=room.players[1-idx].lair.features[cell];
 if(f==='monster'||f==='trap'){
   if(!wasKnown){log(room,`${room.players[idx].name} 进入未知格 ${coord(cell)}，遭遇${f==='monster'?'怪物（饥饿史莱姆）':'陷阱（油腻陷坑）'}！`);strike(room,idx,cell)}
   else{room.pending={kind:'check',player:idx,cell,hazard:f,mandatory:true};log(room,`${room.players[idx].name} 进入已知危险 ${coord(cell)}，必须${f==='monster'?'战斗':'拆除陷阱'}`)}
 }else if(f==='chest'){room.pending={kind:'chest',player:idx,cell};log(room,`${room.players[idx].name} 到达宝箱 ${coord(cell)}，可选择开启`)}
 else if(f==='exit'){log(room,`${room.players[idx].name} 到达出口 ${coord(cell)}${exitEligible(ex)?'，已满足离开条件，可宣告离开':'，尚未满足离开条件'}`)}
 else if(f==='start'){log(room,`${room.players[idx].name} 移动到起点 ${coord(cell)}`)}
 else log(room,`${room.players[idx].name} 移动到 ${coord(cell)}（空格）`);
 return f;
}
function exitEligible(ex){const a=ex.achievements;return a.chests>=3||a.monsters>=3||(a.chests>=2&&a.monsters>=2)}
function startTurn(room,idx){
 room.current=idx;room.turn++;const p=room.players[idx],ex=p.explorer;
 const zones=ex.cubes.map(c=>c.zone);
 ex.cubes.forEach((c,i)=>{if(zones[i]==='spent')c.zone='fresh';else if(zones[i]==='fatigued')c.zone='spent'});
 if(!ex.started){ex.started=true;const start=room.players[1-idx].lair.features.indexOf('start');ex.pos=start;reveal(room,idx,start);log(room,`${p.name} 的首个回合：起点在 ${coord(start)}，已探明该格`)}
 log(room,`—— ${p.name} 的回合（能量已刷新）——`);
 if(room.finalTurnPlayer===idx)log(room,`${p.name} 这是最后一个完整回合`);
}
function endTurn(room,idx){
 room.pending=null;
 if(room.finalTurnPlayer===idx){room.phase='scoring';room.current=null;log(room,'对局结束，进入计分：各自选择至多 4 张宝藏正面计分');return}
 startTurn(room,1-idx);
}
function treasureBonus(card,faceup,ctx){
 const others=faceup.filter(c=>c.id!==card.id),hasType=t=>others.some(c=>c.type===t);
 switch(card.id){
  case 0:case 4:case 10:return 2*others.filter(c=>c.type==='shard').length;
  case 1:return ctx.firstExit?4:0;
  case 2:return hasType('cup')?4:0;
  case 3:return ctx.monsters;
  case 5:return hasType('book')?3:0;
  case 6:return 2*ctx.monsters;
  case 7:return hasType('amulet')?4:0;
  case 8:return hasType('orb')?4:0;
  case 9:return hasType('orb')?3:0;
  case 11:return hasType('book')?4:0;
  case 12:return ctx.chests;
  case 13:return ctx.monsters>=2?2:0;
  case 14:return ctx.allKnown?3:0;
  case 15:return faceup.some(c=>c.keyword==='discord')?0:3;
  case 16:return ctx.traps;
  case 17:return (hasType('crown')?1:0)+(ctx.allKnown?3:0);
  case 18:return others.filter(c=>c.type==='statue').length;
  case 19:return 2*others.filter(c=>c.keyword==='harmony').length;
  case 20:return 2*faceup.filter(c=>c.keyword==='discord').length; // 牌面未写 other 且本牌自带 DISCORD 标签，含自身
  case 21:return others.filter(c=>c.type==='crown').length;
 }return 0;
}
function scoreCollection(ids,faceupIds,ctx){
 const faceup=faceupIds.map(id=>TREASURES[id]);
 const details=faceup.map(c=>({id:c.id,base:c.base,bonus:treasureBonus(c,faceup,ctx),total:c.base+treasureBonus(c,faceup,ctx)}));
 const facedown=ids.length-faceupIds.length;
 return{details,facedown,treasureScore:details.reduce((s,d)=>s+d.total,0)+facedown};
}
function optimalFaceup(ids,ctx){
 let best={ids:[],score:-1};
 const n=ids.length;
 for(let mask=0;mask<(1<<n);mask++){const sel=ids.filter((_,i)=>mask>>i&1);if(sel.length>4)continue;const s=scoreCollection(ids,sel,ctx).treasureScore;if(s>best.score)best={ids:sel,score:s}}
 return best;
}
function scoreCtx(room,idx){const ex=room.players[idx].explorer;return{monsters:ex.achievements.monsters,chests:ex.achievements.chests,traps:ex.achievements.traps,firstExit:room.firstExit===idx,allKnown:ex.known.every(Boolean)}}
function finishScoring(room){
 room.phase='finished';
 const scores=room.players.map((p,idx)=>{
  const ex=p.explorer,ctx=scoreCtx(room,idx),sel=p.scoreChoice||[];
  const tc=scoreCollection(ex.collection,sel,ctx);
  const monsterScore=(ex.achievements.monsters>=2?2:0)+(ex.achievements.monsters>=3?4:0);
  const exitScore=ex.exitOrder===1?4:ex.exitOrder===2?2:0;
  return{treasure:tc,monsterScore,exitScore,total:tc.treasureScore+monsterScore+exitScore,collection:[...ex.collection],faceup:sel};
 });
 let winner=scores[0].total===scores[1].total?room.firstExit:(scores[0].total>scores[1].total?0:1);
 room.results={players:scores,winner};
 log(room,`计分完成：${room.players[0].name} ${scores[0].total} 分，${room.players[1].name} ${scores[1].total} 分，${room.players[winner].name} 获胜${scores[0].total===scores[1].total?'（平局，先离开者胜）':''}`);
}
function view(room,idx){
 const me=room.players[idx],op=room.players[1-idx];
 const pubPlayer=(p,i)=>({name:p.name,submitted:p.submitted,connected:[...room.clients].some(c=>c.idx===i),
   explorer:p.explorer?{pos:p.explorer.pos,started:p.explorer.started,cubes:p.explorer.cubes,achievements:p.explorer.achievements,collectionCount:p.explorer.collection.length,exited:p.explorer.exited,exitOrder:p.explorer.exitOrder,knownCount:p.explorer.known.filter(Boolean).length}:null});
 return{
  code:room.code,phase:room.phase,me:idx,current:room.current,turn:room.turn,firstBuilder:room.firstBuilder,chooser:room.chooser,finalTurnPlayer:room.finalTurnPlayer,firstExit:room.firstExit,
  players:room.players.map(pubPlayer),
  myDraft:me.draft,myLair:me.lair,draftIssues:room.phase==='building'?validateLair(me.draft):[],
  opponentLair:room.phase==='finished'&&op?op.lair:null,
  myKnown:me.explorer?me.explorer.known:null,myCollection:me.explorer?me.explorer.collection:[],
  display:room.display,deckCount:room.deck.length,deckTopBase:room.deck.length?TREASURES[room.deck[0]].base:null,discardCount:room.discard.length,
  pending:room.pending,pendingRequest:room.pendingRequest,
  optimal:room.phase==='scoring'?optimalFaceup(me.explorer.collection,scoreCtx(room,idx)):null,
  myScoreChoice:me.scoreChoice,
  results:room.phase==='finished'?room.results:null,
  log:room.log.filter(l=>l.privateTo===null||l.privateTo===idx).map(({text,t})=>({text,t})),
  treasures:TREASURES,version:room.version
 };
}
function requireTurn(room,idx){if(room.phase!=='playing')err('当前不是探索阶段');if(room.current!==idx)err('还没轮到你')}
function adjacentTarget(room,idx,cell){
 const ex=room.players[idx].explorer,lair=room.players[1-idx].lair;
 if(!Number.isInteger(cell)||cell<0||cell>35)err('目标格无效');
 const[r1,c1]=rc(ex.pos),[r2,c2]=rc(cell);
 if(Math.abs(r1-r2)+Math.abs(c1-c2)!==1)err('只能移动到相邻格');
 if(wallBetween(lair,ex.pos,cell))err('中间有墙，不能通过');
}
function inHazard(room,idx){const ex=room.players[idx].explorer;if(ex.pos===null)return null;const f=room.players[1-idx].lair.features[ex.pos];return(f==='monster'||f==='trap')?f:null}
function handleAction(room,idx,type,p={}){
 const me=room.players[idx],op=room.players[1-idx],ex=me.explorer;
 // requests (no snapshot)
 if(type==='requestUndo'||type==='requestRestart'){
   if(room.pendingRequest)err('已有待确认的请求');
   if(type==='requestUndo'&&!room.history.length)err('没有可撤销的动作');
   room.pendingRequest={type:type==='requestUndo'?'undo':'restart',from:idx};
   log(room,`${me.name} 请求${type==='requestUndo'?'撤销上一个动作':'重开一局'}，等待对方确认`);return;
 }
 if(type==='respondRequest'){
   const req=room.pendingRequest;if(!req)err('没有待确认的请求');if(req.from===idx)err('不能确认自己的请求');
   room.pendingRequest=null;
   if(!p.accept){log(room,`${me.name} 拒绝了${req.type==='undo'?'撤销':'重开'}请求`);return}
   if(req.type==='restart'){const names=room.players.map(x=>x.name);resetGame(room);log(room,`双方确认重开：${names.join(' 与 ')} 开始新的一局，请重新建造地牢`);return}
   const snap=room.history.pop();const history=room.history,clients=room.clients;
   Object.assign(room,snap);room.history=history;room.clients=clients;room.pendingRequest=null;
   log(room,`双方确认撤销，已回滚到上一个动作之前`);return;
 }
 if(type==='saveDraft'){
   if(room.phase!=='building')err('当前不能修改地牢');
   if(me.submitted)err('地牢已提交');
   me.draft={features:p.features,walls:p.walls};return{issues:validateLair(me.draft)};
 }
 if(type==='validateDraft')return{issues:validateLair({features:p.features,walls:p.walls})};
 // all below are snapshotted mutating actions
 snapshot(room);
 try{
 if(type==='submitLair'){
   if(room.phase!=='building')err('当前不是建造阶段');if(!op)err('等待第二位玩家加入');if(me.submitted)err('已提交');
   const issues=validateLair(me.draft);if(issues.length)err('地牢不合法：'+issues.join('；'));
   me.lair={features:[...me.draft.features],walls:[...me.draft.walls],monsterTargets:{}};
   me.lair.features.forEach((f,i)=>{if(f==='monster')me.lair.monsterTargets[i]=6});
   me.submitted=true;log(room,`${me.name} 已提交地牢`);
   if(room.firstBuilder===null)room.firstBuilder=idx;
   if(op.submitted){room.phase='chooseFirst';room.chooser=room.firstBuilder;log(room,`双方地牢建造完成，先完成建造的 ${room.players[room.chooser].name} 选择谁先探索`)}
   return;
 }
 if(type==='chooseFirst'){
   if(room.phase!=='chooseFirst'||room.chooser!==idx)err('当前不能选择先手');
   const first=p.first===1-idx?1-idx:idx;room.phase='playing';log(room,`${me.name} 选择由 ${room.players[first].name} 先探索`);startTurn(room,first);return;
 }
 if(type==='submitScore'){
   if(room.phase!=='scoring')err('当前不是计分阶段');
   const sel=p.faceup;if(!Array.isArray(sel)||sel.length>4||new Set(sel).size!==sel.length||sel.some(id=>!ex.collection.includes(id)))err('请选择至多 4 张自己收藏中的宝藏正面计分');
   me.scoreChoice=[...sel];log(room,`${me.name} 已提交计分选择`);
   if(op.scoreChoice)finishScoring(room);return;
 }
 requireTurn(room,idx);
 const pend=room.pending;
 if(pend&&pend.player!==idx)err('等待对方完成当前结算');
 if(type==='resolvePenalty'){
   if(!pend||pend.kind!=='penalty')err('当前没有疲劳惩罚需要结算');
   const ids=p.cubeIds;if(!Array.isArray(ids)||new Set(ids).size!==ids.length)err('请选择要疲劳的方块');
   const cubes=ex.cubes,byId=id=>cubes.find(c=>c.id===id);
   if(ids.some(id=>!byId(id)||byId(id).zone==='fatigued'))err('不能疲劳已疲劳的方块');
   const eligible=cubes.filter(c=>c.zone!=='fatigued'&&(pend.spec.eligible==='any'||c.zone==='fresh'||c.zone==='conserved'));
   const needPrimary=Math.min(pend.spec.count,eligible.length);
   const chosenPrimary=ids.filter(id=>eligible.some(c=>c.id===id)).length;
   const totalNeeded=Math.min(pend.spec.count,cubes.filter(c=>c.zone!=='fatigued').length);
   if(ids.length!==totalNeeded||chosenPrimary<needPrimary)err(pend.spec.eligible==='fresh'?`必须先疲劳 ${needPrimary} 个新鲜方块（保留方块算新鲜），不足部分再任选方块补足，共选 ${totalNeeded} 个`:`必须选择 ${totalNeeded} 个方块疲劳`);
   ids.forEach(id=>byId(id).zone='fatigued');room.pending=null;
   log(room,`${me.name} 疲劳了 ${ids.length} 个方块`);return;
 }
 if(type==='resolveCheck'){
   if(!pend||pend.kind!=='check')err('当前没有检定需要结算');
   const ids=p.cubeIds||[];spendSteps(exOwner(me),ids);
   const rolls=ids.map(()=>room.diceQueue.length?room.diceQueue.shift():[1,2,2,3,3,4][Math.floor(rng(room)*6)]);
   const total=rolls.reduce((s,x)=>s+x,0),lair=op.lair,cell=pend.cell;
   const target=pend.hazard==='monster'?lair.monsterTargets[cell]:5;
   room.pending=null;
   if(total>=target){
     clearFeature(room,idx,cell);
     if(pend.hazard==='monster'){ex.achievements.monsters++;log(room,`${me.name} 检定 ${rolls.join('+')||0}=${total} ≥ ${target}，击败饥饿史莱姆！（已击败 ${ex.achievements.monsters} 只）`)}
     else{ex.achievements.traps++;log(room,`${me.name} 检定 ${rolls.join('+')||0}=${total} ≥ ${target}，成功拆除油腻陷坑！（已拆除 ${ex.achievements.traps} 个）`)}
   }else{
     if(pend.hazard==='monster'){lair.monsterTargets[cell]=target-total;const k=ex.known[cell];if(k)k.monsterTarget=target-total;
       log(room,`${me.name} 检定 ${rolls.join('+')||0}=${total} < ${target}，战斗失败，史莱姆目标值降为 ${target-total}`)}
     else{clearFeature(room,idx,cell);log(room,`${me.name} 检定 ${rolls.join('+')||0}=${total} < ${target}，拆除失败，陷阱被移除（不获得标记）`)}
     strike(room,idx,cell,pend.hazard);
   }
   return{rolls,total,target};
 }
 if(type==='chooseDisplay'){
   if(!pend||pend.kind!=='chestDisplay')err('当前不需要从展示区选宝藏');
   const pos=room.display.indexOf(p.treasureId);if(pos<0)err('展示区没有这张宝藏');
   room.display.splice(pos,1);ex.collection.push(p.treasureId);
   log(room,`${me.name} 从展示区拿走「${TREASURES[p.treasureId].zh}」`);
   const refill=drawTreasure(room);if(refill!==null)room.display.push(refill);
   room.pending=null;return;
 }
 if(type==='openChest'||type==='declineChest'){
   const cell=pend&&pend.kind==='chest'?pend.cell:ex.pos;
   if(op.lair.features[cell]!=='chest'||ex.pos!==cell)err('你不在宝箱格上');
   if(type==='declineChest'){room.pending=null;log(room,`${me.name} 暂不开启宝箱 ${coord(cell)}`);return}
   room.pending=null;clearFeature(room,idx,cell);ex.achievements.chests++;
   const drawn=drawTreasure(room);if(drawn!==null){ex.collection.push(drawn);log(room,`你抽到暗牌宝藏「${TREASURES[drawn].zh}」`,idx)}
   log(room,`${me.name} 开启宝箱 ${coord(cell)}（已开 ${ex.achievements.chests} 个），先抽 1 张暗牌，再从展示区选 1 张`);
   room.pending={kind:'chestDisplay',player:idx,cell};return;
 }
 if(type==='peerEnter'||type==='peerDecline'){
   if(!pend||pend.kind!=='peerMove')err('当前没有 Peer 进入选择');
   if(type==='peerDecline'){if(pend.mustEnter)err('用 Peer 离开危险格时必须进入探明格');room.pending=null;log(room,`${me.name} 探明 ${coord(pend.cell)} 后决定不进入`);return}
   const cell=pend.cell;room.pending=null;log(room,`${me.name} 免费进入探明的 ${coord(cell)}`);resolveEntry(room,idx,cell,true,'peer');return;
 }
 if(pend&&pend.kind!=='hustle')err('请先完成当前结算');
 if(type==='stopHustle'){if(!pend||pend.kind!=='hustle')err('当前不在疾行中');room.pending=null;log(room,`${me.name} 停止疾行`);return}
 if(type==='endTurn'){log(room,`${me.name} 结束回合`);endTurn(room,idx);return}
 if(type==='conserve'){
   const ids=p.cubeIds||[];if(ids.length>3||new Set(ids).size!==ids.length)err('至多保留 3 个新鲜方块');
   const conservedCount=ex.cubes.filter(c=>c.zone==='conserved').length;
   if(conservedCount+ids.length>3)err('保留槽只有 3 个');
   for(const id of ids){const c=ex.cubes.find(x=>x.id===id);if(!c||c.zone!=='fresh')err('只能保留新鲜方块')}
   ids.forEach(id=>ex.cubes.find(c=>c.id===id).zone='conserved');
   log(room,`${me.name} 保留了 ${ids.length} 个方块并结束回合`);endTurn(room,idx);return;
 }
 if(type==='declareExit'){
   if(pend)err('请先完成当前移动结算');
   if(op.lair.features[ex.pos]!=='exit')err('你不在出口格上');
   if(!exitEligible(ex))err('尚未满足离开条件（3宝箱 / 3怪物 / 2宝箱+2怪物）');
   ex.exited=true;ex.exitOrder=room.firstExit===null?1:2;
   log(room,`${me.name} 宣告离开地牢！（第 ${ex.exitOrder} 个离开）`);
   if(room.firstExit===null){room.firstExit=idx;room.finalTurnPlayer=1-idx;log(room,`${op.name} 获得最后一个完整回合`)}
   endTurn(room,idx);return;
 }
 if(type==='fight'){
   const f=inHazard(room,idx);if(!f)err('你不在危险格上');
   if(pend)err('请先完成当前结算');
   room.pending={kind:'check',player:idx,cell:ex.pos,hazard:f,mandatory:false};
   log(room,`${me.name} 决定${f==='monster'?'战斗':'拆除陷阱'}`);return;
 }
 // movement actions; being in hazard restricts to leaving moves (all below move out or peer)
 if(type==='creep'){
   if(pend)err('疾行中请继续移动或停止疾行');
   adjacentTarget(room,idx,p.cell);payCost(me,p.cubeIds,{any:1});
   const wasKnown=!!ex.known[p.cell];log(room,`${me.name} 潜行（Creep）到 ${coord(p.cell)}`);resolveEntry(room,idx,p.cell,wasKnown,'creep');return;
 }
 if(type==='hustleStart'){
   if(pend)err('请先完成当前结算');
   payCost(me,p.cubeIds,{any:2,attr:'quickness'});
   room.pending={kind:'hustle',player:idx,movesLeft:3};log(room,`${me.name} 开始疾行（Hustle），至多移动 3 格`);return;
 }
 if(type==='hustleMove'){
   if(!pend||pend.kind!=='hustle')err('当前不在疾行中');
   adjacentTarget(room,idx,p.cell);
   const wasKnown=!!ex.known[p.cell],movesLeft=pend.movesLeft-1;room.pending=null;
   log(room,`${me.name} 疾行到 ${coord(p.cell)}`);
   const f=resolveEntry(room,idx,p.cell,wasKnown,'hustle');
   if(!room.pending){if(f){log(room,'进入非空格，疾行结束')}else if(movesLeft>0)room.pending={kind:'hustle',player:idx,movesLeft};else log(room,'疾行移动用完')}
   return;
 }
 if(type==='backtrack'){
   if(pend)err('请先完成当前结算');
   const dest=p.cell;if(!Number.isInteger(dest)||!ex.known[dest])err('回溯目标必须是已知格');
   if(dest===ex.pos)err('已经在该格');
   // BFS through known empty spaces; destination may be non-empty known
   const lair=op.lair,seen=new Set([ex.pos]);let q=[ex.pos],ok=false;
   while(q.length){const i=q.shift();for(const{j}of neighbors(lair,i)){if(!ex.known[j]||seen.has(j))continue;if(j===dest){ok=true;q=[];break}if(lair.features[j])continue;seen.add(j);q.push(j)}}
   if(!ok)err('没有一条穿过已知空格到达目标的回溯路径（非空格会打断）');
   payCost(me,p.cubeIds,{any:99,attr:'quickness'});
   log(room,`${me.name} 回溯（Backtrack）到 ${coord(dest)}`);resolveEntry(room,idx,dest,true,'backtrack');return;
 }
 if(type==='peer'){
   if(pend)err('请先完成当前结算');
   adjacentTarget(room,idx,p.cell);
   if(ex.known[p.cell])err('该格已经探明');
   const mustEnter=!!inHazard(room,idx);
   payCost(me,p.cubeIds,{any:2,attr:'perception'});
   const k=reveal(room,idx,p.cell);
   log(room,`${me.name} 探查（Peer）${coord(p.cell)}：${k.feature?featureZh(k.feature):'空格'}，墙：${k.walls.map((w,d)=>w?DIRS[d][2]:null).filter(Boolean).join('')||'无'}`);
   if(mustEnter){log(room,`${me.name} 用 Peer 离开危险格，必须进入 ${coord(p.cell)}`);resolveEntry(room,idx,p.cell,true,'peer')}
   else room.pending={kind:'peerMove',player:idx,cell:p.cell,mustEnter:false};
   return;
 }
 err('未知动作 '+type);
 }catch(e){ // rollback snapshot on failure
   const snap=room.history.pop();const history=room.history,clients=room.clients;Object.assign(room,snap);room.history=history;room.clients=clients;throw e;
 }
}
function exOwner(me){return me}
function featureZh(f){return{start:'起点',exit:'出口',chest:'宝箱',monster:'怪物（饥饿史莱姆）',trap:'陷阱（油腻陷坑）'}[f]||f}
function sendJson(res,status,obj){const body=JSON.stringify(obj);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(body)}
function readBody(req){return new Promise((resolve,reject)=>{let data='';req.on('data',c=>{data+=c;if(data.length>65536)reject(new Error('请求过大'))});req.on('end',()=>{try{resolve(data?JSON.parse(data):{})}catch{reject(new Error('JSON 格式错误'))}})})}
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'http://x');
  if(req.method==='POST'&&url.pathname==='/api/create'){const b=await readBody(req);const name=String(b.name||'玩家1').slice(0,16);const room=makeRoom(name,b);return sendJson(res,200,{code:room.code,token:room.players[0].token,state:view(room,0)})}
  if(req.method==='POST'&&url.pathname==='/api/join'){const b=await readBody(req);const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return sendJson(res,404,{error:'房间不存在'});
    if(room.players.length>=2)return sendJson(res,400,{error:'房间已满（2 人）'});
    const name=String(b.name||'玩家2').slice(0,16);room.players.push(newPlayer(name,crypto.randomBytes(18).toString('hex')));room.players[1].explorer=newExplorer();
    log(room,`${name} 加入房间，双方开始建造地牢`);broadcast(room);return sendJson(res,200,{code:room.code,token:room.players[1].token,state:view(room,1)})}
  if(req.method==='POST'&&url.pathname==='/api/state'){const b=await readBody(req);const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return sendJson(res,404,{error:'房间不存在'});
    const idx=room.players.findIndex(p=>p.token===b.token);if(idx<0)return sendJson(res,403,{error:'令牌无效'});return sendJson(res,200,{state:view(room,idx)})}
  if(req.method==='POST'&&url.pathname==='/api/action'){const b=await readBody(req);const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return sendJson(res,404,{error:'房间不存在'});
    const idx=room.players.findIndex(p=>p.token===b.token);if(idx<0)return sendJson(res,403,{error:'令牌无效'});
    const result=handleAction(room,idx,b.type,b.payload||{});broadcast(room);return sendJson(res,200,{state:view(room,idx),result:result||null})}
  if(TEST&&req.method==='POST'&&url.pathname==='/api/test/setup'){const b=await readBody(req);const room=rooms.get(String(b.code||'').toUpperCase());if(!room)return sendJson(res,404,{error:'房间不存在'});
    const p=room.players[b.player];if(b.achievements)Object.assign(p.explorer.achievements,b.achievements);
    if(b.collection)p.explorer.collection=[...b.collection];
    if(b.pos!==undefined){p.explorer.pos=b.pos;reveal(room,b.player,b.pos)}
    if(b.knownAll)for(let i=0;i<36;i++)reveal(room,b.player,i);
    if(b.diceQueue)room.diceQueue=[...b.diceQueue];
    if(b.deck)room.deck=[...b.deck];if(b.display)room.display=[...b.display];if(b.discard)room.discard=[...b.discard];
    if(b.cubeZones)p.explorer.cubes.forEach(c=>{if(b.cubeZones[c.id])c.zone=b.cubeZones[c.id]});
    if(b.current!==undefined)room.current=b.current;
    broadcast(room);return sendJson(res,200,{ok:true})}
  if(req.method==='GET'&&url.pathname==='/api/events'){
    const room=rooms.get(String(url.searchParams.get('code')||'').toUpperCase());const idx=room?room.players.findIndex(p=>p.token===url.searchParams.get('token')):-1;
    if(!room||idx<0){res.writeHead(403);return res.end()}
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store',Connection:'keep-alive'});
    const client={res,idx};room.clients.add(client);
    res.write(`event: state\ndata: ${JSON.stringify(view(room,idx))}\n\n`);broadcast(room);
    const hb=setInterval(()=>{try{res.write(': ping\n\n')}catch{}},25000);
    req.on('close',()=>{clearInterval(hb);room.clients.delete(client);broadcast(room)});return;
  }
  if(req.method==='GET'){
    let file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    const full=path.normalize(path.join(PUBLIC,file));
    if(!full.startsWith(PUBLIC)||!fs.existsSync(full)||fs.statSync(full).isDirectory()){res.writeHead(404,{'Content-Type':'text/plain; charset=utf-8'});return res.end('404')}
    res.writeHead(200,{'Content-Type':MIME[path.extname(full)]||'application/octet-stream','Cache-Control':file.startsWith('assets/')?'public, max-age=86400':'no-cache'});
    return fs.createReadStream(full).pipe(res);
  }
  res.writeHead(405);res.end();
 }catch(e){sendJson(res,e.status||400,{error:e.message||'请求失败'})}
});
if(require.main===module)server.listen(PORT,()=>console.log(`Lairs server listening on ${PORT}`));
module.exports={server,validateLair,scoreCollection,optimalFaceup,TREASURES,rooms};
