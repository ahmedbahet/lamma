import {execFileSync} from 'node:child_process';
import {writeFileSync,readFileSync} from 'node:fs';
const {GITHUB_SHA,GITHUB_RUN_ID,CONFIG_ROOT,RELEASE_ID}=process.env;
if(!/^[a-f0-9]{40}$/.test(GITHUB_SHA)|| !/^\d+$/.test(GITHUB_RUN_ID) || !/^sha256:[a-f0-9]{64}$/.test(RELEASE_ID) ||
  !/^\/private\/config\/(staging|production)$/.test(CONFIG_ROOT)) throw Error('Invalid release inputs');
execFileSync('docker',['image','load','--input','/private/releases/'+GITHUB_RUN_ID+'.tar']);
const path=CONFIG_ROOT+'/images/'+GITHUB_SHA;
try {writeFileSync(path,RELEASE_ID,{flag:'wx'});}
catch (error) {if(error.code!=='EEXIST'||readFileSync(path,'utf8')!==RELEASE_ID)throw Error('Revision conflict');}
