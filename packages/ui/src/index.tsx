'use client';
import * as Modal from '@radix-ui/react-dialog';
import type { ComponentProps, ReactNode } from 'react';
export function Button({ className = '', ...props }: ComponentProps<'button'>) {
  return <button type="button" className={'button ' + className} {...props} />;
}
export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input dir="auto" className={'input ' + className} {...props} />;
}
export function Card({ className = '', ...props }: ComponentProps<'section'>) {
  return <section className={'card ' + className} {...props} />;
}
type ModalProps = { trigger: ReactNode; title: string; close: string; children: ReactNode };
export function Dialog({
  trigger,
  title,
  children,
  close,
  sheet = false,
}: ModalProps & { sheet?: boolean }) {
  return (
    <Modal.Root>
      <Modal.Trigger asChild>{trigger}</Modal.Trigger>
      <Modal.Portal>
        <Modal.Overlay className="overlay" />
        <Modal.Content aria-describedby={undefined} className={sheet ? 'panel sheet' : 'panel'}>
          <Modal.Title>{title}</Modal.Title>
          {children}
          <Modal.Close className="button">{close}</Modal.Close>
        </Modal.Content>
      </Modal.Portal>
    </Modal.Root>
  );
}
export function Sheet(props: ModalProps) {
  return <Dialog {...props} sheet />;
}
type Content = { children: ReactNode };
export function Toast({ children }: Content) {
  return (
    <div className="toast" role="status">
      {children}
    </div>
  );
}
export function Skeleton({ label }: { label: string }) {
  return <div className="skeleton" role="status" aria-label={label} />;
}
export function EmptyState({ children }: Content) {
  return <div className="empty">{children}</div>;
}
export function ErrorState({
  children,
  retry,
  label,
}: Content & { retry: () => void; label: string }) {
  return (
    <div role="alert">
      {children}
      <Button onClick={retry}>{label}</Button>
    </div>
  );
}
export function OfflineBanner({ children }: Content) {
  return (
    <div className="offline" role="status">
      {children}
    </div>
  );
}
