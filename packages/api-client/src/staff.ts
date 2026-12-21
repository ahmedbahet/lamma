export async function staffRequest<T>(
  path: string,
  schema: { parse: (data: unknown) => T },
  body: unknown = {},
) {
  const res = await fetch('/api/v1/admin/' + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-staff-request': '1' },
    body: JSON.stringify(body),
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (!res.ok) throw Error(String(res.status));
  return schema.parse((await res.json()).data);
}
