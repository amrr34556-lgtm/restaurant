import { NextResponse } from 'next/server';
import { isSupabaseConfigured } from '@/lib/env';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    service: 'restorax',
    supabaseConfigured: isSupabaseConfigured(),
    timestamp: new Date().toISOString(),
  });
}
