import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json({ message: "Platform admin invitations are disabled. Ask a super administrator to create the account." }, { status: 410 });
}
