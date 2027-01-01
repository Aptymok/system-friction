import { DOT_SCOPES,DOT_ISSUER_PATH } from '@/integrations/mcp/dotChannelPolicy';
import { isSfiOAuthRefreshEnabled } from '@/integrations/auth/oauthConfig';
export const dynamic='force-dynamic';
export function GET(req:Request){
 const issuer=new URL(req.url).origin+DOT_ISSUER_PATH;
 return Response.json({issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',registration_endpoint:issuer+'/register',
 response_types_supported:['code'],grant_types_supported:isSfiOAuthRefreshEnabled()?['authorization_code','refresh_token']:['authorization_code'],
 ...(isSfiOAuthRefreshEnabled()?{revocation_endpoint:new URL(req.url).origin+'/api/oauth/revoke'}:{}),
 token_endpoint_auth_methods_supported:['none','client_secret_basic','client_secret_post'],client_id_metadata_document_supported:true,
 code_challenge_methods_supported:['S256'],scopes_supported:DOT_SCOPES,authorization_response_iss_parameter_supported:true},{headers:{'Cache-Control':'no-store'}});
}
