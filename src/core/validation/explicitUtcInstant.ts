/**
 * PostgREST serializes timestamptz with an explicit offset and up to six
 * fractional digits. Compare integer microseconds, not JS's rounded Date.
 * Reject timezone-less, impossible calendar dates, leap seconds and precision
 * beyond the database's timestamp resolution instead of guessing.
 */
export function parseExplicitUtcInstant(value:unknown):{microseconds:bigint;canonical:string}|null{
 if(typeof value!=='string')return null;
 const m=/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
 if(!m||m[1].startsWith('0000')||m[3]==='-00:00')return null;
 const base=Date.parse(m[1]+'Z');
 if(!Number.isFinite(base)||new Date(base).toISOString().slice(0,19)!==m[1])return null;
 const zone=m[3];let offset=0;
 if(zone!=='Z'){
  const hours=Number(zone.slice(1,3)),minutes=Number(zone.slice(4,6));
  if(hours>14||minutes>59||(hours===14&&minutes!==0))return null;
  offset=(zone[0]==='-'?-1:1)*(hours*60+minutes);
 }
 const millis=base-offset*60000,utcDate=new Date(millis).toISOString();
 if(!/^\d{4}-/.test(utcDate)||utcDate.startsWith('0000'))return null;
 const fraction=(m[2]??'').padEnd(6,'0');
 return {microseconds:BigInt(millis)*1000n+BigInt(fraction),canonical:utcDate.slice(0,19)+'.'+fraction+'Z'};
}

/** A calendar date carries no time of day or timezone. Validate without
 * upgrading it to an observed instant. */
export function isIsoCalendarDate(value:unknown):value is string {
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&parseExplicitUtcInstant(value+'T00:00:00Z')!==null;
}
