export class ApiError extends Error {
  statusCode: number;
  details?: string[];

  constructor(statusCode: number, message: string, details?: string[]) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

interface FetchOptions extends RequestInit {
  skipRefresh?: boolean;
}

async function parseJsonSafe(
  res: Response,
): Promise<Record<string, unknown> | null> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return null;
  }
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: FetchOptions = {},
): Promise<T> {
  const { skipRefresh = false, headers, body, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const makeRequest = () =>
    fetch(path, {
      ...rest,
      body,
      credentials: 'include',
      headers: isFormData
        ? { ...headers }
        : {
            'Content-Type': 'application/json',
            ...headers,
          },
    });

  let response = await makeRequest();

  // Nếu access token hết hạn (401), tự động thử làm mới phiên 1 lần duy nhất
  if (
    response.status === 401 &&
    !skipRefresh &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/register') &&
    !path.startsWith('/api/auth/refresh')
  ) {
    const refreshRes = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    if (refreshRes.ok) {
      response = await makeRequest();
    }
  }

  const data = await parseJsonSafe(response);

  if (!response.ok) {
    const rawMsg = data?.message;
    let message = 'Không thể kết nối tới máy chủ. Vui lòng thử lại.';
    let details: string[] | undefined;

    if (Array.isArray(rawMsg)) {
      details = rawMsg.map((item) => String(item));
      message = details[0] ?? message;
    } else if (typeof rawMsg === 'string' && rawMsg.trim().length > 0) {
      message = rawMsg;
    }

    throw new ApiError(response.status, message, details);
  }

  return data as T;
}
