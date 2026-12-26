/** Compatibility adapter: a narrative is a supplied signal, not a measured mind. */
export class CognitiveTwin {
 static async extractSeed(text:string){
  return {
   detectedBiases:[] as string[],complexity:null,avoidanceScore:null,
   assessment:'UNASSESSED' as const,hasSuppliedNarrative:typeof text==='string'&&Boolean(text.trim()),
   boundary:'No calibrated instrument, independent observations or longitudinal contrast: lexical patterns do not diagnose cognition.',
  };
 }
}
