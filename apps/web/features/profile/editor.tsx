'use client';
import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { profiles, uploadHeaders } from '@lamma/api-client';
import type { GalleryView, GalleryIntent } from '@lamma/validation';
import { Button, Card, Input, Toast, EmptyState, ErrorState } from '@lamma/ui';
import { Options, Photo, useText } from './page';
type Row = GalleryView[number];
type Details = { caption: string; audience: NonNullable<Row['audience']> };
async function put(url: string, file: Blob, progress: (n: number) => void) {
  const headers = await uploadHeaders(url);
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.timeout = 90000;
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) progress(Math.floor((100 * e.loaded) / e.total));
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(Error('UPLOAD'));
    xhr.onerror = xhr.ontimeout = () => reject(Error('UPLOAD'));
    xhr.send(file);
  });
}
function Metadata({
  row,
  save,
  busy,
}: {
  row?: Row;
  save: (data: Details) => void;
  busy: boolean;
}) {
  const t = useText();
  const { register, handleSubmit } = useForm<Details>({
    defaultValues: { caption: row?.caption ?? '', audience: row?.audience ?? 'PRIVATE' },
  });
  return (
    <form onSubmit={handleSubmit(save)}>
      <label>
        {t('p.caption')}
        <Input maxLength={240} {...register('caption')} />
      </label>
      <label>
        {t('p.visibility')}
        <select {...register('audience')}>
          <Options />
        </select>
      </label>
      <Button type="submit" disabled={busy}>
        {t(row ? 'p.save' : 'p.upload')}
      </Button>
    </form>
  );
}
function Upload({
  target,
  done,
  cancel,
}: {
  target: Row | 'primary' | 'gallery';
  done: (rows: GalleryView) => void;
  cancel: () => void;
}) {
  const t = useText(),
    canvas = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<ImageBitmap>(),
    [rotation, rotate] = useState(0),
    [crop, zoom] = useState(100),
    [progress, setProgress] = useState(0),
    [bad, setBad] = useState(false);
  const [raw, setRaw] = useState<File>();
  useEffect(() => () => image?.close(), [image]);
  useEffect(() => {
    if (!image || !canvas.current) return;
    const c = canvas.current,
      ctx = c.getContext('2d')!;
    const scale = Math.min(1, 2000 / Math.max(image.width, image.height)),
      w = image.width * scale,
      h = image.height * scale;
    c.width = Math.max(1, ((rotation % 2 ? h : w) * 100) / crop);
    c.height = Math.max(1, ((rotation % 2 ? w : h) * 100) / crop);
    ctx.translate(c.width / 2, c.height / 2);
    ctx.rotate((rotation * Math.PI) / 2);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
  }, [image, rotation, crop]);
  const upload = useMutation({
    mutationFn: async (data: Details) => {
      setProgress(0);
      const file =
        raw ??
        (await new Promise<Blob>((resolve, reject) =>
          canvas.current!.toBlob(
            (b) => (b ? resolve(b) : reject(Error('INVALID_INPUT'))),
            'image/webp',
            0.92,
          ),
        ));
      const ticket = await profiles.start(file.size);
      await put(ticket.url, file, setProgress);
      setProgress(100);
      let state = await profiles.complete(ticket.id);
      for (let i = 0; i < 60 && ['UPLOADED', 'PROCESSING'].includes(state.state); i++) {
        await new Promise((r) => setTimeout(r, 1000));
        state = await profiles.status(ticket.id);
      }
      if (state.state !== 'READY') throw Error(state.state);
      return profiles.manage(
        typeof target === 'string'
          ? { action: 'add', primary: target === 'primary', assetId: ticket.id, ...data }
          : { action: 'replace', previous: target.assetId, assetId: ticket.id, ...data },
      );
    },
    onSuccess: done,
  });
  return (
    <Card>
      <label>
        {t('p.choose')}
        <input
          type="file"
          disabled={upload.isPending}
          accept="image/png,image/jpeg,image/webp,image/heic,.heic"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            setBad(false);
            setImage(undefined);
            setRaw(undefined);
            rotate(0);
            zoom(100);
            upload.reset();
            if (!file) return;
            if (file.size > 15728640) {
              setBad(true);
              return;
            }
            try {
              const decoded = await createImageBitmap(file);
              if (decoded.width * decoded.height > 32000000) {
                decoded.close();
                throw Error();
              }
              setImage(decoded);
            } catch {
              if (file.name.toLowerCase().endsWith('.heic')) setRaw(file);
              else setBad(true);
            }
          }}
        />
      </label>
      {bad && <p role="alert">{t('p.invalid')}</p>}
      {image && (
        <>
          <canvas ref={canvas} aria-label={t('p.crop')} />
          <label>
            {t('p.crop')}
            <input
              type="range"
              min={100}
              max={300}
              value={crop}
              onChange={(e) => zoom(Number(e.target.value))}
            />
          </label>
          <Button onClick={() => rotate(rotation + 1)}>{t('p.rotate')}</Button>
        </>
      )}
      {(raw || image) && <Metadata busy={upload.isPending} save={(data) => upload.mutate(data)} />}
      {upload.isPending && (
        <div role="status">
          {t(progress === 100 ? 'p.processing' : 'p.upload')}
          <progress value={progress} max={100} />
        </div>
      )}
      {upload.error &&
        (upload.error.message === 'REVIEW_REQUIRED' ? (
          <p role="status">{t('p.review')}</p>
        ) : (
          <ErrorState label={t('retry')} retry={() => upload.mutate(upload.variables!)}>
            {t('error')}
          </ErrorState>
        ))}
      <Button disabled={upload.isPending} onClick={cancel}>
        {t('p.cancel')}
      </Button>
    </Card>
  );
}
export default function Editor({ photos, username }: { photos: GalleryView; username: string }) {
  const t = useText(),
    client = useQueryClient();
  const [target, select] = useState<Row | 'primary' | 'gallery'>(),
    [confirm, setConfirm] = useState<string>(),
    [saved, setSaved] = useState(false);
  const drag = useRef('');
  const ids = photos.filter((x) => x.slot).map((x) => x.assetId);
  function done(rows: GalleryView) {
    client.setQueryData(['profile', 'gallery', username], rows);
    select(undefined);
    setConfirm(undefined);
    setSaved(true);
  }
  const mutation = useMutation({ mutationFn: profiles.manage, onSuccess: done });
  function change(data: GalleryIntent) {
    if (!mutation.isPending) {
      setSaved(false);
      mutation.mutate(data);
    }
  }
  function move(id: string, to: number) {
    const from = ids.indexOf(id);
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    const order = [...ids];
    order.splice(from, 1);
    order.splice(to, 0, id);
    change({ action: 'order', ids: order });
  }
  if (target) return <Upload target={target} cancel={() => select(undefined)} done={done} />;
  return (
    <>
      <div className="choices">
        {!photos.some((r) => !r.slot) && (
          <Button onClick={() => select('primary')}>{t('p.avatar')}</Button>
        )}
        <Button disabled={ids.length >= 10} onClick={() => select('gallery')}>
          {t('p.add')}
        </Button>
        <span>{ids.length} / 10</span>
      </div>
      <p>{t('p.limit')}</p>
      {ids.length > 1 && <p>{t('p.drag')}</p>}
      {saved && <Toast>{t('p.saved')}</Toast>}
      {mutation.error && (
        <ErrorState label={t('retry')} retry={() => change(mutation.variables!)}>
          {t('error')}
        </ErrorState>
      )}
      {!photos.length && <EmptyState>{t('p.none')}</EmptyState>}
      <div className="editGrid">
        {photos.map((row) => {
          const { assetId, slot } = row,
            i = ids.indexOf(assetId);
          return (
            <Card
              key={assetId}
              draggable={slot !== 0}
              onDragStart={(e) => {
                drag.current = assetId;
                e.dataTransfer.setData('text/plain', assetId);
              }}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                move(drag.current, i);
                drag.current = '';
              }}
            >
              <h2>{slot || t('p.avatar')}</h2>
              <Photo row={row} />
              <Metadata
                row={row}
                busy={mutation.isPending}
                save={(data) => change({ action: 'edit', assetId, ...data })}
              />
              <div className="choices">
                {!!slot && (
                  <>
                    <Button disabled={i <= 0} onClick={() => move(assetId, i - 1)}>
                      {t('p.prev')}
                    </Button>
                    <Button disabled={i >= ids.length - 1} onClick={() => move(assetId, i + 1)}>
                      {t('p.next')}
                    </Button>
                  </>
                )}
                <Button onClick={() => select(row)}>{t('p.replace')}</Button>
                <Button
                  className="danger"
                  onClick={() =>
                    confirm === assetId
                      ? change({ action: 'delete', assetId })
                      : setConfirm(assetId)
                  }
                >
                  {t(confirm === assetId ? 'p.confirm' : 'p.remove')}
                </Button>
                {confirm === assetId && (
                  <Button onClick={() => setConfirm(undefined)}>{t('p.cancel')}</Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
