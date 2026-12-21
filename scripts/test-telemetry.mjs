import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {observe} from '../packages/observability/telemetry.mjs';
const received=[];
const receiver=createServer(async(req,res)=>{
  if(req.url.startsWith('/api/v1/')){
    res.writeHead(503).end();
    return;
  }
  let text='';
  for await(const data of req) text+=data;
  received.push(text);
  res.end();
}).listen(0,'127.0.0.1');
await once(receiver,'listening');
const base='http://127.0.0.1:'+receiver.address().port;
try {
  for(const service of ['api','admin','web','worker','scheduler','media-worker','realtime','game-runtime','auth-gateway']){
    received.length=0;
    const monitor=observe(service,{OTEL_EXPORTER_OTLP_ENDPOINT:base,SENTRY_DSN:base.replace('://','://synthetic@')+'/1'});
    try {
      await fetch(base+'/api/v1/chats/private-marker?code=private-marker',{method:'POST',body:'private-marker',headers:{cookie:'private-marker'}});
      await monitor.flush();
      for(let i=0;i<40 && received.length<3;i++) await new Promise(r=>setTimeout(r,25));
      assert.equal(received.length,3);
      assert.doesNotMatch(received.join(''),/private-marker/);
      const payloads=received.map(body=>JSON.parse(body.split('\n')[0]));
      assert.ok(payloads.some(p=>p.event_id));
      assert.ok(payloads.some(p=>p.resourceMetrics?.[0].scopeMetrics[0].metrics[0].histogram.dataPoints[0].count===1));
      assert.ok(payloads.some(p=>p.resourceSpans?.[0].scopeSpans[0].spans[0].name==='HTTP messaging'));
    } finally {monitor.close();}
  }
  console.log('Nine service identities passed OTLP and Sentry envelope redaction checks');
} finally { receiver.close(); }
