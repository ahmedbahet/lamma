import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
const names = ["web","admin","api","realtime","game-runtime","worker","media-worker","scheduler","auth-gateway"];
const root = mkdtempSync(join(tmpdir(),'lamma-compose-'));
try {
  for(const stage of ['production','staging']){
    for (const name of [...names,'migrate']) writeFileSync(join(root,name+'.env'),'SYNTHETIC=true\n');
    const args = ['compose','--env-file',join(root,'web.env'),'-f','compose.production.yaml'];
    if(stage==='staging')args.push('-f','compose.staging.yaml');
    const rendered=JSON.parse(execFileSync('docker',[...args,'--profile','release','config','--format','json'],{
      encoding:'utf8',env:{...process.env,CONFIG_ROOT:root,LAMMA_IMAGE:'lamma:synthetic',EDGE_PORT:'8443',WEB_HOST:stage+'.invalid',ADMIN_HOST:'staff.'+stage+'.invalid'}}));
    assert.equal(rendered.name,'lamma-'+stage);
    assert.deepEqual(rendered.services.migrate.profiles,['release']);
    assert.deepEqual(rendered.services.migrate.command, [
      'sh', '-ec',
      './packages/database/node_modules/.bin/prisma migrate deploy --config packages/database/prisma.config.ts && exec node --import tsx scripts/protect-phones.ts',
    ]);
    for(const name of names){
      const s=rendered.services[name];
      assert.equal(s.environment.WEB_URL, 'https://' + stage + '.invalid');
      assert.equal(s.environment.REALTIME_URL, s.environment.WEB_URL);
      assert.equal(s.environment.VERIFICATION_PROVIDER,'disabled');
      assert.equal(s.environment.PAYMENTS_ENABLED,'false');
      assert.ok(!s.ports && s.healthcheck);
    }
    assert.equal(rendered.services.api.deploy.replicas,stage==='staging'?1:2);
    const ports=rendered.services.edge.ports;
    assert.equal(ports.length,1);
    assert.equal(ports[0].host_ip,'127.0.0.1');
    assert.equal(ports[0].published,stage==='staging'?'9443':'8443');
    console.log(stage+' configuration validated');
  }
} finally {rmSync(root,{recursive:true,force:true});}
