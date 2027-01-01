import { DOT_SCOPES, DOT_RESOURCE_PATH, DOT_ISSUER_PATH } from '@/integrations/mcp/dotChannelPolicy';
export const dynamic='force-dynamic';
export function GET(req:Request) {
  const origin=new URL(req.url).origin;
  return Response.json({resource:origin+DOT_RESOURCE_PATH,authorization_servers:[origin+DOT_ISSUER_PATH],bearer_methods_supported:['header'],scopes_supported:DOT_SCOPES},{headers:{'Cache-Control':'no-store'}});
}
