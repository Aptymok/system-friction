import { renderSfiPublicMachineContext } from '@/app/_shared/public/publicMachineContext';

export async function GET() {
  const { content, renderedUtcDate } = renderSfiPublicMachineContext(new Date().toISOString());
  return new Response(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      // The UTC date is part of the public bytes, so avoid stale prior-day responses.
      'Cache-Control': 'no-store',
      'X-SFI-Constitution-Date': renderedUtcDate,
    },
  });
}
