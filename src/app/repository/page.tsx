import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RepositoryView } from './RepositoryView';
import { publicRecordMetadata, publicRepositoryRecord, repositoryIndexMetadata } from './publicRecordRoute';

export const dynamic='force-dynamic';
type PageProps={searchParams:Promise<{object?:string|string[]}>};

// Legacy links keep the existing selected-record console but resolve their
// canonical identity to the one public record route, never the homepage.
export async function generateMetadata({searchParams}:PageProps):Promise<Metadata>{
  const {object}=await searchParams;
  if(object===undefined)return repositoryIndexMetadata;
  const record=publicRepositoryRecord(object);
  if(!record)notFound();
  const metadata=publicRecordMetadata(record);
  if(!metadata)notFound();
  return metadata;
}

export default async function RepositoryPage({searchParams}:PageProps){
  const {object}=await searchParams;
  if(object===undefined)return <RepositoryView initialObject={null}/>;
  const record=publicRepositoryRecord(object);
  if(!record)notFound();
  return <RepositoryView initialObject={record.id}/>;
}
