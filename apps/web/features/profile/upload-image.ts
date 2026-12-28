import { uploadHeaders, profiles } from '@lamma/api-client';

export async function uploadImage(
  file: Blob,
  chat?: { chatId: string; video?: true; voice?: true },
) {
  const ticket = await profiles.start(file.size, chat);
  const response = await fetch(ticket.url, {
    method: 'PUT',
    headers: await uploadHeaders(ticket.url),
    redirect: 'error',
    body: file,
  });
  if (!response.ok) throw Error('UPLOAD');
  let state = await profiles.complete(ticket.id);
  for (let i = 0; i < 60 && ['UPLOADED', 'PROCESSING'].includes(state.state); i++) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    state = await profiles.status(ticket.id);
  }
  if (state.state !== 'READY') throw Error(state.state);
  return ticket.id;
}
