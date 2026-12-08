import { getOpenApiDocument } from "@/lib/openapi";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const document = getOpenApiDocument(new URL(request.url).searchParams.get("section") ?? "all");
  if (!document) return Response.json({ error: "Unknown documentation section" }, { status: 400 });
  return Response.json(document, {
    headers: {
      "Cache-Control": "public, max-age=0, must-revalidate",
    },
  });
}
