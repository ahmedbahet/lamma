import { expect, it } from 'vitest';
import { fixture } from './profile-fixture';
it('filters blocked and hidden people before scoring and only uses disclosed fields', async () => {
  const f = await fixture();
  try {
    const [a, b, hidden, blocked] = await Promise.all([
      f.account(),
      f.account(),
      f.account(),
      f.account(),
    ]);
    await a.request('profiles/me', 'PATCH', { interests: ['music'] });
    await b.request('profiles/me', 'PATCH', {
      interests: ['music'],
      fields: { interests: 'PUBLIC' },
    });
    await b.request('discover/preferences', 'POST', {
      language: 'ar',
      governorate: 'Cairo',
      games: ['xo'],
      disclosed: false,
    });
    await hidden.request('profiles/me', 'PATCH', {
      audience: 'PRIVATE',
      interests: ['music'],
      fields: { interests: 'PUBLIC' },
    });
    await blocked.request('profiles/me', 'PATCH', {
      interests: ['music'],
      fields: { interests: 'PUBLIC' },
    });
    await blocked.request(`friendships/blocks/${a.id}`, 'POST', {});
    const list = async (query: string) =>
      (await (await a.request('discover/users' + query)).json()).data.data as { userId: string }[];
    expect((await list('?interest=music')).map((v) => v.userId)).toContain(b.id);
    expect((await list('?interest=music')).map((v) => v.userId)).not.toContain(hidden.id);
    expect((await list('?interest=music')).map((v) => v.userId)).not.toContain(blocked.id);
    expect((await list('?language=ar')).map((v) => v.userId)).not.toContain(b.id);
    await b.request('discover/preferences', 'POST', {
      language: 'ar',
      governorate: 'Cairo',
      games: ['xo'],
      disclosed: true,
    });
    expect((await list('?language=ar&governorate=Cairo&game=xo')).map((v) => v.userId)).toContain(
      b.id,
    );
  } finally {
    await f.close();
  }
}, 30000);
