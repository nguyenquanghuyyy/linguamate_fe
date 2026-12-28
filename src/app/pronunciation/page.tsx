'use client';

import { Mic } from 'lucide-react';
import { AppShell } from '@/components/layout/app-shell';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

export default function PronunciationPlaceholderPage() {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Luyện phát âm</h1>
            <p className="text-sm text-muted-foreground">
              Luyện đọc câu mẫu tiếng Anh Mỹ (en-US) với Azure AI Speech & Gemini.
            </p>
          </div>
          <Badge variant="secondary">Giai đoạn 2–4</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mic className="h-5 w-5 text-primary" />
              Khu vực Luyện phát âm đang được chuẩn bị
            </CardTitle>
            <CardDescription>
              Chức năng này sẽ được triển khai tuần tự ngay sau khi nghiệm thu
              Giai đoạn 1.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>• Giai đoạn 2: Kho ≥ 50 câu mẫu en-US và phát audio mẫu.</p>
            <p>
              • Giai đoạn 3: Ghi âm trình duyệt, chuẩn hóa audio 16 kHz Mono và
              chấm điểm bằng Azure AI Speech.
            </p>
            <p>
              • Giai đoạn 4: Giải thích lỗi phát âm chi tiết bằng tiếng Việt bởi
              Google Gemini.
            </p>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
