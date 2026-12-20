import "server-only";
import { createWsTicket } from "@/lib/pia.server";

export async function POST(request: Request) {
  return createWsTicket(request);
}
