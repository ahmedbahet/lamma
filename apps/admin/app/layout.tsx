import '@fontsource-variable/cairo';
import '@fontsource-variable/inter';
import '@lamma/design-tokens/theme.css';
import './staff.css';
export const dynamic = 'force-dynamic';
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar-EG" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
