const http=require('http');const {WebSocketServer}=require('ws');
const rooms=new Map();const code=()=>Math.random().toString(36).slice(2,7).toUpperCase();
const server=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/plain'});r.end('Abandoned House online server OK')});
const wss=new WebSocketServer({server});
function send(ws,o){if(ws.readyState===1)ws.send(JSON.stringify(o))}
function roomState(rm){return {type:'room',code:rm.code,hostId:rm.hostId,players:[...rm.players.values()].map(p=>({id:p.id,name:p.name}))}}
function broadcast(rm,o,except){for(const p of rm.players.values())if(p.ws!==except)send(p.ws,o)}
wss.on('connection',ws=>{let me=null,rm=null;
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
  if(m.type==='create'||m.type==='join'){
   let c=m.type==='create'?code():(m.code||'').toUpperCase();
   if(m.type==='create'){while(rooms.has(c))c=code();rooms.set(c,{code:c,hostId:null,players:new Map()})}
   rm=rooms.get(c);if(!rm)return send(ws,{type:'error',message:'الغرفة مش موجودة'});
   if(rm.players.size>=4)return send(ws,{type:'error',message:'الغرفة مليانة'});
   me={id:Math.random().toString(36).slice(2,9),name:(m.name||'لاعب').slice(0,20),ws};
   rm.players.set(me.id,me);if(!rm.hostId)rm.hostId=me.id;
   send(ws,{type:'joined',id:me.id,host:rm.hostId===me.id,code:c});
   broadcast(rm,roomState(rm));
  }else if(rm&&me){
   if(m.type==='state'||m.type==='start'||m.type==='event')broadcast(rm,{...m,from:me.id,name:me.name},ws);
  }});
 ws.on('close',()=>{if(!rm||!me)return;rm.players.delete(me.id);
  if(rm.hostId===me.id)rm.hostId=rm.players.keys().next().value||null;
  if(!rm.players.size)rooms.delete(rm.code);else broadcast(rm,roomState(rm));});
});
server.listen(process.env.PORT||8080,()=>console.log('listening',process.env.PORT||8080));
