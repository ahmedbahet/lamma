import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {channel} from 'node:diagnostics_channel';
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
      const business = channel('lamma.business');
      business.publish('private-marker');
      business.publish({ event: 'verification_accepted', token: 'private-marker' });
      business.publish('verification_accepted');
      business.publish('verification_accepted');
      business.publish('round_failure');
      business.publish('wallet_delta_match');
      business.publish('wallet_delta_mismatch');
      business.publish({ event: 'wallet_delta_mismatch', walletId: 'private-marker' });
      business.publish('reconnect_confirmed');
      business.publish('reconnect_unconfirmed');
      business.publish({ event: 'delivery_ack', amount: 3 });
      const timings = channel('lamma.duration');
      timings.publish({ name: 'private-marker', ms: 100 });
      timings.publish({ name: 'provider_delivery', ms: 2500 });
      const audio = channel('lamma.room_audio');
      audio.publish({ peakJitterMs: 20, lossBps: 100, rttMs: 50, participants: 2, identity: 'private-marker' });
      audio.publish({ participants: 1 });
      audio.publish({ participants: 113 });
      audio.publish({ participants: 0 });
      audio.publish({ peakJitterMs: 20, lossBps: 100, rttMs: 0 });
      audio.publish({ peakJitterMs: 20, lossBps: 100, rttMs: 10001 });
      audio.publish({ peakJitterMs: 0, lossBps: 0 });
      audio.publish({ peakJitterMs: 10001, lossBps: 0 });
      audio.publish({ peakJitterMs: 0, lossBps: 10001 });
      const samples = channel('lamma.gauge');
      samples.publish({ name: 'media_pending', value: 0 });
      samples.publish({ name: 'private-marker', value: 9 });
      for (const value of [NaN, Infinity, -1, 0.5, 2 ** 54, 'private-marker', null]) {
        business.publish({ event: 'delivery_ack', amount: value });
        audio.publish({ peakJitterMs: value, lossBps: 100 });
        audio.publish({ peakJitterMs: 20, lossBps: 100, rttMs: value });
        audio.publish({ participants: value });
        audio.publish({ peakJitterMs: 20, lossBps: value });
        samples.publish({ name: 'media_pending', value });
        timings.publish({ name: 'provider_delivery', ms: value });
      }
      await fetch(base+'/api/v1/dating/matches/private-marker/chat/report?token=private-marker',{method:'POST'});
      await fetch(base+'/api/v1/dating/rooms/private-marker/report',{method:'POST'});
      await fetch(base+'/api/v1/dating/enrollment');
      await monitor.flush();
      for(let i=0;i<40 && received.length<3;i++) await new Promise(r=>setTimeout(r,25));
      assert.equal(received.length,3);
      assert.doesNotMatch(received.join(''),/private-marker/);
      const payloads=received.map(body=>JSON.parse(body.split('\n')[0]));
      assert.ok(payloads.some(p=>p.event_id));
      assert.ok(payloads.some(p=>p.resourceMetrics?.[0].scopeMetrics[0].metrics[0].histogram.dataPoints[0].count===1));
      const metrics = payloads.find(p => p.resourceMetrics).resourceMetrics[0].scopeMetrics[0].metrics;
      const events = metrics.find(m => m.name === 'lamma_business_events').sum;
      assert.equal(events.isMonotonic, true);
      assert.deepEqual(events.dataPoints.map(p => [p.attributes[0].value.stringValue,p.asInt]),
        [['verification_accepted','2'],['round_failure','1'],
          ['wallet_delta_match','1'],['wallet_delta_mismatch','1'],
          ['reconnect_confirmed','1'],['reconnect_unconfirmed','1'],['delivery_ack','3']]);
      assert.equal(metrics.find(m => m.name === 'lamma_media_pending').gauge.dataPoints[0].asInt, '0');
      for (const [name, sum] of [['lamma_room_audio_peak_jitter_ms', 20], ['lamma_room_audio_loss_bps', 100]]) {
        const metric = metrics.find(m => m.name === name);
        if (service !== 'api') { assert.equal(metric, undefined); continue; }
        const [point] = metric.histogram.dataPoints;
        assert.equal(point.attributes, undefined);
        assert.equal(point.count, 2);
        assert.equal(point.sum, sum);
        assert.equal(point.bucketCounts[0], 1);
        assert.equal(point.bucketCounts[point.explicitBounds.indexOf(sum)], 1);
      }
      const mos = metrics.find(m => m.name === 'lamma_room_audio_estimated_mos');
      const participants = metrics.find(m => m.name === 'lamma_room_visible_participants');
      if (service === 'api') {
        const [estimate] = mos.histogram.dataPoints;
        assert.equal(estimate.count, 1);
        assert.equal(estimate.attributes, undefined);
        assert.equal(estimate.sum.toFixed(6), '4.292446');
        const [count] = participants.histogram.dataPoints;
        assert.equal(count.attributes, undefined);
        assert.equal(count.sum, 3);
        assert.equal(count.count, 2);
      } else {
        assert.equal(mos, undefined);
        assert.equal(participants, undefined);
      }
      const [duration] = metrics.find(m => m.name === 'lamma_business_duration_ms').histogram.dataPoints;
      assert.equal(duration.count, 1);
      assert.equal(duration.sum, 2500);
      assert.equal(duration.bucketCounts[duration.explicitBounds.indexOf(2500)], 1);
      const operations = metrics[0].histogram.dataPoints
        .filter(p => p.attributes.some(a => a.key === 'domain' && a.value.stringValue === 'dating'))
        .map(p => [
        p.attributes.find(a => a.key === 'operation').value.stringValue, p.count,
      ]);
      assert.deepEqual(operations,[['safety_report',2],['eligibility',1]]);
      assert.ok(payloads.some(p=>p.resourceSpans?.[0].scopeSpans[0].spans[0].name==='HTTP messaging'));
    } finally {monitor.close();}
  }
  console.log('Nine service identities passed OTLP and Sentry envelope redaction checks');
} finally { receiver.close(); }
