import type { CurationSource, SourceEvaluation, CleanAnalyticalProfile, SiftingResult } from './sourceCuration';
import type { ExploitationOutput } from './intelligenceExploitation';
export const CYCLE_SCHEMA = 'PERFILADOR_INTELLIGENCE_CYCLE_V1' as const;
export const BRIDGE_SCHEMA = 'PERFILADOR_ANALYTICAL_CONCILIATION_V1' as const;
export type EvidenceCard = {
    id: string;
    source: CurationSource;
    nativeRef: string;
    originalSha256: string;
    inheritedHandling: number[];
    summary: string;
    place: string | null;
    sourceReference?:string;
    publishedAt?:string|null;
    acquiredAt?:string|null;
    nativeCaptureRefs?:string[];
    visualId?: string;
    visualCollection?: 'photos' | 'documents' | 'intelligence_cycle_evidence';
    limitation: string;
};
export type EvaluationChoice = {
    cardIds: string[];
    sourceReliability: 'A' | 'B' | 'C' | 'X';
    informationValidity: 1 | 2 | 4;
    handlingCode: 1 | 2 | 3 | 4 | 5;
    rationale: string;
    claimScope: string;
    spatial: 'IN_SCOPE' | 'OUT_OF_SCOPE';
    thematic: 'IN_SCOPE' | 'OUT_OF_SCOPE';
    temporal: 'IN_SCOPE' | 'OUT_OF_SCOPE';
    confirm: true;
};
export type EvaluationRecord = {
    id: string;
    inputFingerprint: string;
    choices: EvaluationChoice;
    actor: string;
    at: string;
};
export type AnalyticalBridge = {
    schema: typeof BRIDGE_SCHEMA;
    countingUnit: 'DOCUMENTARY_REFERENCES' | 'NATIVE_SOURCE_UNITS';
    inventoryCount: number;
    selectedCount: number;
    notSelectedCount: number;
    gate: SiftingResult;
    bundle: CleanAnalyticalProfile;
    sourceEvaluations: SourceEvaluation[];
};
export type IntelligenceCycle = {
    schema: typeof CYCLE_SCHEMA;
    id: string;
    projectId: string;
    version: number;
    revision?: number;
    updatedAt?: string;
    previousCycleId: string | null;
    state: 'PLANNING' | 'PENDING_REVIEW' | 'ACCEPTED' | 'EN_SEGUIMIENTO' | 'CLOSED' | 'REOPENED' | 'ESCALATED';
    inputFingerprint: string;
    taskingHash: string;
    taskingOverrideRef?: string;
    geographyRevision: string;
    createdBy: string;
    createdAt: string;
    analysis?: {
        output: ExploitationOutput;
        outputHash: string;
        bridgeRef: string;
        model: string;
        provider: string;
    };
    acceptance?: {
        actor: string;
        at: string;
        outputHash: string;
        rationale: string;
    };
    inherited?: {
        cycleId: string;
        closedGaps: GapResult[];
        priorJudgment: string;
        feedback?: Pick<FeedbackEvaluation, 'answersObjective' | 'actions' | 'lessons' | 'impactResult'>;
    };
};
export type DeliveryMode = 'EXECUTIVE' | 'BRIEFING' | 'SANITIZED' | 'TECHNICAL';
export type DeliveryControl = {
    schema: 'DISSEMINATION_CONTROL_V1';
    id: string;
    projectId: string;
    cycleId: string;
    packageId: string;
    packageHash: string;
    analysisHash: string;
    mode: DeliveryMode;
    recipient: {
        unit: string;
        position: string;
        purpose: string;
    };
    handlingCode: 1 | 2 | 3 | 4 | 5;
    classification: string;
    authorizedBy: string;
    authorizedAt: string;
    conditions: string;
    expiresAt: string;
    status: 'AUTHORIZED' | 'REVOKED';
    artifact?: {
        storagePath: string;
        sha256: string;
        sizeBytes: number;
        filename: string;
    };
    custodyReason: string | null;
    sourceRestrictions: number[];
};
export type ActionResult = {
    id: string;
    status: 'EXECUTED' | 'IN_PROGRESS' | 'MODIFIED' | 'NOT_ADOPTED';
    reason: string;
    evidenceRefs: string[];
};
export type GapResult = {
    id: string;
    result: 'CONFIRMED' | 'REFUTED' | 'OPEN';
    observation: string;
    evidenceRefs: string[];
};
export type ImpactObservation = {
    days: 15 | 30 | 60;
    observedOn: string;
    unit: string;
    baseline: {
        from: string;
        to: string;
        value: number;
        sourceRef: string;
    };
    followup: {
        from: string;
        to: string;
        value: number;
        sourceRef: string;
    };
    sameScope: boolean;
    coverageComparable: boolean;
    displacement: string;
    limitations: string;
};
export type FeedbackEvaluation = {
    releaseBasis?:{downloadId:string;at:string;artifactHash:string};
    schema: 'FEEDBACK_EVALUATION_V1';
    id: string;
    projectId: string;
    cycleId: string;
    deliveryId: string;
    actor: string;
    at: string;
    answersObjective: 'YES' | 'PARTIAL' | 'NO';
    timeliness: 'ON_TIME' | 'LATE';
    clarity: 1 | 2 | 3 | 4 | 5;
    actions: ActionResult[];
    gaps: GapResult[];
    impact: ImpactObservation | null;
    impactResult: {
        comparable: boolean;
        absoluteChange: number | null;
        percentChange: number | null;
        causalAttribution: false;
        basis: 'ANALYST_DECLARED_WITH_DOCUMENT_REFERENCES';
    } | null;
    continuity: 'FOLLOW_UP' | 'CLOSE' | 'NEW_CYCLE' | 'ESCALATE';
    lessons: string;
};
