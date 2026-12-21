import { performance } from 'node:perf_hooks';
import {setInterval,clearInterval} from 'node:timers';
import { channel } from 'node:diagnostics_channel';
import { randomBytes } from 'node:crypto';
import { basename } from 'node:path';

const services = new Set(['admin','web','api','realtime','game-runtime','worker','media-worker','auth-gateway','scheduler']);
const domains = new Map(Object.entries({
  auth:'authentication', rooms:'games', matches:'games', chats:'messaging',
  'social-rooms':'rooms', calls:'rooms', media:'media', stories:'stories', dating:'dating',
  economy:'economy', payments:'payments', moderation:'moderation',
}));
const attr = (key, stringValue) => ({key, value:{stringValue}});
const id = size => randomBytes(size).toString('hex');
const nano = ms => String(BigInt(ms) * 1000000n);

export function observe(service, config = process.env) {
  const endpoint = config.OTEL_EXPORTER_OTLP_ENDPOINT;
  const dsn = config.SENTRY_DSN ? new URL(config.SENTRY_DSN) : null;
  if (!endpoint && !dsn) return;
  if (!services.has(service)) throw Error('Unknown service');
  const resource = { attributes: [attr('service.name',service),attr('service.instance.id',id(8))] };
  const scope = { name:'lamma.http' };
  const started = nano(Date.now());
  const totals = new Map();
  const boundaries = [25,50,100,200,300,500,1000,2500,5000];
  const pending = [];
  let nextReport = 0;
  let busy = false;
  const post = (url,body,type='application/json') => fetch(url,{
    method:'POST',redirect:'error',headers:{'content-type':type},body,signal:AbortSignal.timeout(3000),
  }).then(async response => {
    await response.body?.cancel();
    if (!response.ok) throw Error('Telemetry rejected');
  }).catch(() => { /* Telemetry never blocks user requests. */ });

  function report() {
    if (!dsn || Date.now() < nextReport) return;
    nextReport = Date.now()+10000;
    const event_id = id(16);
    const event = {event_id,platform:'node',level:'error',message:'HTTP server failure',tags:{service}};
    const target = new URL('/api/'+dsn.pathname.split('/').pop()+'/envelope/',dsn.origin);
    target.searchParams.set('sentry_key',dsn.username);
    target.searchParams.set('sentry_version','7');
    void post(target,[{event_id},{type:'event'},event].map(v=>JSON.stringify(v)).join('\n')+'\n','application/x-sentry-envelope');
  }
  function record({request,response}) {
    const start = Date.now();
    const mark = performance.now();
    // Read only a fixed category. Never serialize URLs, headers, query strings or payloads.
    const domain = domains.get(/^\/api\/v1\/([a-z-]+)(?:[/?]|$)/.exec(request.url)?.[1]) ?? 'platform';
    response.once('finish',()=>{
      const status = String(Math.floor(response.statusCode/100))+'xx';
      if(status==='5xx') report();
      if (!endpoint) return;
      const attributes = [attr('domain',domain),attr('status',status)];
      const key = domain+status;
      const point = totals.get(key) ?? {attributes,startTimeUnixNano:started,count:0,sum:0,explicitBounds:boundaries,bucketCounts:Array(boundaries.length+1).fill(0)};
      const ms = performance.now()-mark;
      point.count++;
      point.sum+=ms;
      const bucket=boundaries.findIndex(b=>ms<=b);
      point.bucketCounts[bucket<0?boundaries.length:bucket]++;
      totals.set(key,point);
      if (pending.length<512) pending.push({
        traceId:id(16),spanId:id(8),kind:2,name:'HTTP '+domain,attributes,
        startTimeUnixNano:nano(start),endTimeUnixNano:nano(Date.now()),status:{code:status==='5xx'?2:0},
      });
    });
  }
  const requests=channel('http.server.request.start');
  requests.subscribe(record);
  async function flush(){
    if (!endpoint || busy) return;
    busy=true;
    try {
      const timeUnixNano=nano(Date.now());
      const memory=process.memoryUsage();
      const metrics = [
        {name:'lamma_http_duration_ms',histogram:{aggregationTemporality:2,dataPoints:[...totals.values()].map(p=>({...p,timeUnixNano}))}},
        {name:'lamma_process_rss_bytes',gauge:{dataPoints:[{timeUnixNano,asInt:String(memory.rss)}]}},
        {name:'lamma_process_cpu_seconds',sum:{aggregationTemporality:2,isMonotonic:true,dataPoints:[{startTimeUnixNano:started,timeUnixNano,asDouble:process.cpuUsage().user/1e6}]}},
      ];
      const sends=[post(endpoint+'/v1/metrics',JSON.stringify({resourceMetrics:[{resource,scopeMetrics:[{scope,metrics}]}]}))];
      if(pending.length) sends.push(post(endpoint+'/v1/traces',JSON.stringify({resourceSpans:[{resource,scopeSpans:[{scope,spans:pending.splice(0)}]}]})));
      await Promise.all(sends);
    } finally {busy=false;}
  }
  const timer=setInterval(flush,10000);
  timer.unref();
  return {flush,close(){requests.unsubscribe(record);clearInterval(timer);}};
}
if (services.has(basename(process.cwd()))) observe(basename(process.cwd()));
