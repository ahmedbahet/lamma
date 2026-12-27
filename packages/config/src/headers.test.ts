import { expect,it } from 'vitest';
import { pageHeaders } from './headers';
it('binds scripts to a fresh nonce without eval in production',()=>{
  const nonce = 'a'.repeat(32);
  const h = pageHeaders(nonce,true);
  const policy = h['Content-Security-Policy'];
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("nonce-"+nonce);
  expect(policy).not.toMatch(/script-src[^;]*unsafe/);
  expect(h['Strict-Transport-Security']).toBeTruthy();
});
