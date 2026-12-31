import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RepositoryView } from '../../repository/RepositoryView';
import { publicPublicationRecord, publicRecordMetadata } from '../../repository/publicRecordRoute';

export const dynamic='force-dynamic';
type PageProps={params:Promise<{slug:string}>};

export async function generateMetadata({params}:PageProps):Promise<Metadata>{
  const {slug}=await params;
  const record=publicPublicationRecord(slug);
  if(!record)notFound();
  const metadata=publicRecordMetadata(record);
  if(!metadata)notFound();
  return metadata;
}

// Render the already-public console/reader with the admitted object selected
// on the server, preserving the archive, Passport and interaction grammar.
export default async function PublicationPage({params}:PageProps){
  const {slug}=await params;
  const record=publicPublicationRecord(slug);
  if(!record)notFound();
  return <RepositoryView initialObject={record.id}/>;
}
