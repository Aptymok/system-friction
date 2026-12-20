import { requireFounderPage } from '@/root/server';
import { RootEvidenceReviewConsole } from '@/root/ui/RootEvidenceReviewConsole';

export const dynamic = 'force-dynamic';

export default async function RootEvidenceReviewPage() {
  await requireFounderPage('/root/evidence-review');
  return <RootEvidenceReviewConsole />;
}
