/** Explicit local policy for the public native GitHub CLI client. Do not treat
 * arbitrary CIMD URLs as trusted client identities or let metadata grant scopes. */
export const COPILOT_CIMD_CLIENT_ID='https://github.com/copilot/cli/client-metadata.json';
const redirectAllowlist=['http://127.0.0.1/','http://127.0.0.1/callback'] as const;
const scopes=['observe','studio:read'] as const;
const object=(x:unknown):Record<string,unknown>=>x&&typeof x==='object'&&!Array.isArray(x)?x as Record<string,unknown>:{};

export function parseCopilotCimd(input:unknown){
 const md=object(input);
 if(md.client_id!==COPILOT_CIMD_CLIENT_ID||md.application_type!=='native'||md.token_endpoint_auth_method!=='none'
   ||!Array.isArray(md.grant_types)||!md.grant_types.includes('authorization_code')
   ||!Array.isArray(md.response_types)||!md.response_types.includes('code')
   ||!Array.isArray(md.redirect_uris)||!md.redirect_uris.length
   ||!md.redirect_uris.every(x=>typeof x==='string'&&(redirectAllowlist as readonly string[]).includes(x)))return null;
 return {clientId:COPILOT_CIMD_CLIENT_ID,name:'GitHub Copilot CLI (CIMD)',redirectUris:[...new Set<string>(md.redirect_uris)],
  allowedScopes:[...scopes],audience:'TRUSTED_MULTI_USER' as const,ownerId:null,source:'copilot_cimd' as const};
}

/** The only allowed variation from GitHub's declared URI is the TCP port.
 * Lexical matching avoids URL normalization, userinfo, encoded path and
 * alternate loopback host confusions. */
export function isCopilotLoopbackRedirect(uri:string,registered:readonly string[]){
 const m=/^http:\/\/127\.0\.0\.1(?::([1-9][0-9]{0,4}))?(\/(?:callback)?)$/.exec(uri);
 if(!m||m[1]&&Number(m[1])>65535)return false;
 return registered.includes('http://127.0.0.1'+m[2]);
}
export function copilotResourceScope(origin:string,resource?:string|null){
 return resource===origin+'/api/mcp/authenticated'?'observe':resource===origin+'/api/mcp/studio'?'studio:read':null;
}
export function copilotCodeScopesAllowed(stored:unknown,origin:string,resource?:string|null){
 if(!Array.isArray(stored)||stored.length!==1||!(scopes as readonly string[]).includes(stored[0]))return false;
 return !resource || copilotResourceScope(origin,resource)===stored[0];
}
