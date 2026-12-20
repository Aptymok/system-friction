import fs from 'node:fs/promises';

type VideoResult = {
  ok: boolean;
  file_path?: string;
  error?: string;
  provider_used?: string;
  model?: string;
  fallback_used?: boolean;
  content_type?: string;
};

type FalQueueStart = {
  request_id?: string;
  status?: string;
  response_url?: string;
};

type FalQueueResult = {
  video?: {
    url?: string;
  };
};

const HF_HUB_URL = 'https://huggingface.co';
const HF_ROUTER_URL = 'https://router.huggingface.co';
const DEFAULT_MODELS = [
  'Wan-AI/Wan2.2-TI2V-5B',
  'Wan-AI/Wan2.2-T2V-A14B',
  'Lightricks/LTX-Video-0.9.7-distilled',
  'tencent/HunyuanVideo',
];

function hfToken(): string | null {
  return process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN || process.env.HUGGINGFACE_API_KEY || null;
}

function csv(value: string | undefined, fallback: string[]) {
  const parsed = value
    ?.split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  return parsed?.length ? parsed : fallback;
}

function hfVideoModels() {
  return Array.from(new Set([...csv(process.env.HF_VIDEO_MODELS || process.env.HF_VIDEO_MODEL, []), ...DEFAULT_MODELS]));
}

