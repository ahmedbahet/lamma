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
// The match result is a constant. Never use path segments as metric labels.
const operations = [
  ['GET', /^\/api\/v1\/dating\/enrollment$/, 'eligibility'],
  ['POST', /^\/api\/v1\/dating\/interactions$/, 'matching'],
  ['POST', /^\/api\/v1\/dating\/(?:matches\/[^/]+\/chat|rooms\/[^/]+)\/report$/, 'safety_report'],
  ['POST', /^\/api\/v1\/social-rooms\/[^/]+\/join$/, 'voice_join'],
  ['POST', /^\/api\/v1\/economy\/claims$/, 'reward_claim'],
  ['POST', /^\/api\/v1\/auth\/verification\/complete$/, 'verification'],
  ['POST', /^\/api\/v1\/webhooks\/whatsapp$/, 'provider_callback'],
];
const allowedEvents = new Set([
  'verification_accepted', 'verification_rejected', 'round_failure',
  'db_query', 'delivery_ack', 'recovery_gap', 'upload_accepted', 'upload_rejected',
  'wallet_delta_match', 'wallet_delta_mismatch',
  'payment_captured', 'refund_applied', 'mock_reconciled', 'mock_reconcile_failed',
  'reconnect_sent', 'reconnect_failed', 'reconnect_confirmed', 'reconnect_unconfirmed', 'reward_failure',
]);
const allowedGauges = new Set([
  'moderation_open_immediate', 'moderation_open_specialist', 'moderation_open_live',
  'moderation_open_standard', 'moderation_open_low', 'moderation_open_appeal',
  'active_matches', 'media_pending', 'story_expirations', 'story_purge_due',
]);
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
  const events = channel('lamma.business');
  const counts = new Map();
  const timings = channel('lamma.duration');
  const durations = new Map();
  const timeBounds = [100, 500, 1000, 2500, 5000, 10000, 30000, 60000, 300000, 900000, 3600000, 86400000, 604800000];
  function duration(message) {
    const { name, ms } = message ?? {};
    if (name !== 'provider_delivery' && name !== 'moderation_triage') return;
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > 365 * 86400000) return;
    const point = durations.get(name) ?? {
      attributes: [attr('operation', name)], startTimeUnixNano: started,
      count: 0, sum: 0, explicitBounds: timeBounds, bucketCounts: Array(timeBounds.length + 1).fill(0),
    };
    const index = timeBounds.findIndex(bound => ms <= bound);
    point.bucketCounts[index < 0 ? timeBounds.length : index]++;
    point.count++;
    point.sum += ms;
    durations.set(name, point);
  }
  const audio = channel('lamma.room_audio');
  const quality = new Map();
  function recordQuality(message) {
    const { peakJitterMs, lossBps } = message ?? {};
    if (!Number.isInteger(peakJitterMs) || peakJitterMs < 0 || peakJitterMs > 10000 ||
        !Number.isInteger(lossBps) || lossBps < 0 || lossBps > 10000) return;
    for (const [name, value, bounds] of [
      ['lamma_room_audio_peak_jitter_ms', peakJitterMs, [0, 5, 10, 20, 30, 50, 100, 200, 500, 1000, 10000]],
      ['lamma_room_audio_loss_bps', lossBps, [0, 10, 25, 50, 100, 200, 500, 1000, 2500, 5000, 10000]],
    ]) {
      const point = quality.get(name) ?? {
        startTimeUnixNano: started, explicitBounds: bounds,
        count: 0, sum: 0, bucketCounts: Array(bounds.length + 1).fill(0),
      };
      point.bucketCounts[bounds.findIndex(bound => value <= bound)]++;
      point.count++;
      point.sum += value;
      quality.set(name, point);
    }
  }
  const samples = channel('lamma.gauge');
  const gauges = new Map();
  function count(message) {
    const event = typeof message === 'string' ? message : message?.event;
    const amount = typeof message === 'string' ? 1 : message?.amount;
    if (!allowedEvents.has(event) || !Number.isSafeInteger(amount) || amount <= 0) return;
    const total = (counts.get(event) ?? 0) + amount;
    if (Number.isSafeInteger(total)) counts.set(event, total);
  }
  function sample(message) {
    const { name, value } = message ?? {};
    if (allowedGauges.has(name) && Number.isSafeInteger(value) && value >= 0)
      gauges.set(name, { value, at: Date.now() });
  }
  if (endpoint) {
    if (service === 'api') audio.subscribe(recordQuality);
    events.subscribe(count);
    samples.subscribe(sample);
    timings.subscribe(duration);
  }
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
    const path = request.url.split('?', 1)[0];
    const operation = operations.find(([method, pattern]) => request.method === method && pattern.test(path))?.[2] ?? 'other';
    response.once('finish',()=>{
      const status = String(Math.floor(response.statusCode/100))+'xx';
      if(status==='5xx') report();
      if (!endpoint) return;
      const attributes = [attr('domain',domain),attr('status',status),attr('operation',operation)];
      const key = domain+status+operation;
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
      for (const [name, point] of quality) {
        metrics.push({name, histogram: {aggregationTemporality: 2, dataPoints: [{...point, timeUnixNano}]}});
      }
      if (durations.size) metrics.push({
        name: 'lamma_business_duration_ms',
        histogram: {aggregationTemporality: 2, dataPoints: [...durations.values()].map(p => ({...p, timeUnixNano}))},
      });
      if (counts.size) metrics.push({
        name: 'lamma_business_events',
        sum: {
          aggregationTemporality: 2, isMonotonic: true,
          dataPoints: [...counts].map(([event, value]) => ({
            attributes: [attr('event', event)], startTimeUnixNano: started, timeUnixNano, asInt: String(value),
          })),
        },
      });
      // Let stalled workers' observations expire instead of replaying a stale backlog.
      for (const [name, {value, at}] of gauges) {
        if (Date.now() - at > 120000) continue;
        metrics.push({name: 'lamma_' + name, gauge: {dataPoints: [{timeUnixNano, asInt: String(value)}]}});
      }
      const sends=[post(endpoint+'/v1/metrics',JSON.stringify({resourceMetrics:[{resource,scopeMetrics:[{scope,metrics}]}]}))];
      if(pending.length) sends.push(post(endpoint+'/v1/traces',JSON.stringify({resourceSpans:[{resource,scopeSpans:[{scope,spans:pending.splice(0)}]}]})));
      await Promise.all(sends);
    } finally {busy=false;}
  }
  const timer=setInterval(flush,10000);
  timer.unref();
  return {flush,close(){requests.unsubscribe(record);audio.unsubscribe(recordQuality);events.unsubscribe(count);samples.unsubscribe(sample);timings.unsubscribe(duration);clearInterval(timer);}};
}
if (services.has(basename(process.cwd()))) observe(basename(process.cwd()));
