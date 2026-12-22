import 'server-only';

export type NoKeyFeedResult = {
  url: string;
  title?: string;
  snippet?: string;
  publishedAt?: string | null;
};

export type NoKeyFeedResponse = {
  results: NoKeyFeedResult[];
  warnings: string[];
};

type CachedFeed = {
  expiresAt: number;
  body: string;
};

const CACHE_TTL_MS = 15 * 60 * 1000;
const feedCache = new Map<string, CachedFeed>();

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function decodeXml(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tag(block: string, name: string) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
  return match ? decodeXml(match[1]) : '';
}

function rawTag(block: string, name: string) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i'));
  return match?.[1]?.trim() ?? '';
}

function sourceUrl(block: string) {
  const match = block.match(/<source\s+[^>]*url=["']([^"']+)["'][^>]*>/i);
  return match?.[1]?.trim() ?? '';
}

function atomLink(block: string) {
  const match = block.match(/<link\s+[^>]*href=["']([^"']+)["'][^>]*\/?\s*>/i);
  return match?.[1]?.trim() ?? '';
}

function validHttpUrl(value: string) {
  return /^https?:\/\//i.test(value);
}

function parseRss(xml: string, provider: string): NoKeyFeedResult[] {
  const itemBlocks = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].map((match) => match[0]);
  const entryBlocks = [...xml.matchAll(/<entry\b[\s\S]*?<\/entry>/gi)].map((match) => match[0]);
  const blocks = itemBlocks.length ? itemBlocks : entryBlocks;

  return blocks.map((block) => {
    const title = tag(block, 'title');
    const directLink = decodeXml(rawTag(block, 'link')) || atomLink(block);
    const publisherUrl = sourceUrl(block);
    const link = validHttpUrl(directLink) ? directLink : publisherUrl;
    const description = tag(block, 'description') || tag(block, 'summary') || tag(block, 'content');
    const publisher = tag(block, 'source');
    const publishedAt = tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated') || null;

    return {
      url: link,
      title,
      snippet: [description, publisher ? `Fuente RSS: ${publisher}` : '', `Índice gratuito: ${provider}`]
        .filter(Boolean)
        .join('\n'),
      publishedAt,
    };
  }).filter((item) => validHttpUrl(item.url) && Boolean(item.title));
}

async function fetchFeed(url: string) {
  const cached = feedCache.get(url);
  if (cached && cached.expiresAt > Date.now()) return cached.body;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18_000);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
        'User-Agent': 'Mozilla/5.0 (compatible; SystemFrictionInstitute/1.0; +https://systemfriction.org)',
      },
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'follow',
    });
    if (!response.ok) throw new Error(`http_${response.status}`);
    const body = await response.text();
    if (!body.trim()) throw new Error('empty_feed');
    feedCache.set(url, { expiresAt: Date.now() + CACHE_TTL_MS, body });
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

function googleNewsUrl(query: string, locale: 'US'|'MX') {
  const url = new URL('https://news.google.com/rss/search');
  url.searchParams.set('q', query.slice(0, 380));
  url.searchParams.set('hl', locale === 'US' ? 'en-US' : 'es-419');
  url.searchParams.set('gl', locale);
  url.searchParams.set('ceid', locale === 'US' ? 'US:en' : 'MX:es-419');
  return url.toString();
}

function bingNewsUrl(query: string, locale: 'US'|'MX') {
  const url = new URL('https://www.bing.com/news/search');
  url.searchParams.set('q', query.slice(0, 380));
  url.searchParams.set('format', 'rss');
  url.searchParams.set('setlang', locale === 'US' ? 'en-us' : 'es-mx');
  return url.toString();
}

async function queryProvider(provider: 'bing_news_rss' | 'google_news_rss', query: string, locale: 'US'|'MX') {
  const url = provider === 'bing_news_rss' ? bingNewsUrl(query, locale) : googleNewsUrl(query, locale);
  const xml = await fetchFeed(url);
  return parseRss(xml, provider);
}

