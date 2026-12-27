import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const script=['database.sh','drill.sh'].map(file=>readFileSync(new URL(file,import.meta.url),'utf8').replaceAll('\r','')).join('\n');
execFileSync('docker',['run','--rm','-i','--network','none','--tmpfs','/exercise:rw,size=512m,mode=1777','--user','postgres','--entrypoint','sh','postgres:17-alpine','-s','--','drill'],{
  input:script,stdio:['pipe','inherit','inherit'],timeout:240000
});
