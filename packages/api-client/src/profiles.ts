import {
  galleryIntent,
  galleryView,
  profileView,
  profilePatch,
  apiError,
  assetStatus,
  uploadTicket,
  startUpload,
  deliveryLink,
  directReportInput,
  directReportDone,
  profileReportInput,
  type ProfilePatch,
  type GalleryIntent,
  type MediaVariant,
  type DirectReportInput,
  type ProfileReportInput,
} from '@lamma/validation';
import { authRequest } from './auth';
export async function call<T>(
  path: string,
  schema: { parse: (x: unknown) => T },
  body?: object,
  method = 'POST',
) {
  const csrf = body ? (await authRequest('bootstrap', {})).csrf : null;
  const response = await fetch('/api/v1/' + path, {
    method: body ? method : 'GET',
    cache: 'no-store',
    headers: csrf ? { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf } : {},
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok) throw Error(apiError.parse(result).error.code);
  return schema.parse(result.data);
}
export const profiles = {
  get: (username?: string) => call('profiles/' + encodeURIComponent(username ?? 'me'), profileView),
  patch: (data: ProfilePatch) =>
    call('profiles/me', profileView, profilePatch.parse(data), 'PATCH'),
  photos: (username: string) => call('gallery/' + encodeURIComponent(username), galleryView),
  reportProfile: (username: string, input: ProfileReportInput) =>
    call('profiles/' + encodeURIComponent(username) + '/report', directReportDone, profileReportInput.parse(input)),
  reportPhoto: (username: string, photoId: string, input: DirectReportInput) =>
    call('gallery/' + encodeURIComponent(username) + '/' + encodeURIComponent(photoId) + '/report', directReportDone, directReportInput.parse(input)),
  manage: (data: GalleryIntent) => call('gallery', galleryView, galleryIntent.parse(data)),
  link: (id: string, variant: MediaVariant) =>
    call('media/links/' + id + '?variant=' + variant, deliveryLink),
  start: (bytes: number, chat?: { chatId: string; video?: true; voice?: true }) =>
    call(
      'media/uploads',
      uploadTicket,
      startUpload.parse({ bytes, idempotencyKey: crypto.randomUUID(), ...chat }),
    ),
  complete: (id: string) => call('media/uploads/' + id + '/complete', assetStatus, {}),
  status: (id: string) => call('media/uploads/' + id, assetStatus),
};
