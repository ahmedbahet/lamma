import assert from 'node:assert/strict';
import {release} from './release.mjs';
const sha='a'.repeat(40);
for(const stage of ['staging','production']){
  const promote=release([stage,'promote',sha,'--plan']);
  const rollback=release([stage,'rollback',sha,'--plan']);
  assert.equal(promote.filter(args=>args.includes('migrate')).length,1);
  assert.equal(promote.length,3);
  assert.deepEqual(promote[0].slice(-2),['config','--quiet']);
  assert.deepEqual(promote[1].slice(-6),['--profile','release','run','--rm','--no-deps','migrate']);
  assert.ok(promote[2].includes('up') && promote[2].includes('--wait'));
  assert.equal(rollback.length,2);
  assert.ok(rollback.every(args=>!args.includes('migrate') && !args.includes('down')));
  assert.equal(rollback[0].includes('compose.staging.yaml'),stage==='staging');
  assert.ok(rollback[1].includes('--wait'));
  assert.throws(()=>release([stage,'rollback','latest','--plan']));
  assert.throws(()=>release([stage,'promote',sha,'--apply'],{}));
}
console.log('Promotion and rollback plans passed');
