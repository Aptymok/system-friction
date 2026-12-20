import {test} from 'node:test';
import assert from 'node:assert/strict';
import {submitStudioHfVideo,inspectStudioHfVideo,studioHfVideoConfigured} from './huggingfaceVideoProvider';

test('explicit queue submit, separate inspection, no automatic fallback',async()=>{
  const before={...process.env}, oldFetch=globalThis.fetch;
  const calls:string[]=[];
  try {
    process.env.STUDIO_VIDEO_PROVIDER_ENABLED='true';
    process.env.HF_STUDIO_VIDEO_MODEL='fixture/video';
    process.env.HUGGINGFACE_API_TOKEN='local-fixture-not-a-real-token';
    process.env.HF_STUDIO_VIDEO_FPS='24';
    globalThis.fetch=async (input,init)=>{
      const url=String(input);calls.push(url);
      if(url.includes('/api/partners/')) return Response.json({'text-to-video':{'fixture/video':{providerId:'fal-ai/fixture'}}});
      if(init?.method==='POST'){
        assert.equal(JSON.parse(String(init.body)).num_frames,144);
        return Response.json({request_id:'abc',response_url:'https://queue.fal.run/fal-ai/fixture/requests/abc',status:'IN_QUEUE'});
      }
      if(url.includes('/status')) return Response.json({status:'IN_QUEUE'});
      throw new Error('unexpected fetch: '+url);
    };
    assert.equal(studioHfVideoConfigured(),true);
    const job=await submitStudioHfVideo('fixture',6);
    assert.equal(calls.length,2);
    assert.equal((await inspectStudioHfVideo(job)).state,'WAITING');
    assert.equal(calls.length,3);
    await assert.rejects(()=>inspectStudioHfVideo({...job,statusPath:'/../requests/abc'}),/invalid_queue_handle/);
    assert.equal(calls.length,3);
  } finally {
    globalThis.fetch=oldFetch;
    for(const key of Object.keys(process.env))if(!(key in before))delete process.env[key];
    Object.assign(process.env,before);
  }
});
