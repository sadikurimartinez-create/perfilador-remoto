// Refresh cache bindings to the exact existing report sources; no data or model calls.
const fs=require('fs'),path=require('path'),{createHash}=require('crypto');
const root=path.resolve(__dirname,'..'),target=path.join(root,'src/utils/documentClassificationContract.ts');
const current=fs.readFileSync(target,'utf8'),marker=current.indexOf('DOCUMENT_CLASSIFICATION_CONTRACT_SOURCES='),start=current.indexOf('[',marker),end=current.lastIndexOf('] as const;');
if(marker<0||start<0||end<start)throw Error('CLASSIFICATION_CONTRACT_MANIFEST_INVALID');
const sha=value=>createHash('sha256').update(value).digest('hex');
// Git exports source text with LF; Windows checkouts may use CRLF.
const paths=[...new Set([...JSON.parse(current.slice(start,end+1)).map(item=>item.path),
 'src/utils/institutionalDescriptiveCharts.ts','src/utils/institutionalEditorialPolish.ts',
 'src/utils/operationalTerritorialReading.ts','src/utils/institutionalTechnicalBacking.ts',
 'src/utils/institutionalNativeDataArchive.ts',
 'src/utils/technicalAnnexConsultationRenderer.ts',
 'src/services/perfiladorMultimodalSweep.ts','src/services/perfiladorOrderedContext.ts',
 'src/services/perfiladorDirectMultimodalContext.ts','src/services/perfiladorBoundedMultimodalExecution.ts',
 'src/services/perfiladorBoundedContext.ts','src/utils/perfiladorBudgetPolicy.ts',
 'src/utils/institutionalMultisourceConvergence.ts','src/services/perfiladorAiGovernance.ts','src/utils/perfiladorGovernanceSources.ts',
 'src/app/api/perfilador/assistant/route.ts',
 'src/utils/perfiladorCumulativeGovernance.ts',
 'src/utils/executiveCanonicalTerritorialMap.ts',
 'src/utils/institutionalExportRedaction.ts','src/services/institutionalVisualAuthorityService.ts','src/document-engine/ChartRenderer.ts',
 'src/prompts/doctrinaInvisible.ts','src/utils/operationalExecutiveProjection.ts','src/services/perfiladorMultimodalGeneration.ts','src/services/perfiladorContextGeneration.ts',
 'src/services/scinceStoredFreshness.ts','src/lib/scinceHumanContextActions.ts',
 'src/utils/canonicalCycleDocument.ts','src/utils/perfiladorAnalyticalBridge.ts',
 'src/utils/perfiladorCycleSourcePlan.ts','src/utils/perfiladorCycleControls.ts',
 'src/utils/canonicalCycleGrounding.ts',
 'src/utils/canonicalCyclePrivateDraft.ts',
 'src/utils/perfiladorInstitutionalCut.ts','src/services/perfiladorInstitutionalCutService.ts',
 'src/services/perfiladorIntelligenceCycleService.ts','src/services/perfiladorCycleDeliveryArtifact.ts',
 'src/utils/intelligenceJudgmentValidation.ts','src/utils/intelligenceEvidenceCrosswalk.ts',
 'src/prompts/institutionalExploitationPrompt.ts','src/types/perfiladorIntelligenceCycle.ts',
 'src/lib/diagnosticAiTransport.ts','src/lib/googleApiFailureDiagnostic.ts',
 'src/services/institutionalPrivateReviewSnapshot.ts','src/services/institutionalReportAdminRepository.ts','src/services/institutionalReportReviewContextService.ts',
 'src/utils/institutionalReviewValueCodec.ts',
 'src/utils/reportDocumentaryInventory.ts','src/utils/reportVisualCoverageError.ts',
 'src/services/institutionalReportSourceService.ts','src/services/institutionalDocumentaryOriginals.ts',
 'src/lib/googlePlaces.ts','src/lib/placesCircleClient.ts','src/lib/placesReviewAnalysis.ts','src/services/placesStudyCriteria.ts',
 'src/services/perfiladorCifaAcquisition.ts','src/services/perfiladorCifaSweep.ts','src/utils/perfiladorCifaPlan.ts','src/utils/urbanProviders.ts','src/utils/cifaExpandedProviders.ts',
 'src/lib/gdeltNativeFeeds.ts','src/lib/gdeltNativeQuery.ts','src/lib/gdeltRecoveryWindow.ts','src/lib/providers/sourceRegistry.ts','src/utils/cifaSearchScope.ts','src/utils/cifaAcquisition.ts','src/utils/externalProviderError.ts',
 'src/lib/gdeltStudyWindow.ts','src/lib/gdeltHistoricalQuery.ts','src/lib/gdeltHistoricalSearch.ts',
 'src/lib/gdeltMonthlyBudget.ts','src/lib/gdeltSourceCache.ts','src/lib/gdeltCacheScope.ts',
 'src/lib/rssAcquisition.ts','src/lib/cifaRssScope.ts','src/lib/cifaRssCollection.ts','src/lib/osintSources.ts','src/lib/newsRssSources.ts','src/services/perfiladorRssCapture.ts',
 'src/utils/rssReportSupport.ts',
 'src/services/perfiladorAutomaticProductService.ts','src/utils/perfiladorAutomaticProductDocument.ts','src/utils/reportReadyGovernance.ts',
 'src/services/perfiladorAutomaticReviewContext.ts',
 'src/services/perfiladorOptionalProposalRetirement.ts',
 'src/services/perfiladorCifaSourceInputs.ts',
 'src/services/perfiladorNativeWaSource.ts',
 'src/services/perfiladorPandillasCrossService.ts',
])].sort();
const sources=paths.map(file=>{const item={path:file};
 if(typeof item.path!=='string'||!item.path.startsWith('src/')||item.path.split('/').includes('..'))throw Error('CLASSIFICATION_CONTRACT_SOURCE_INVALID');
 const content=fs.readFileSync(path.join(root,item.path),'utf8').replace(/\r\n/g,'\n');
 return {path:item.path,sha256:sha(content)};
});
const digest=sha(JSON.stringify(sources));
fs.writeFileSync(target,'// Generated from the exact report source. Run node scripts/generate-document-classification-contract.cjs after a document contract change.\nexport const DOCUMENT_CLASSIFICATION_CONTRACT_SHA256='+JSON.stringify(digest)+';\nexport const DOCUMENT_CLASSIFICATION_CONTRACT_SOURCES='+JSON.stringify(sources,null,2)+' as const;\n');
console.log(JSON.stringify({status:'CLASSIFICATION_DOCUMENT_CONTRACT_REFRESHED',sources:sources.length}));