function numberEnv(key: string, fallback: number) {
  const value = Number(process.env[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function mediaExtension(contentType: string | null) {
  if (contentType?.includes('webm')) return 'webm';
  if (contentType?.includes('quicktime')) return 'mov';
  return 'mp4';
}

async function readText(response: Response) {
  return response.text().catch(() => '');
}

async function resolveFalProviderId(model: string, token: string) {
  const response = await fetch(`${HF_HUB_URL}/api/partners/fal-ai/models`, {
    headers: {
      authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`hf_fal_mapping_${response.status}: ${await readText(response)}`);
  }

  const mapping = await response.json();
  const entry = mapping?.['text-to-video']?.[model];
  const providerId = typeof entry?.providerId === 'string' ? entry.providerId : null;

  if (!providerId) {
    throw new Error(`hf_fal_model_not_mapped:${model}`);
  }

  return providerId;
}

async function submitFalQueue(prompt: string, model: string, token: string) {
  const providerId = await resolveFalProviderId(model, token);
  const url = `${HF_ROUTER_URL}/fal-ai/${providerId}?_subdomain=queue`;
  const payload: Record<string, unknown> = {
    prompt,
    num_frames: numberEnv('HF_VIDEO_NUM_FRAMES', 24),
  };

  const steps = numberEnv('HF_VIDEO_NUM_INFERENCE_STEPS', 0);
  const guidance = Number(process.env.HF_VIDEO_GUIDANCE_SCALE);
  const negativePrompt = process.env.HF_VIDEO_NEGATIVE_PROMPT;

  if (steps > 0) payload.num_inference_steps = steps;
  if (Number.isFinite(guidance)) payload.guidance_scale = guidance;
  if (negativePrompt) payload.negative_prompt = negativePrompt.split('|').map((item) => item.trim()).filter(Boolean);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`hf_fal_submit_${response.status}: ${await readText(response)}`);
  }

  const queue = (await response.json()) as FalQueueStart;
  if (!queue.request_id || !queue.response_url) {
    throw new Error(`hf_fal_queue_malformed:${JSON.stringify(queue).slice(0, 400)}`);
  }

  return { queue, providerId, submitUrl: url };
}

async function waitForFalResult(queue: FalQueueStart, submitUrl: string, token: string) {
  const timeoutMs = numberEnv('HF_VIDEO_TIMEOUT_MS', 180000);
  const pollMs = numberEnv('HF_VIDEO_POLL_MS', 1000);
  const started = Date.now();
  const parsedSubmitUrl = new URL(submitUrl);
  const baseUrl = `${parsedSubmitUrl.protocol}//${parsedSubmitUrl.host}/fal-ai`;
  const modelPath = new URL(queue.response_url || '').pathname;
  const query = parsedSubmitUrl.search;
  const statusUrl = `${baseUrl}${modelPath}/status${query}`;
  const resultUrl = `${baseUrl}${modelPath}${query}`;
  let status = queue.status || 'IN_QUEUE';

  while (status !== 'COMPLETED') {
    if (Date.now() - started > timeoutMs) {
      throw new Error(`hf_fal_timeout:${status}`);
    }

    await sleep(pollMs);

    const response = await fetch(statusUrl, {
      headers: {
        authorization: `Bearer ${token}`,
      },
    });

    if (!response.ok) {
      throw new Error(`hf_fal_status_${response.status}: ${await readText(response)}`);
    }

    const body = await response.json();
    status = typeof body?.status === 'string' ? body.status : status;

    if (status === 'FAILED' || status === 'ERROR') {
      throw new Error(`hf_fal_failed:${JSON.stringify(body).slice(0, 400)}`);
    }
  }

  const response = await fetch(resultUrl, {
    headers: {
      authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    throw new Error(`hf_fal_result_${response.status}: ${await readText(response)}`);
  }

  return (await response.json()) as FalQueueResult;
}

async function downloadVideo(url: string, outputBasePath: string) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`hf_fal_video_download_${response.status}: ${await readText(response)}`);
  }

  const contentType = response.headers.get('content-type');
  const outputPath = `${outputBasePath}.${mediaExtension(contentType)}`;
  const buffer = Buffer.from(await response.arrayBuffer());
  await fs.writeFile(outputPath, buffer);

  return { outputPath, contentType: contentType || 'video/mp4' };
}

export async function renderHuggingFaceVideo(params: {
  prompt: string;
  outputBasePath: string;
}): Promise<VideoResult> {
  const token = hfToken();
  if (!token) {
    return { ok: false, provider_used: 'huggingface', error: 'hf_token_missing' };
  }

  const models = hfVideoModels();
  const errors: string[] = [];

  for (const model of models) {
    try {
      const { queue, submitUrl } = await submitFalQueue(params.prompt, model, token);
      const result = await waitForFalResult(queue, submitUrl, token);
      const videoUrl = result.video?.url;

      if (!videoUrl) {
        throw new Error(`hf_fal_missing_video_url:${JSON.stringify(result).slice(0, 400)}`);
      }

      const downloaded = await downloadVideo(videoUrl, params.outputBasePath);
      return {
        ok: true,
        file_path: downloaded.outputPath,
        content_type: downloaded.contentType,
        provider_used: 'huggingface:fal-ai',
        model,
        fallback_used: false,
      };
    } catch (error) {
      errors.push(`${model}: ${error instanceof Error ? error.message : 'hf_video_failed'}`);
    }
  }

  return {
    ok: false,
    provider_used: 'huggingface',
    error: errors.join(' | ') || 'hf_video_failed',
  };
}

/** Studio: one explicitly configured provider/model, no automatic retry or fallback.
 * A queue handle is returned as soon as the provider accepts the request.
 * The Studio caller persists it before a subsequent inspection.
 */
export type HfStudioVideoJob = { model: string; requestId: string; statusPath: string; query: string };
export function studioHfVideoModel() { return process.env.HF_STUDIO_VIDEO_MODEL?.trim() || process.env.HF_VIDEO_MODEL?.trim() || null; }
export function studioHfVideoConfigured() { return Boolean(hfToken() && studioHfVideoModel() && process.env.STUDIO_VIDEO_PROVIDER_ENABLED !== 'false'); }

function studioJobUrl(job: HfStudioVideoJob, status = false) {
  if (!/^\/[a-zA-Z0-9_./-]+\/requests\/[a-zA-Z0-9_-]+$/.test(job.statusPath) || job.statusPath.includes('..') ||
      !job.statusPath.endsWith('/requests/' + job.requestId) || job.query !== '?_subdomain=queue') {
    throw new Error('hf_studio_invalid_queue_handle');
  }
  return HF_ROUTER_URL + '/fal-ai' + job.statusPath + (status ? '/status' : '') + job.query;
}

export async function submitStudioHfVideo(prompt: string, expectedSeconds: number): Promise<HfStudioVideoJob> {
  const model = studioHfVideoModel(), token = hfToken();
  if (!model || !token || !studioHfVideoConfigured()) throw new Error('hf_studio_video_not_configured');
  const providerId = await resolveFalProviderId(model, token);
  if (!/^[a-zA-Z0-9_/-]+$/.test(providerId) || providerId.includes('..')) throw new Error('hf_studio_invalid_model_mapping');
  // Reuse the provider's existing queue transport. The duration is NOT asserted
  // by this request; the produced artifact must be measured before acceptance.
  const response = await fetch(HF_ROUTER_URL + '/fal-ai/' + providerId + '?_subdomain=queue', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ prompt, num_frames: Math.round(expectedSeconds * numberEnv('HF_STUDIO_VIDEO_FPS', 24)) }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error('hf_studio_submit_http_' + response.status);
  const queue = await response.json() as FalQueueStart;
  if (!queue.request_id || !queue.response_url) throw new Error('hf_studio_queue_handle_missing');
  const job = { model, requestId: queue.request_id, statusPath: new URL(queue.response_url).pathname, query: '?_subdomain=queue' };
  studioJobUrl(job);
  return job;
}

export async function inspectStudioHfVideo(job: HfStudioVideoJob): Promise<{state:'WAITING'|'FAILED'|'COMPLETE'; status:string; bytes?:Buffer; mime?:string}> {
  const token = hfToken();
  if (!token) throw new Error('hf_studio_video_token_missing');
  const headers = { authorization: 'Bearer ' + token };
  const checked = await fetch(studioJobUrl(job, true), { headers, signal:AbortSignal.timeout(15000), cache:'no-store' });
  if (!checked.ok) throw new Error('hf_studio_poll_http_' + checked.status);
  const status = String((await checked.json()).status ?? 'UNKNOWN');
  if (status === 'FAILED' || status === 'ERROR' || status === 'CANCELED' || status === 'CANCELLED') return {state:'FAILED',status};
  if (status !== 'COMPLETED') return {state:'WAITING',status};
  const response = await fetch(studioJobUrl(job), { headers, signal:AbortSignal.timeout(15000), cache:'no-store' });
  if (!response.ok) throw new Error('hf_studio_result_http_' + response.status);
  const result = await response.json() as FalQueueResult;
  const url = new URL(result.video?.url || '');
  // Provider output locations are not callers supplied; nevertheless do not
  // forward the HF credential or fetch arbitrary network destinations.
  if (url.protocol !== 'https:' || !(url.hostname === 'fal.media' || url.hostname.endsWith('.fal.media'))) throw new Error('hf_studio_result_host_unrecognized');
  const file = await fetch(url, {signal:AbortSignal.timeout(45000), redirect:'error'});
  if (!file.ok || !file.body) throw new Error('hf_studio_download_http_' + file.status);
  const mime = file.headers.get('content-type')?.split(';')[0].trim() || 'application/octet-stream';
  if (mime !== 'video/mp4' && mime !== 'application/octet-stream') throw new Error('hf_studio_result_not_mp4');
  const reader = file.body.getReader(), chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > 150 * 1024 * 1024) throw new Error('hf_studio_result_too_large');
      chunks.push(chunk.value);
    }
  } catch (error) { await reader.cancel().catch(()=>undefined); throw error; }
  if (!length) throw new Error('hf_studio_result_empty');
  return {state:'COMPLETE',status,bytes:Buffer.concat(chunks),mime:'video/mp4'};
}
