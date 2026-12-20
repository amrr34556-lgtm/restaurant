import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { PublicMenuPayload } from '@/app/menu/actions';
import { QrMenuClient } from '@/components/menu/qr-menu-client';

export default async function PublicQrMenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<{ branch?: string }>;
}) {
  const { orgSlug } = await params;
  const { branch } = await searchParams;

  const supabase = await createClient();
  const { data } = await supabase.rpc('get_public_qr_menu', {
    p_org_slug: orgSlug,
    p_branch_code: branch ?? null,
  });

  if (!data) notFound();

  return <QrMenuClient menu={data as PublicMenuPayload} />;
}
