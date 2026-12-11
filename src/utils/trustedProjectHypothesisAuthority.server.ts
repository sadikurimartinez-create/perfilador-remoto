import {getInstitutionalAdminDb} from '@/lib/firebaseAdmin';
import {readPersistedAnalysisObjective} from '@/services/institutionalAnalysisObjective';
import {authorizeInstitutionalProjectAccess} from '@/services/institutionalProjectAccessService';
import type {AnalysisObjective} from '@/types/analysisObjective';
import { verifySession } from "@/utils/authCrypto";
import {
  adaptLegacyProjectHypothesis,
  getInstitutionalAnalysisPurpose,
  canProceedWithInstitutionalAnalysis,
  type CanonicalProjectHypothesis,
} from "@/utils/hypothesisGovernance";

type SessionIdentity = {
  username?: string;
  role?: string;
};

type PersistedProject = Record<string, unknown>;

export type TrustedHypothesisAuthorityResult =
  | {
      allowed: true;
      canonicalHypothesis: CanonicalProjectHypothesis|null;
      analysisObjective:AnalysisObjective|null;
      analysisPurpose:ReturnType<typeof getInstitutionalAnalysisPurpose>;
      project: PersistedProject;
      session: Required<Pick<SessionIdentity, "username">> & SessionIdentity;
    }
  | {
      allowed: false;
      status: 400 | 401 | 403 | 404 | 422 | 503;
      code:
        | "PROJECT_ID_REQUIRED"
        | "INVALID_SESSION"
        | "PROJECT_ACCESS_DENIED"
        | "PROJECT_NOT_FOUND"
        | "HUMAN_HYPOTHESIS_REQUIRED"
        | "PROJECT_READ_FAILED";
      message: string;
    };

export type TrustedHypothesisAuthorityDependencies = {
  verifySessionToken: (token: string) => SessionIdentity | null;
  readProject: (projectId: string) => Promise<PersistedProject | null>;
  readObjective?:(projectId:string)=>Promise<AnalysisObjective|null>;
  authorizeProject?:(projectId:string,token:string)=>Promise<boolean>;
};

const defaultDependencies: TrustedHypothesisAuthorityDependencies = {
  verifySessionToken: verifySession,
  readObjective:readPersistedAnalysisObjective,
  // This authority prepares an AI draft; official publication retains its separate GENERATE_REPORT boundary.
  authorizeProject:async(projectId,sessionToken)=>(await authorizeInstitutionalProjectAccess({projectId,sessionToken,action:"READ"})).allowed,
  async readProject(projectId) {
    const snapshot=await getInstitutionalAdminDb().collection("projects").doc(projectId).get();
    return snapshot.exists?snapshot.data()||null:null;
  },
};

export async function authorizeTrustedProjectHypothesis(input: {
  projectId: unknown;
  sessionToken: string | null | undefined;
  dependencies?: TrustedHypothesisAuthorityDependencies;
}): Promise<TrustedHypothesisAuthorityResult> {
  const projectId = typeof input.projectId === "string" ? input.projectId.trim() : "";
  if (!projectId) {
    return { allowed: false, status: 400, code: "PROJECT_ID_REQUIRED", message: "Se requiere un projectId válido." };
  }

  const dependencies = input.dependencies || defaultDependencies;
  const session = input.sessionToken ? dependencies.verifySessionToken(input.sessionToken) : null;
  if (!session?.username) {
    return { allowed: false, status: 401, code: "INVALID_SESSION", message: "Sesión inválida o expirada." };
  }

  if(dependencies.authorizeProject){try{if(!(await dependencies.authorizeProject(projectId,input.sessionToken!)))return {allowed:false,status:403,code:"PROJECT_ACCESS_DENIED",message:"No se confirmó el acceso al análisis de este expediente."};}catch{return {allowed:false,status:503,code:'PROJECT_READ_FAILED',message:'No se pudo comprobar el acceso al expediente.'};}}

  let project: PersistedProject | null;
  try {
    project = await dependencies.readProject(projectId);
  } catch {
    return { allowed: false, status: 503, code: "PROJECT_READ_FAILED", message: "No fue posible verificar el expediente persistido." };
  }
  if (!project) {
    return { allowed: false, status: 404, code: "PROJECT_NOT_FOUND", message: "El expediente solicitado no existe." };
  }

  if (!dependencies.authorizeProject && session.role === "USER" && project.createdBy !== session.username) {
    return { allowed: false, status: 403, code: "PROJECT_ACCESS_DENIED", message: "El usuario no tiene acceso al expediente solicitado." };
  }

  let analysisObjective:AnalysisObjective|null=null;
  try{analysisObjective=dependencies.readObjective?await dependencies.readObjective(projectId):null;}catch{return {allowed:false,status:503,code:'PROJECT_READ_FAILED',message:'No se pudo comprobar el objetivo del análisis persistido.'};}
  const canonicalHypothesis=analysisObjective?null:adaptLegacyProjectHypothesis({...project,id:projectId,projectId});
  const authoritativeProject={...project,id:projectId,projectId,analysisObjective,analysisObjectiveStatus:'LOADED',canonicalHypothesis};
  const gate=canProceedWithInstitutionalAnalysis(authoritativeProject);
  if ((!analysisObjective && (!canonicalHypothesis || canonicalHypothesis.projectId !== projectId)) || !gate.allowed) {
    return {
      allowed: false,
      status: 422,
      code: "HUMAN_HYPOTHESIS_REQUIRED",
      message: "El expediente requiere un objetivo del análisis guardado por una persona antes de generar el perfil institucional.",
    };
  }

  return {
    allowed: true,
    canonicalHypothesis,
    analysisObjective,analysisPurpose:getInstitutionalAnalysisPurpose(authoritativeProject),
    project:authoritativeProject,
    session: { ...session, username: session.username },
  };
}
