export const mediaLimits = {
  uploadGrantSeconds: 300,
  photo: 15 * 1024 * 1024,
  video: 50 * 1024 * 1024,
  voice: 12 * 1024 * 1024,
  voiceSeconds: 180,
  storyVideo: 30 * 1024 * 1024,
  storySeconds: 30,
} as const;
