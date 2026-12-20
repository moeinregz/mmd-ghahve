import { NextResponse } from "next/server";
import { quote, type CartLine } from "@/lib/orders";
import { currentCustomer } from "@/lib/auth";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const me = await currentCustomer();
  const q = await quote((body.items || []) as CartLine[], { usePoints: !!body.usePoints, customer: me });
  return NextResponse.json({ ...q, loggedIn: !!me, points: me?.points ?? 0 });
}
