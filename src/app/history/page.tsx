'use client';

import { History } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function HistoryPlaceholderPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">
              Lịch sử luyện tập
            </h1>
            <p className="text-sm text-muted-foreground">
              Xem lại toàn bộ các lần luyện phát âm, điểm số Azure và giải thích
              từ Gemini.
            </p>
          </div>
          <Badge variant="secondary">Giai đoạn 5</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-5 w-5 text-primary" />
              Chưa có lịch sử luyện tập
            </CardTitle>
            <CardDescription>
              Lịch sử chi tiết và bộ lọc theo thời gian sẽ được kích hoạt ở Giai
              đoạn 5.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Mọi dữ liệu lịch sử được gắn riêng cho tài khoản của bạn và bảo vệ
            chặt chẽ ở Backend.
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
