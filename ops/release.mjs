import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export function plan(stage, action, revision) {
  if(!['staging','production'].includes(stage) || !['promote','rollback'].includes(action) ||
    !/^[a-f0-9]{40}$/.test(revision)) throw Error('Expected environment, operation and full Git SHA');
  const files=['compose','--env-file','/dev/null','-f','compose.production.yaml'];
  if(stage==='staging') files.push('-f','compose.staging.yaml');
  return [
    [...files,'config','--quiet'],
    ...(action==='promote'?[[...files,'--profile','release','run','--rm','--no-deps','migrate']]:[]),
    [...files,'up','--no-build','--pull','never','-d','--wait','--wait-timeout','240'],
  ];
}
export function release(argv,env=process.env) {
  const [stage,action,revision,mode]=argv;
  const commands=plan(stage,action,revision);
  if(mode==='--plan') return commands;
  if(mode!=='--apply' || env.LAMMA_APPROVED_STAGE!==stage || env.SCHEMA_COMPATIBLE!=='confirmed' ||
     !env.CONFIG_ROOT?.endsWith('/'+stage) || !env.CONFIG_ROOT.startsWith('/'))
    throw Error('Require isolated runner configuration and compatible schema approval');
  const expected=readFileSync(resolve(env.CONFIG_ROOT,'images',revision),'utf8').trim();
  if(!/^sha256:[a-f0-9]{64}$/.test(expected)) throw Error('Missing approved image digest');
  const image=JSON.parse(execFileSync('docker',['image','inspect',expected],{encoding:'utf8'}))[0];
  if(image.Id!==expected || image.Config.Labels['org.opencontainers.image.revision']!==revision)
    throw Error('Image does not match revision');
  for(const args of commands) execFileSync('docker',args,{stdio:'inherit',env:{...env,LAMMA_IMAGE:expected}});
  return commands;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const commands=release(process.argv.slice(2));
  if(process.argv[5]==='--plan') for(const args of commands) console.log('docker',...args);
}
