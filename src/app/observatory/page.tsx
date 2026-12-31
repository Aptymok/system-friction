import { observatoryIndexMetadata } from '../repository/publicRecordRoute';
import { ObservatoryConsole } from '@/world/ui/ObservatoryConsole';

export const dynamic='force-dynamic';
export const metadata=observatoryIndexMetadata;

export default function ObservatoryPage(){
  return <ObservatoryConsole/>;
}
