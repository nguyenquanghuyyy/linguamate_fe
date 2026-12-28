'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Mic, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '@/components/providers/auth-provider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function HomePage() {
  const { user, loading } = useAuth();

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50/70 via-background to-background">
      {/* Header */}
      <header className="border-b bg-card/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 font-bold text-primary">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-sm text-primary-foreground">
              LM
            </span>
            <span className="text-lg tracking-tight">LinguaMate</span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            {!loading && user ? (
              <Link href="/dashboard">
                <Button size="sm">
                  Vào trang học
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/login">
                  <Button variant="ghost" size="sm">
                    Đăng nhập
                  </Button>
                </Link>
                <Link href="/register">
                  <Button size="sm">Đăng ký</Button>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="secondary" className="mb-4 px-3 py-1">
            Tiếng Anh Mỹ (en-US) dành cho người Việt
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
            Luyện phát âm tiếng Anh chính xác cùng{' '}
            <span className="text-primary">LinguaMate</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Chấm điểm từng âm và từ bằng Azure AI Speech, nhận giải thích lỗi dễ
            hiểu bằng tiếng Việt từ Google Gemini và theo dõi tiến bộ mỗi ngày.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {!loading && user ? (
              <Link href="/dashboard">
                <Button size="lg" className="w-full sm:w-auto">
                  Mở bảng điều khiển
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            ) : (
              <>
                <Link href="/register" className="w-full sm:w-auto">
                  <Button size="lg" className="w-full">
                    Bắt đầu miễn phí
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full">
                    Tôi đã có tài khoản
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Highlights */}
        <div className="mt-16 grid gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <Mic className="mb-2 h-8 w-8 text-primary" />
              <CardTitle>Chấm phát âm chuẩn xác</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Điểm số Accuracy, Fluency, Completeness và lỗi từng từ/âm được đánh
              giá trực tiếp bởi Azure AI Speech theo chuẩn tiếng Anh Mỹ (en-US).
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <Sparkles className="mb-2 h-8 w-8 text-primary" />
              <CardTitle>Giải thích lỗi bằng tiếng Việt</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Google Gemini diễn giải kết quả đánh giá thành hướng dẫn luyện sửa
              dễ hiểu, phù hợp với người mới học tiếng Anh tại Việt Nam.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <ShieldCheck className="mb-2 h-8 w-8 text-primary" />
              <CardTitle>An toàn & Riêng tư</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Tài khoản bảo vệ bằng Argon2id và JWT. Bản ghi âm chỉ dùng để đánh
              giá và không lưu trữ lâu dài, lịch sử học tập tách biệt theo từng
              tài khoản.
            </CardContent>
          </Card>
        </div>

        <div className="mt-12 rounded-xl border bg-card p-6 text-center text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-2 font-medium text-foreground">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Phiên bản Giai đoạn 1:
          </span>{' '}
          Hệ thống tài khoản, quản lý hồ sơ, bảo mật phiên và kết nối cơ sở dữ
          liệu đã sẵn sàng hoạt động.
        </div>
      </main>
    </div>
  );
}