function dedupe(results: NoKeyFeedResult[]) {
  const seen = new Set<string>();
  const output: NoKeyFeedResult[] = [];
  for (const result of results) {
    const key = `${result.url}|${result.title ?? ''}`.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      output.push(result);
    }
  }
  return output;
}

export async function runNoKeyNewsFeeds(queries: string[], locale: 'US'|'MX' = 'MX'): Promise<NoKeyFeedResponse> {
  const warnings: string[] = [];
  const results: NoKeyFeedResult[] = [];
  const queryBudget = queries.filter(Boolean).slice(0, 3);

  for (let index = 0; index < queryBudget.length; index += 1) {
    const query = queryBudget[index];

    for (const provider of ['bing_news_rss', 'google_news_rss'] as const) {
      try {
        const items = await queryProvider(provider, query, locale);
        results.push(...items.slice(0, 12));
        if (!items.length) warnings.push(`${provider}_query_${index + 1}_no_results`);
      } catch (error) {
        warnings.push(`${provider}_query_${index + 1}_failed:${error instanceof Error ? error.message : 'unknown'}`);
      }
      await delay(250);
    }
  }

  return {
    results: dedupe(results).slice(0, 48),
    warnings,
  };
}

export type NycDemandNotice = { organization:string; title:string; url:string; publishedAt:string|null; dueDate:string; description:string; noticeType:string; pin:string|null };
/** Read only a bounded set of official City Record solicitations. No credentials or purchase action. */
export async function readNycDemandNotices(now = new Date()): Promise<{notices:NycDemandNotice[];warnings:string[]}> {
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  const start=new Date(now.getTime()-60*86400000).toISOString().slice(0,10);
  const url=new URL('https://data.cityofnewyork.us/resource/dg92-zbpx.json');
  url.searchParams.set('$select','request_id,agency_name,short_title,type_of_notice_description,due_date,start_date,pin,additional_description_1');
  const terms=['research','evaluation','audit','risk','data','governance','technology','analysis','advisory','artificial intelligence','customer experience'];
  url.searchParams.set('$where',`section_name = 'Procurement' AND type_of_notice_description = 'Solicitation' AND start_date >= '${start}T00:00:00' AND due_date >= '${today}T00:00:00' AND (${terms.map(term=>`lower(short_title) like '%${term}%'`).join(' OR ')})`);
  url.searchParams.set('$order','due_date ASC,request_id ASC');
  url.searchParams.set('$limit','35');
  try {
    const response=await fetch(url,{signal:AbortSignal.timeout(12_000),cache:'no-store',headers:{Accept:'application/json'}});
    if(!response.ok)throw Error('http_'+response.status);
    const body=await response.json() as unknown;
    if(!Array.isArray(body))throw Error('unexpected_response');
    const seen=new Set<string>();
    const notices:NycDemandNotice[]=[];
    for(const row of body.slice(0,35)){
      const id=String(row.request_id??''); const organization=String(row.agency_name??'').trim();
      const title=decodeXml(String(row.short_title??'')); const dueDate=String(row.due_date??'');
      if(!/^\d{1,14}$/.test(id)||!organization||!title||!/^\d{4}-\d{2}-\d{2}T/.test(dueDate)||dueDate.slice(0,10)<today||row.type_of_notice_description!=='Solicitation'||seen.has(id))continue;
      seen.add(id);
      notices.push({organization,title,url:'https://a856-cityrecord.nyc.gov/RequestDetail/'+id,publishedAt:typeof row.start_date==='string'?row.start_date:null,dueDate,description:decodeXml(String(row.additional_description_1??'')).slice(0,3500),noticeType:'Solicitation',pin:typeof row.pin==='string'?row.pin:null});
    }
    return {notices,warnings:notices.length?[]:['City Record: no matching solicitation records in the bounded query; no inference of absent demand.']};
  } catch(error) {return {notices:[],warnings:['City Record source unavailable: '+(error instanceof Error?error.message:'unknown')]};}
}
