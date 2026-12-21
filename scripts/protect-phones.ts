import { database } from '../packages/database/src';
import { phoneKeys, protectPhone } from '../apps/api/src/auth/phone';

// Drain writers first. Each update rechecks the original value and can be resumed.
phoneKeys();
const db = database();
try {
  for (;;) {
    const rows = await db.authIdentity.findMany({
      where: {kind:'phone', phoneCipher:null}, take:250, select:{id:true,value:true},
    });
    if (!rows.length) break;
    for(const {id,value} of rows)
      await db.authIdentity.update({where:{id,value,phoneCipher:null},data:protectPhone(value)});
  }
  for (;;) {
    const rows = await db.verificationChallenge.findMany({
      where: {purpose:{notIn:['email','email_change']},phoneCipher:null}, take:250,
      select:{id:true,sessionId:true,purpose:true,target:true},
    });
    if(!rows.length) break;
    for(const {id,sessionId,purpose,target} of rows){
      const p=protectPhone(target,sessionId+':'+purpose);
      await db.verificationChallenge.update({where:{id,target,phoneCipher:null},data:{target:p.value,phoneCipher:p.phoneCipher}});
    }
  }
} catch {
  console.error('Phone backfill failed. Keep writers drained and check key and schema configuration.');
  process.exitCode=1;
} finally {await db.$disconnect();}
