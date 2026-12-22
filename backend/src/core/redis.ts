import {randomUUID} from 'node:crypto';
import {createClient} from 'redis';
import type {Store,Options as LimitOptions} from 'express-rate-limit';
import type {CacheStore} from './cache.ts';
import {LocalRealtimeBus,type RealtimeBus} from './realtime.ts';
import {ApiError} from './errors.ts';
import {logger} from '../logger.ts';

const channel='pitchmate:v21:updates';
const namespace='pitchmate:v21:';
const incrementScript="local n=redis.call('INCR',KEYS[1]); if n==1 or redis.call('PTTL',KEYS[1])<0 then redis.call('PEXPIRE',KEYS[1],ARGV[1]); end; return {n,redis.call('PTTL',KEYS[1])}";
const makeClient=(url:string)=>createClient({url,disableOfflineQueue:true,socket:{connectTimeout:3000,reconnectStrategy:retries=>retries>=8?new Error('Redis reconnect limit'):Math.min(250*2**retries,3000)}});
type Client=ReturnType<typeof makeClient>;
class RedisCache implements CacheStore {
 private client:Client;
 constructor(client:Client){this.client=client}
 get(key:string){return this.client.get(namespace+'cache:'+key)}
 async set(key:string,value:string,ttlMs:number){if(ttlMs<=0){await this.del(key);return}await this.client.set(namespace+'cache:'+key,value,{expiration:{type:'PX',value:Math.ceil(ttlMs)}})}
 async del(key:string){await this.client.del(namespace+'cache:'+key)}
}
class RedisLimitStore implements Store {
 localKeys=false;
 prefix:string;
 private windowMs=60000;
 private client:Client;
 constructor(client:Client,scope:string){this.client=client;this.prefix=namespace+'limit:'+scope+':'}
 init(options:LimitOptions){this.windowMs=options.windowMs}
 async increment(key:string){
  try{
   const result=await this.client.eval(incrementScript,{keys:[this.prefix+key],arguments:[String(this.windowMs)]}) as [number,number];
   return {totalHits:result[0],resetTime:new Date(Date.now()+Math.max(0,result[1]))};
  }catch{throw new ApiError(503,'Rate limiting unavailable. Retry shortly.')}
 }
 async decrement(key:string){await this.client.eval("if tonumber(redis.call('GET',KEYS[1]) or '0')>0 then redis.call('DECR',KEYS[1]); end",{keys:[this.prefix+key],arguments:[]})}
 async resetKey(key:string){await this.client.del(this.prefix+key)}
}
export async function connectRedis(url:string){
 const command=makeClient(url);
 const subscriber=command.duplicate();
 command.on('error',()=>logger.warn('redis_command_unavailable'));
 subscriber.on('error',()=>logger.warn('redis_subscriber_unavailable'));
 const origin=randomUUID(),local=new LocalRealtimeBus();
 try{
  await command.connect();await subscriber.connect();
  await subscriber.subscribe(channel,message=>{
   try{const value=JSON.parse(message);if(value.origin!==origin&&typeof value.topic==='string'&&typeof value.event==='string'&&value.data&&typeof value.data==='object')local.publish(value.topic,value.event,value.data)}
   catch{logger.warn('redis_message_invalid')}
  });
 }catch(error){if(command.isOpen)command.destroy();if(subscriber.isOpen)subscriber.destroy();throw error}
 const realtimeBus:RealtimeBus={
  subscribe:local.subscribe.bind(local),
  stats:local.stats.bind(local),
  closeAll:local.closeAll.bind(local),
  publish(topic,event,data){
   const count=local.publish(topic,event,data);
   void command.publish(channel,JSON.stringify({origin,topic,event,data})).catch(()=>logger.warn('redis_publish_failed'));
   return count;
  }
 };
 return {cache:new RedisCache(command),realtimeBus,limitStore:new RedisLimitStore(command,'global'),inviteLimitStore:new RedisLimitStore(command,'invite'),
  async ready(){if(!command.isReady||!subscriber.isReady)throw new Error('Redis unavailable');await command.ping()},
  close(){local.closeAll();if(subscriber.isOpen)subscriber.destroy();if(command.isOpen)command.destroy()}
 };
}
