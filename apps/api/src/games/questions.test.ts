import { expect, it } from 'vitest';
import { parseCSV } from './questions.repository';
import { questionImport } from '@lamma/validation';
const header = 'prompt,a,b,c,d,correct,category,difficulty,source\r\n';
it('validates quoted CSV and rejects review overrides', () => {
  const data = parseCSV(header + '"سؤال, ""١""",1,2,3,4,a,math,easy,original');
  expect(data[0]?.prompt).toBe('سؤال, "١"');
  expect(
    questionImport.safeParse({ locale: 'ar-EG', data: [{ ...data[0], status: 'approved' }] })
      .success,
  ).toBe(false);
  for (const body of ['"bad', 'x,a,a,c,d,a,c,d,e', 'x,a,b,c,d,f,c,d,e', 'x,a,b,c,d,a,c,d,e,f'])
    expect(() => parseCSV(header + body)).toThrow('INVALID_INPUT');
});
