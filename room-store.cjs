const {createClient}=require('redis');

const ROOM_TTL_SECONDS=600;
function serializeRoom(room){
  return JSON.stringify({
    ...room,
    players:room.players.map(player=>player?{
      ...player,board:player.board?[...player.board]:null,shots:[...player.shots]
    }:null),
    rematch:[...room.rematch],
    pending:room.pending?{id:room.pending.id,acks:[...room.pending.acks]}:null
  });
}
function deserializeRoom(raw){
  if(!raw)return null;
  const room=JSON.parse(raw);
  room.players=room.players.map(player=>player?{
    ...player,board:player.board?new Map(player.board):null,shots:new Set(player.shots)
  }:null);
  room.rematch=new Set(room.rematch);
  if(room.pending)room.pending.acks=new Set(room.pending.acks);
  return room;
}
class MemoryRoomStore{
  constructor({ttlSeconds=ROOM_TTL_SECONDS}={}){
    this.entries=new Map();this.listeners=new Set();this.ttlSeconds=ttlSeconds;
    this.ready=Promise.resolve();this.kind='memory';
  }
  subscribe(listener){this.listeners.add(listener);return ()=>this.listeners.delete(listener);}
  notify(code){for(const listener of this.listeners)queueMicrotask(()=>listener(code));}
  read(code){
    const entry=this.entries.get(code);
    if(!entry)return null;
    if(entry.expires<=Date.now()){this.entries.delete(code);return null;}
    return entry.raw;
  }
  async create(room){
    if(this.read(room.code))return false;
    room.revision=1;
    this.entries.set(room.code,{raw:serializeRoom(room),expires:Date.now()+this.ttlSeconds*1000});
    this.notify(room.code);return true;
  }
  async get(code){return deserializeRoom(this.read(code));}
  async update(code,mutate){
    const room=deserializeRoom(this.read(code));
    if(!room)throw Error('Room not found. Create a new room.');
    if(mutate(room)===false)return room;
    room.revision++;
    this.entries.set(code,{raw:serializeRoom(room),expires:Date.now()+this.ttlSeconds*1000});
    this.notify(code);return room;
  }
  async close(){this.listeners.clear();}
}

// Comparing the full stored value makes each game action an atomic transaction.
// Commit and notification happen together, with no cross-instance write gap.
const COMMIT_ROOM=`
if redis.call('GET',KEYS[1]) ~= ARGV[1] then return 0 end
redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3])
redis.call('PUBLISH',ARGV[4],ARGV[5])
return 1
`;
const CREATE_ROOM=`
if redis.call('EXISTS',KEYS[1]) == 1 then return 0 end
redis.call('SET',KEYS[1],ARGV[1],'EX',ARGV[2])
redis.call('PUBLISH',ARGV[3],ARGV[4])
return 1
`;
class RedisRoomStore{
  constructor({url,prefix='battleship',ttlSeconds=ROOM_TTL_SECONDS,startupTimeoutMs=10000}){
    if(!url)throw Error('REDIS_URL is required for shared room storage.');
    this.kind='redis';this.prefix=prefix;this.ttlSeconds=ttlSeconds;
    this.channel=prefix+':room-updates';this.listeners=new Set();this.closed=false;
    const socket={connectTimeout:3000,reconnectStrategy:retries=>Math.min(100*2**Math.min(retries,5),2000)};
    this.client=createClient({url,socket,disableOfflineQueue:true});
    this.subscriber=this.client.duplicate();
    // Never log connection URLs, credentials, or private room contents.
    const reportConnectionError=error=>{
      const text=String(error.message||'');
      const reason=/WRONGPASS|AUTH|password/i.test(text)?'authentication':/TLS|certificate|SSL/i.test(text)?'TLS':/timeout|timed out/i.test(text)?'timeout':/ECONNREFUSED|ENOTFOUND|ECONNRESET/.exec(text)?.[0]||'connection';
      console.error('Redis connection failure:',reason);
    };
    this.client.on('error',reportConnectionError);
    this.subscriber.on('error',reportConnectionError);
    let subscribed=false;
    this.subscriber.on('ready',()=>{if(subscribed)this.notify(null);});
    this.connect=()=>this.connectionPromise||(this.connectionPromise=this.start());
    this.start=async()=>{
      let timeout;
      try{
        await Promise.race([
          Promise.all([this.client.connect(),this.subscriber.connect()]),
          new Promise((resolve,reject)=>{timeout=setTimeout(()=>reject(Error('Redis startup timed out')),startupTimeoutMs);})
        ]);
        await this.subscriber.subscribe(this.channel,code=>this.notify(code));
        subscribed=true;
      }catch{
        if(this.client.isOpen)this.client.destroy();
        if(this.subscriber.isOpen)this.subscriber.destroy();
        throw Error('Cannot connect to shared room storage. Check REDIS_URL.');
      }finally{clearTimeout(timeout);}
    };
    Object.defineProperty(this,'ready',{get:()=>this.connect()});
  }
  key(code){return this.prefix+':room:'+code;}
  subscribe(listener){this.listeners.add(listener);return ()=>this.listeners.delete(listener);}
  notify(code){for(const listener of this.listeners)listener(code);}
  async create(room){
    await this.ready;
    room.revision=1;
    const result=await this.client.eval(CREATE_ROOM,{
      keys:[this.key(room.code)],
      arguments:[serializeRoom(room),String(this.ttlSeconds),this.channel,room.code]
    });
    return result===1;
  }
  async get(code){
    await this.ready;
    return deserializeRoom(await this.client.get(this.key(code)));
  }
  async update(code,mutate){
    await this.ready;
    for(let attempt=0;attempt<30;attempt++){
      const raw=await this.client.get(this.key(code));
      const room=deserializeRoom(raw);
      if(!room)throw Error('Room not found. Create a new room.');
      if(mutate(room)===false)return room;
      room.revision++;
      const result=await this.client.eval(COMMIT_ROOM,{
        keys:[this.key(code)],
        arguments:[raw,serializeRoom(room),String(this.ttlSeconds),this.channel,code]
      });
      if(result===1)return room;
      await new Promise(resolve=>setTimeout(resolve,Math.min(2+attempt*2,40)));
    }
    throw Error('Room is busy. Please try again.');
  }
  async close(){
    if(this.closed)return;
    this.closed=true;this.listeners.clear();
    for(const client of [this.subscriber,this.client])if(client.isOpen)client.destroy();
  }
}
function createRoomStore({redisUrl=process.env.REDIS_URL,prefix=process.env.REDIS_PREFIX||'battleship',requireRedis=process.env.NODE_ENV==='production',ttlSeconds}={}){
  if(redisUrl)return new RedisRoomStore({url:redisUrl,prefix,ttlSeconds});
  if(requireRedis)throw Error('Set REDIS_URL for production multiplayer. In-memory rooms are local development only.');
  return new MemoryRoomStore({ttlSeconds});
}
module.exports={MemoryRoomStore,RedisRoomStore,createRoomStore,serializeRoom,deserializeRoom};
