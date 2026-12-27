import { SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';
import { PublicEntryGateway } from '@/app/_ui/sfi/PublicEntryGateway';

export default function HomePage(){
  return <PublicEntryGateway slogan={SFI_PUBLIC_PROFILE.institution.slogan}/>;
}
