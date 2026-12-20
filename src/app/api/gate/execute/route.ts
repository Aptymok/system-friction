// src/app/api/gate/execute/route.ts
import { NextResponse } from 'next/server';
import { createServerSupabaseClient } from '@/integrations/supabase/server';

export async function POST() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ success: true, message: 'Ejecución solicitada' });
}
