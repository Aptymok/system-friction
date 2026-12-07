import test from 'node:test';
import assert from 'node:assert/strict';

import { runLlmTask } from './providerRouter';

type Provider = 'openai' | 'gemini' | 'groq';

const providerKeys: Record<Provider, string> = {
  openai: 'OPENAI_API_KEY',
  gemini: 'GEMINI_API_KEY',
  groq: 'GROQ_API_KEY',
};

function providerResponse(provider: Provider) {
  const content = JSON.stringify({ criterionResults: [], retainedAssumptions: [], rejectedAssumptions: [], missingVariables: [] });
  if (provider === 'gemini') {
    return {
      candidates: [{ content: { parts: [{ text: content }] } }],
      usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 },
    };
  }
  return {
    choices: [{ message: { content } }],
    usage: { prompt_tokens: 3, completion_tokens: 4 },
  };
}

test('structuredOutput is enforced at the OpenAI-compatible and Gemini provider boundaries', async () => {
  const originalFetch = globalThis.fetch;
  const previousValues = new Map<string, string | undefined>();
  const providers: Provider[] = ['openai', 'gemini', 'groq'];

  for (const provider of providers) {
    const key = providerKeys[provider];
    previousValues.set(key, process.env[key]);
    process.env[key] = `test-${provider}-structured-output`;
  }

  const observed: Provider[] = [];
  globalThis.fetch = (async (request: RequestInfo | URL, init?: RequestInit) => {
    const url = String(request);
    const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    const provider: Provider = url.includes('generativelanguage.googleapis.com')
      ? 'gemini'
      : url.includes('api.groq.com')
        ? 'groq'
        : 'openai';
    observed.push(provider);

    if (provider === 'gemini') {
      assert.equal((body.generationConfig as Record<string, unknown>).responseMimeType, 'application/json');
    } else {
      assert.deepEqual(body.response_format, { type: 'json_object' });
    }

    return new Response(JSON.stringify(providerResponse(provider)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    for (const provider of providers) {
      const result = await runLlmTask({
        task: 'deep_report',
        prompt: 'Return a JSON object with an empty criterionResults array.',
        fallbackResult: '{}',
        preferredProvider: provider,
        requirements: {
          reasoning: true,
          structuredOutput: true,
          priority: 'quality',
          providerAllowlist: [provider],
        },
        maxProviderAttempts: 1,
      });

      assert.equal(result.ok, true, `${provider} must accept its structured-output response`);
      assert.equal(result.provider, provider);
      assert.deepEqual(JSON.parse(result.result), {
        criterionResults: [],
        retainedAssumptions: [],
        rejectedAssumptions: [],
        missingVariables: [],
      });
    }
    assert.deepEqual(observed, providers);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of previousValues) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
