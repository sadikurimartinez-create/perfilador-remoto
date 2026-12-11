/** Presentation policy of the existing institutional document engine; source models remain reserved. */
export const INSTITUTIONAL_DETAIL_CHAPTER:Record<string,string>={
 'canonical-geography':'territorial-situation','territorial-sources':'territorial-situation',scince:'territorial-situation',denue:'territorial-situation',
 'evidence-inventory':'key-evidence','field-photographs':'key-evidence','street-view':'key-evidence','temporal-comparisons':'key-evidence',
 'findings-matrix':'priority-findings',incidence:'multisource-analysis',osint:'multisource-analysis','gang-intelligence':'multisource-analysis','denue-analytical':'multisource-analysis','multisource-correlation':'multisource-analysis',
 'prospective-products':'prospective-analysis','hypothesis-history':'initial-hypothesis',
};
export function institutionalContentKey(text:string){return text.replace(/^(?:Hipótesis inicial|Hipótesis vigente):\s*/i,'').replace(/\s+/g,' ').trim();}

export const INSTITUTIONAL_EDITORIAL_CHAPTERS=[['hypothesis-trace','0. Hipótesis inicial y trazabilidad'],['territory','1. Contexto territorial'],['hypothesis-status','2. Hipótesis y estado analítico'],['maps','3. Análisis cartográfico'],['statistics','4. Perfil sociodemográfico y actividad económica'],['photos','5. Evidencia fotográfica'],['streetview','6. Street View y comparación temporal'],['osint','7. Fuentes abiertas'],['gangs','8. Contexto documental de Pandillas'],['integration','9. Integración y contraste de fuentes'],['conclusions','10. Conclusiones y recomendaciones'],['method','Fuentes, método y limitaciones']] as const;

export const INSTITUTIONAL_EDITORIAL_DETAIL_CHAPTER:Record<string,string>={'canonical-geography':'territory','territorial-sources':'statistics',scince:'statistics',denue:'statistics','evidence-inventory':'photos','field-photographs':'photos','street-view':'streetview','temporal-comparisons':'streetview','findings-matrix':'integration',incidence:'integration',osint:'osint','gang-intelligence':'gangs','denue-analytical':'integration','multisource-correlation':'integration','prospective-products':'integration','hypothesis-history':'hypothesis-trace','technical-traceability':'method','sources-limitations':'method'};
