'use client';

import React, { useState } from 'react';
import { CheckCircle2, Circle, Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface PasswordValidationCheck {
  minLengthOk: boolean;
  maxLengthOk: boolean;
  hasLetterAndNumber: boolean;
  noEdgeWhitespace: boolean;
  notEqualEmail: boolean;
  isValid: boolean;
}

export function evaluatePasswordStrength(
  password: string,
  email?: string,
): PasswordValidationCheck {
  const minLengthOk = password.length >= 8;
  const maxLengthOk = password.length <= 72;
  const hasLetterAndNumber = /(?=.*[A-Za-z])(?=.*\d)/.test(password);
  const noEdgeWhitespace =
    password.length > 0 && !/^\s|\s$/.test(password);
  const normalizedEmail = email?.trim().toLowerCase() ?? '';
  const notEqualEmail =
    !normalizedEmail ||
    password.length === 0 ||
    password.trim().toLowerCase() !== normalizedEmail;

  return {
    minLengthOk,
    maxLengthOk,
    hasLetterAndNumber,
    noEdgeWhitespace,
    notEqualEmail,
    isValid:
      minLengthOk &&
      maxLengthOk &&
      hasLetterAndNumber &&
      noEdgeWhitespace &&
      notEqualEmail,
  };
}

export function validatePasswordMessage(
  password: string,
  email?: string,
  fieldLabel = 'Mật khẩu',
): string | null {
  if (password.length < 8) {
    return `${fieldLabel} phải có ít nhất 8 ký tự.`;
  }
  if (password.length > 72) {
    return `${fieldLabel} tối đa 72 ký tự.`;
  }
  if (/^\s|\s$/.test(password)) {
    return `${fieldLabel} không được chứa khoảng trắng ở đầu hoặc cuối.`;
  }
  if (!/(?=.*[A-Za-z])(?=.*\d)/.test(password)) {
    return `${fieldLabel} phải chứa ít nhất 1 chữ cái và 1 chữ số.`;
  }
  if (
    email &&
    email.trim().length > 0 &&
    password.trim().toLowerCase() === email.trim().toLowerCase()
  ) {
    return `${fieldLabel} không được trùng với địa chỉ email đăng nhập.`;
  }
  return null;
}

export type PasswordInputProps = Omit<
  React.ComponentProps<typeof Input>,
  'type'
>;

export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  PasswordInputProps
>(({ className, disabled, ...props }, ref) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cn('pr-10', className)}
        {...props}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
      >
        {visible ? (
          <EyeOff className="h-4 w-4" />
        ) : (
          <Eye className="h-4 w-4" />
        )}
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export function PasswordRulesChecklist({
  password,
  email,
}: {
  password: string;
  email?: string;
}) {
  const check = evaluatePasswordStrength(password, email);
  const hasTyped = password.length > 0;

  const items = [
    {
      label: 'Từ 8 đến 72 ký tự',
      ok: hasTyped && check.minLengthOk && check.maxLengthOk,
    },
    {
      label: 'Có ít nhất 1 chữ cái (A–Z) và 1 chữ số (0–9)',
      ok: hasTyped && check.hasLetterAndNumber,
    },
    {
      label: 'Không chứa khoảng trắng ở đầu hoặc cuối',
      ok: hasTyped && check.noEdgeWhitespace,
    },
    ...(email && email.trim().length > 0
      ? [
          {
            label: 'Không trùng với địa chỉ email đăng nhập',
            ok: hasTyped && check.notEqualEmail,
          },
        ]
      : []),
  ];

  return (
    <ul className="space-y-1 rounded-lg border bg-muted/35 p-2.5 text-xs">
      {items.map((item) => (
        <li
          key={item.label}
          className={cn(
            'flex items-center gap-1.5 transition-colors',
            item.ok ? 'font-medium text-emerald-700' : 'text-muted-foreground',
          )}
        >
          {item.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
          ) : (
            <Circle className="h-3.5 w-3.5 shrink-0 opacity-60" />
          )}
          <span>{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
