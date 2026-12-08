import { swaggerHtml } from '@/lib/swagger-ui.mjs';

export const dynamic = 'force-static';

export function GET() {
  return new Response(swaggerHtml(), {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' },
  });
}
