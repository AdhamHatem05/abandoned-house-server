// Abandoned House online server - Cloudflare Workers + Durable Objects edition.
// Same protocol as the Node server: connect, send {type:'create'} or {type:'join',code},
// then {type:'state'|'start'|'event'} messages are relayed to the other players in the room.

export class Lobby {
  constructor(state, env) {
    this.state = state;
    this.rooms = new Map();
  }

  code() {
    return Math.random().toString(36).slice(2, 7).toUpperCase();
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    server.accept();

    const rooms = this.rooms;
    const code = () => this.code();
    const send = (ws, o) => { try { ws.send(JSON.stringify(o)); } catch (e) {} };
    const roomState = (rm) => ({
      type: 'room',
      code: rm.code,
      hostId: rm.hostId,
      players: [...rm.players.values()].map((p) => ({ id: p.id, name: p.name })),
    });
    const broadcast = (rm, o, except) => {
      for (const p of rm.players.values()) if (p.ws !== except) send(p.ws, o);
    };

    let me = null;
    let rm = null;

    server.addEventListener('message', (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }

      if (m.type === 'create' || m.type === 'join') {
        let c = m.type === 'create' ? code() : String(m.code || '').toUpperCase();
        if (m.type === 'create') {
          while (rooms.has(c)) c = code();
          rooms.set(c, { code: c, hostId: null, players: new Map() });
        }
        rm = rooms.get(c);
        if (!rm) return send(server, { type: 'error', message: 'الغرفة مش موجودة' });
        if (rm.players.size >= 4) return send(server, { type: 'error', message: 'الغرفة مليانة' });
        me = { id: Math.random().toString(36).slice(2, 9), name: String(m.name || 'لاعب').slice(0, 20), ws: server };
        rm.players.set(me.id, me);
        if (!rm.hostId) rm.hostId = me.id;
        send(server, { type: 'joined', id: me.id, host: rm.hostId === me.id, code: c });
        broadcast(rm, roomState(rm));
      } else if (rm && me) {
        if (m.type === 'state' || m.type === 'start' || m.type === 'event') {
          broadcast(rm, { ...m, from: me.id, name: me.name }, server);
        }
      }
    });

    server.addEventListener('close', () => {
      if (!rm || !me) return;
      rm.players.delete(me.id);
      if (rm.hostId === me.id) rm.hostId = rm.players.keys().next().value || null;
      if (!rm.players.size) rooms.delete(rm.code);
      else broadcast(rm, roomState(rm));
    });

    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  async fetch(request, env) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Abandoned House online server OK', {
        headers: { 'content-type': 'text/plain' },
      });
    }
    const id = env.LOBBY.idFromName('main');
    return env.LOBBY.get(id).fetch(request);
  },
};
