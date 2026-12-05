import { requireFounderPage } from '@/lib/root/server';
import { RootEvidenceReviewConsole } from '@/components/sfi/RootEvidenceReviewConsole';

export const dynamic = 'force-dynamic';

export default async function RootEvidenceReviewPage() {
  await requireFounderPage('/root/evidence-review');
  return <RootEvidenceReviewConsole />;
}
