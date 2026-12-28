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
// Local development keeps direct presigned PUTs. Never send CSRF tokens to object storage.
export async function uploadHeaders(ticket: string): Promise<Record<string, string>> {
  const headers = { 'If-None-Match': '*' };
  if (location.protocol !== 'https:') return headers;
  const url = new URL(ticket);
  if (
    url.origin !== location.origin ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/api\/v1\/media\/uploads\/[a-f0-9-]{36}$/.test(url.pathname)
  )
    throw Error('UPLOAD');
  const { csrf } = await authRequest('bootstrap', {});
  return { ...headers, 'Content-Type': 'application/octet-stream', 'X-CSRF-Token': csrf };
}

export const profiles = {
  get: (username?: string) => call('profiles/' + encodeURIComponent(username ?? 'me'), profileView),
  patch: (data: ProfilePatch) =>
    call('profiles/me', profileView, profilePatch.parse(data), 'PATCH'),
  photos: (username: string) => call('gallery/' + encodeURIComponent(username), galleryView),
  reportProfile: (username: string, input: ProfileReportInput) =>
    call(
      'profiles/' + encodeURIComponent(username) + '/report',
      directReportDone,
      profileReportInput.parse(input),
    ),
  reportPhoto: (username: string, photoId: string, input: DirectReportInput) =>
    call(
      'gallery/' + encodeURIComponent(username) + '/' + encodeURIComponent(photoId) + '/report',
      directReportDone,
      directReportInput.parse(input),
    ),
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
