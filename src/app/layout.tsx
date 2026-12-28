import type { Metadata } from 'next';
import { AuthProvider } from '@/components/providers/auth-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'LinguaMate – AI Language Learning Companion',
  description:
    'Nền tảng luyện phát âm tiếng Anh Mỹ (en-US) cùng Azure AI Speech và giải thích tiếng Việt bởi Google Gemini dành cho người Việt.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="vi">
      <body className="min-h-screen font-sans">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
