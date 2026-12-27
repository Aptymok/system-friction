import '@/app/globals.css';
import '@/app/scrollbar.css';
import institutionalBrand from '../../public/assets/institutional-brand.json';
import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/app/_ui/auth/AuthProvider';
import { SfiConsentBanner } from '@/app/_ui/analytics/SfiConsentBanner';
import { SfiLanguageProvider } from '@/app/_ui/i18n/SfiLanguageProvider';
import { SFI_PUBLIC_CONCEPTS, SFI_PUBLIC_FOUNDER, SFI_PUBLIC_PROFILE, SFI_PUBLICATION_ARTICLE } from '@/app/_shared/public/institutionProfile';
import { SfiGenerativeDay } from '@/app/_ui/sfi/SfiGenerativeDay';

const BASE = SFI_PUBLIC_PROFILE.institution.canonicalUrl;
const INSTITUTION_NAME = SFI_PUBLIC_PROFILE.institution.name;
const SLOGAN = SFI_PUBLIC_PROFILE.institution.slogan;
const SOCIAL_IMAGE = SFI_PUBLIC_PROFILE.institution.socialImage;
const SOCIAL_IMAGES = SFI_PUBLIC_PROFILE.institution.socialImages;
const META_DESCRIPTION = `${SLOGAN} ${SFI_PUBLIC_PROFILE.institution.primaryDefinition}`;
const GA_ID = 'G-P8G69HMYLM';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: institutionalBrand.variants.dark.background,
};

export const metadata: Metadata = {
  metadataBase: new URL(BASE),
  title: {
    default: INSTITUTION_NAME,
    template: '%s | SFI',
  },
  description: META_DESCRIPTION,
  applicationName: INSTITUTION_NAME,
  keywords: [
    'system friction',
    'complex systems',
    'observability',
    'evidence',
    'falsification',
    'governance',
    'cognitive twin',
    'agentic systems',
    'sociotechnical systems',
    'AI governance',
  ],
  alternates: {
    canonical: '/',
    types: {
      'text/plain': [
        { url: '/llms.txt', title: 'SFI LLM orientation' },
        { url: '/llms-full.txt', title: 'SFI extended LLM orientation' },
      ],
      'application/json': [
        { url: '/ai-index.json', title: 'SFI AI index' },
        { url: '/field-schema.json', title: 'SFI field schema' },
        { url: '/openapi.json', title: 'SFI external agent OpenAPI' },
        { url: '/api/external/v1/manifest', title: 'SFI external agent manifest' },
      ],
    },
  },
  openGraph: {
    type: 'website',
    url: BASE,
    siteName: INSTITUTION_NAME,
    title: `${INSTITUTION_NAME} | ${SLOGAN}`,
    description: META_DESCRIPTION,
    images: SOCIAL_IMAGES.map(({url,alt}) => ({url, width: 1200, height: 630, alt})),
  },
  twitter: {
    card: 'summary_large_image',
    title: `${INSTITUTION_NAME} | ${SLOGAN}`,
    description: META_DESCRIPTION,
    images: [SOCIAL_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
  },
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
    apple: '/icon.svg',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const verifiedSameAs = SFI_PUBLIC_PROFILE.institution.verifiedSameAs;
  const organizationId = SFI_PUBLIC_PROFILE.institution.entityId;
  const personId = BASE + '/juan#person';
  const conceptSetId = BASE + '/#sfi-core-concepts';
  const structuredData = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'ResearchOrganization', '@id': SFI_PUBLIC_PROFILE.institution.entityId, name: SFI_PUBLIC_PROFILE.institution.name, alternateName: 'SFI', url: BASE, slogan: SLOGAN, description: META_DESCRIPTION, image: SOCIAL_IMAGES.map(({url}) => BASE + url), founder: { '@id': personId }, ...(verifiedSameAs.length ? { sameAs: verifiedSameAs } : {}), privacyPolicy: BASE + '/privacy' },
      { '@type': 'Person', '@id': personId, name: SFI_PUBLIC_FOUNDER.name, jobTitle: SFI_PUBLIC_FOUNDER.title, url: SFI_PUBLIC_FOUNDER.url, worksFor: { '@id': organizationId } },
      { '@type': 'DefinedTermSet', '@id': conceptSetId, name: 'System Friction Institute Core Concepts', inLanguage: 'en', hasDefinedTerm: SFI_PUBLIC_CONCEPTS.filter((concept) => Boolean(concept.definition)).map((concept) => ({ '@type': 'DefinedTerm', '@id': BASE + '/api/public#' + concept.key, name: concept.name, description: concept.definition, inDefinedTermSet: { '@id': conceptSetId }, url: BASE + '/api/public' })) },
      { '@type': 'SoftwareSourceCode', '@id': 'https://github.com/Aptymok/system-friction', name: 'System Friction Institute source repository', codeRepository: 'https://github.com/Aptymok/system-friction', creator: { '@id': personId }, maintainer: { '@id': organizationId } },
      { '@type': 'TechArticle', '@id': SFI_PUBLICATION_ARTICLE.url, headline: SFI_PUBLICATION_ARTICLE.title, name: SFI_PUBLICATION_ARTICLE.title, description: SFI_PUBLICATION_ARTICLE.description, url: SFI_PUBLICATION_ARTICLE.url, identifier: SFI_PUBLICATION_ARTICLE.doi, datePublished: SFI_PUBLICATION_ARTICLE.publishedAt, inLanguage: 'en', author: { '@id': personId }, publisher: { '@id': organizationId }, isAccessibleForFree: true, license: SFI_PUBLICATION_ARTICLE.license, encoding: { '@type': 'MediaObject', contentUrl: SFI_PUBLICATION_ARTICLE.pdfUrl, encodingFormat: 'application/pdf' } },
    ],
  };

  return (
    <html lang="en" data-sfi-theme="dark">
      <head><link rel="stylesheet" href="/assets/institutional-brand.css"/></head>
      <body>
        <Script id="sfi-consent-default" strategy="beforeInteractive">
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', {
  ad_storage: 'denied',
  ad_user_data: 'denied',
  ad_personalization: 'denied',
  analytics_storage: 'denied',
  wait_for_update: 500
});`}
        </Script>
        <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
        <Script id="sfi-ga4" strategy="afterInteractive">
          {`gtag('js', new Date());
gtag('config', '${GA_ID}');`}
        </Script>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }} />
        <SfiLanguageProvider>
          <AuthProvider>
            <SfiGenerativeDay>{children}</SfiGenerativeDay>
            <SfiConsentBanner />
          </AuthProvider>
        </SfiLanguageProvider>
      </body>
    </html>
  );
}
