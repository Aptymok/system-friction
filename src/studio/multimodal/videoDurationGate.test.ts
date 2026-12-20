import assert from 'node:assert/strict';
import { test } from 'node:test';
import { observedVideoDuration,durationMatchesTarget } from './videoDurationGate';
import { buildStudioUploadDescriptor } from './detect';
test('a three-second pilot cannot pass a six-second target',()=> {
  assert.equal(durationMatchesTarget(3,6),false);
  assert.equal(durationMatchesTarget(6,6),true);
  assert.equal(durationMatchesTarget(5.95,6),true);
  assert.equal(durationMatchesTarget(5.9,6),false);
  assert.equal(durationMatchesTarget(null,6),false);
});
test('container duration is evidence when stream duration is unavailable',()=> {
  assert.equal(observedVideoDuration('N/A','6.000'),6);
  assert.equal(observedVideoDuration(undefined,undefined),null);
});
test('video and audio intake retain their actual declared modalities',()=> {
  assert.equal(buildStudioUploadDescriptor({fileName:'shot.m4v',mimeType:'audio/mp4',sizeBytes:100}).modality,'video');
  assert.equal(buildStudioUploadDescriptor({fileName:'audio.m4a',mimeType:'audio/mp4',sizeBytes:100}).modality,'audio');
  assert.equal(buildStudioUploadDescriptor({fileName:'cover.png',mimeType:'image/png',sizeBytes:100}).modality,'image');
});
