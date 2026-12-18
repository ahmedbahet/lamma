import { fixture } from './profile-fixture';

export async function datingFixture(region = 'giza') {
  const f = await fixture();
  async function participant(
    gender: 'woman' | 'man',
    interests: string[] = [],
    games: string[] = [],
  ) {
    const account = await f.account();
    await f.db.user.update({
      where: { id: account.id },
      data: {
        ageAssurance: { create: { provider: 'mock', passedAt: new Date() } },
        datingEnrollment: { create: { optedInAt: new Date(), safetyVersion: 1 } },
        datingProfile: {
          create: {
            gender,
            region,
            language: 'ar-EG',
            interests,
            games,
            preferences: {
              create: {
                minAge: 18,
                maxAge: 90,
                genders: [gender === 'woman' ? 'man' : 'woman'],
                regions: [region],
                discoverable: true,
              },
            },
          },
        },
      },
    });
    return account;
  }
  return { ...f, participant };
}
