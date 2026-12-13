import { NextResponse } from 'next/server';
import { currentStakeAddress } from '@/lib/auth/current';
import { authConfigured } from '@/lib/auth/session';
import { currentAdmin } from '@/lib/admin/auth';

export const dynamic = 'force-dynamic';

/** `admin` only tells the signed-in wallet whether it's on the admin list; it never reveals the list. */
export function GET() {
  return NextResponse.json({ enabled: authConfigured(), stakeAddress: currentStakeAddress(), admin: currentAdmin() !== null });
}
