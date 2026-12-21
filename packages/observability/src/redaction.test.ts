import { it,expect } from 'vitest';
import {log} from './index';
it('drops message, dating, challenge and credential fields even when nested',()=>{
  const entries:string[]=[];
  const marker='private-marker';
  log('job_failed',{attempt:2, phone:marker, verificationCode:marker, token:marker, message:marker, dating:{target:marker}},s=>entries.push(s));
  log('job_failed',{eventId:marker,attempt:marker},s=>entries.push(s));
  expect(entries.map(s=>JSON.parse(s))).toEqual([{code:'job_failed',attempt:2},{code:'job_failed'}]);
});
