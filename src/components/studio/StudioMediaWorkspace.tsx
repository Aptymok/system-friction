'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createBrowserSupabaseClient } from '@/runtime/supabase/client';
import { durationMatchesTarget } from '@/lib/studio/multimodal/videoDurationGate';

type Reply = { ok?: boolean; error?: string; details?: string; message?: string; objectId?: string;
  bucket?: string; storagePath?: string; signedToken?: string; modality?: string; status?: string;
  featureCount?: number; warnings?: string[]; sizeBytes?: number; mimeType?: string | null };

async function post(url: string, body: object): Promise<Reply> {
  const response = await fetch(url, { method: 'POST', headers: {'content-type':'application/json'}, body: JSON.stringify(body) });
  const data = await response.json().catch(() => ({})) as Reply;
  if (!response.ok || data.ok !== true) throw new Error(data.details || data.message || data.error || 'HTTP ' + response.status);
  return data;
}

const button = { padding: '10px 14px', border: '1px solid #759db0', color: '#edf8ff', background: '#183849', cursor: 'pointer' };

export default function StudioMediaWorkspace() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [expected, setExpected] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [consent, setConsent] = useState(false);
  const [objectId, setObjectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Reply | null>(null);
  const [prepared, setPrepared] = useState<Reply | null>(null);
  const [bytesUploaded, setBytesUploaded] = useState(false);
  const lock = useRef(false);
  const video = Boolean(file && (/\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name) || file.type.startsWith('video/')));
  const target = expected.trim() ? Number(expected) : null;
  const mismatch = target !== null && !durationMatchesTarget(duration,target);

  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);

  async function run() {
    if (!file || !consent || lock.current || (video && mismatch && !objectId)) return;
    lock.current = true;
    setBusy(true); setError(''); setResult(null);
    let id = objectId;
    try {
      if (!id) {
        const client = createBrowserSupabaseClient();
        if (!client) throw new Error('Almacenamiento privado no disponible.');
        let intake = prepared;
        if (!intake) {
          setStatus('Preparando registro privado…');
          intake = await post('/api/studio/objects/upload/prepare', {
            fileName: file.name, mimeType: file.type || null, sizeBytes: file.size,
            originalPersistenceAuthorized: true, analysisAuthorized: true, rightsBasis: 'operator_owned',
          });
          setPrepared(intake);
        }
        if (!intake.objectId || !intake.bucket || !intake.storagePath || !intake.signedToken) throw new Error('Registro incompleto.');
        if (!bytesUploaded) {
          setStatus('Guardando el original en privado…');
          const uploaded = await client.storage.from(intake.bucket).uploadToSignedUrl(intake.storagePath, intake.signedToken, file,
            { contentType: intake.mimeType || file.type || 'application/octet-stream' });
          if (uploaded.error) {
            // A lost network response can occur after storage accepted the object.
            // Check the same record before offering another upload.
            await post('/api/studio/objects/upload/complete', {objectId:intake.objectId}).catch(() => { throw new Error(uploaded.error.message); });
          }
          setBytesUploaded(true);
        }
        setStatus('Verificando tamaño y presencia del original…');
        await post('/api/studio/objects/upload/complete', {objectId:intake.objectId});
        id = intake.objectId;
        setObjectId(id);
        router.refresh();
      }
      setStatus('Original guardado. Ejecutando el analizador existente…');
      const analysis = await post('/api/studio/objects/' + encodeURIComponent(id) + '/analyze', {});
      setResult(analysis);
      setStatus('Mediciones registradas. La evaluación humana sigue pendiente.');
      router.refresh();
    } catch (cause) {
      setError((id ? 'El original está guardado; puedes reintentar solo el análisis. ' : '') +
        (cause instanceof Error ? cause.message : String(cause)));
      setStatus('');
    } finally {
      setBusy(false); lock.current = false;
    }
  }

  return <section style={{border:'1px solid rgba(127,200,245,.24)',padding:20,display:'grid',gap:12,marginTop:20}}>
    <h2 style={{margin:0,fontSize:23,fontWeight:550}}>Video, imagen y documentos</h2>
    <p style={{margin:0,color:'#b6c6cd',fontSize:13}}>Revisa el material real, conserva el original y ejecuta las mediciones correspondientes. No es una simulación de generación.</p>
    <label style={{fontSize:13}}>Selecciona el archivo
      <input style={{display:'block',marginTop:8,width:'100%'}} type="file" disabled={busy}
        accept=".mp4,.mov,.webm,.mkv,.m4v,.png,.jpg,.jpeg,.webp,.gif,.tif,.tiff,.pdf,.docx,.txt,.md,.json,.csv,.tsv,.zip"
        onChange={e=>{ setFile(e.target.files?.[0] ?? null);setUrl(null);setDuration(null);setDimensions('');setConsent(false);setObjectId(null);setPrepared(null);setBytesUploaded(false);setExpected('');setError('');setStatus('');setResult(null); }}/>
    </label>
    {file && <p style={{margin:0,fontSize:12,color:'#b4cbd8'}}>{file.name} · {(file.size / 1048576).toFixed(2)} MB</p>}
    {video && url && <div style={{display:'grid',gap:8}}>
      <video key={url} src={url} controls preload="metadata" style={{width:'100%',maxHeight:420,background:'#000'}}
        onLoadedMetadata={event=>{const v=event.currentTarget;setDuration(Number.isFinite(v.duration)?v.duration:null);setDimensions(v.videoWidth+' × '+v.videoHeight)}}/>
      <span>{duration === null ? 'Duración no medida en este navegador' : duration.toFixed(3)+' s · '+dimensions}</span>
      <label style={{fontSize:12}}>Duración esperada en segundos (opcional; evita aceptar un render parcial)
        <input type="number" min="0.1" step="0.001" value={expected} disabled={busy || Boolean(prepared)} onChange={e=>setExpected(e.target.value)}
          style={{display:'block',background:'#111d22',color:'#fff',padding:7,border:'1px solid #567283',width:'100%',maxWidth:200}}/>
      </label>
      {mismatch && <p role="alert" style={{color:'#ffb4a8',margin:0}}>Duración no confirmada o diferente de la solicitada. No se registrará como resultado de esa duración.</p>}
    </div>}
    <label style={{display:'flex',gap:9,fontSize:12,alignItems:'flex-start'}}>
      <input type="checkbox" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>
      Soy titular o tengo permiso para procesar este archivo y autorizo guardar una copia privada y analizarla.
    </label>
    <button style={button} type="button" disabled={!file||!consent||busy||(video&&mismatch&&!objectId)} onClick={()=>void run()}>
      {busy?'Procesando…':objectId?'Reintentar análisis del original guardado':'Guardar y analizar'}
    </button>
    {status && <p role="status" style={{margin:0,color:'#b5ddc9'}}>{status}</p>}
    {error && <p role="alert" style={{margin:0,color:'#ffb4a8'}}>{error}</p>}
    {objectId && <a href={'/studio?objectId='+encodeURIComponent(objectId)} style={{color:'#a9e2ff'}}>Abrir expediente guardado</a>}
    {result && <div style={{fontSize:12,color:'#b5ddc9'}}>Estado del analizador: {result.status ?? 'respuesta recibida'} · {typeof result.featureCount==='number'?result.featureCount+' mediciones':'ver expediente'}.
      {result.warnings?.length ? <p>Limitaciones: {result.warnings.join(' · ')}</p> : null}</div>}
  </section>;
}
