import type { Metadata } from 'next';
import Link from 'next/link';
import { SFI_PUBLIC_PROFILE } from '@/app/_shared/public/institutionProfile';
import './institution.css';

export const metadata: Metadata = {
  title: 'Institute',
  description: 'System Friction Institute — independent research on evidence, authority and consequences.',
  alternates: { canonical: '/institution' },
};

const sections = [
  { name: 'Services', href: '/servicios', description: 'Bring a question, decision or complex system.' },
  { name: 'Research & publications', href: '/repository', description: 'Examine the institutional record and research.' },
  { name: 'Observatory', href: '/observatory', description: 'Explore the world field and its recorded trajectories.' },
  { name: 'Method Lab', href: '/method-lab', description: 'Understand how hypotheses and methods are examined.' },
  { name: 'Reality Chain', href: '/reality-chain', description: 'Trace evidence, authority and observed consequences.' },
  { name: 'Institutional timeline', href: '/timeline', description: 'Sign in to examine the recorded institutional history.' },
] as const;

export default function InstitutionPage() {
  return <main className="sfiEditorialPage" id="institution">
    <section className="sfiEditorialOpening">
      <div className="sfiEditorialPhoto" aria-hidden="true"/>
      <div className="sfiEditorialFrame" aria-hidden="true"><i/><i/><i/><i/></div>
      <div className="sfiEditorialCopy">
        <p className="sfiEditorialMetadata">SYSTEM FRICTION INSTITUTE / MEXICO</p>
        <h1>Nothing acts alone.<br/><em>Reality answers back.</em></h1>
        <p>{SFI_PUBLIC_PROFILE.institution.primaryDefinition} An independent research initiative studying how evidence, decisions and consequences remain reconstructible over time.</p>
        <Link href="/juan">Juan Antonio Marín Liera · Founder ↗</Link>
      </div>
    </section>
    <section className="sfiEditorialIndex" aria-label="Explore the institute">
      <h2>Explore the institute.</h2>
      <nav>{sections.map(section=><Link href={section.href} key={section.href}>
        <span className="sfiEditorialDot" aria-hidden="true"/>
        <span><strong>{section.name}</strong><small>{section.description}</small></span>
        <span aria-hidden="true">↗</span>
      </Link>)}</nav>
      <footer><Link href="/servicios/solicitar">Discuss a project with SFI ↗</Link><Link href="/login">Institutional access ↗</Link><Link href="/">Return to the field ↗</Link></footer>
    </section>
  </main>;
}
