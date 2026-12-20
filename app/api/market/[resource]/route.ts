import "server-only";
import { readMarket } from "@/lib/pia.server";

export async function GET(
  request: Request,
  context: { params: Promise<{ resource: string }> },
) {
  return readMarket(request, (await context.params).resource);
}
