// Keep actionable server validation messages, but hide native and transport details.
export function userError(error: unknown, status?: number): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const message = raw.trim().replace(/^(?:(?:ApiHttpError|Error|TypeError):\s*)+/i, '');
  if (status === 401) return 'Your session expired. Please sign in again.';
  if (status === 429) return 'Too many requests. Please wait a moment and try again.';
  if (status === 408 || status === 504 || /timeout|timed out|aborterror|aborted/i.test(message))
    return 'The request took too long. Please try again.';
  if (status && status >= 500) return 'The service is temporarily unavailable. Please try again later.';
  if (/network request failed|failed to fetch|fetch failed|unknownhost|unable to resolve host|connectexception|network is unreachable|socketexception|econnreset/i.test(message))
    return 'Could not connect. Check your internet connection and try again.';
  if (/enospc|no space left/i.test(message)) return 'Free up some storage on your device and try again.';
  if (message && message.length <= 350 &&
      !/\[object Object\]|\b(?:java|javax|kotlin|android|com\.facebook)\.|\w+Exception\b|\w+Error:|ApiHttpError|route\s+(get|post|put|delete|patch)\s+\/|south\s*click|stack trace|unexpected token|invalid server response|<html|<!doctype|^\d{3}$|^[A-Z]+(?:_[A-Z]+)+$/i.test(message))
    return message;
  if (status === 403) return 'You do not have permission to do that.';
  if (status === 404) return 'This item is no longer available. Refresh and try again.';
  if (status === 409) return 'Refresh to see the latest changes and try again.';
  return 'Something went wrong. Please try again.';
}
