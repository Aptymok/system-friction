import { Suspense } from 'react';
import { HumanSignalIngress } from '@/app/_ui/sfi/HumanSignalIngress';

export const dynamic = 'force-dynamic';

export default function NewSignalPage() {
  return <Suspense fallback={null}><HumanSignalIngress /></Suspense>;
}
