import { readFile } from "node:fs/promises";
import { join } from "node:path";

const assets = ["swagger-ui.css", "swagger-ui-bundle.js", "swagger-ui-standalone-preset.js"];

export const dynamic = "force-static";
export function generateStaticParams() {
  return assets.map(file => ({ file }));
}

export async function GET(_request: Request, context: { params: Promise<{ file: string }> }) {
  const { file } = await context.params;
  if (!assets.includes(file)) return new Response(null, { status: 404 });
  const content = await readFile(join(process.cwd(), "node_modules/swagger-ui-dist", file));
  return new Response(content, {
    headers: {
      "Content-Type": file.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
