'use client';
import { isIntelligenceTasking, validTaskingBindings, validateTaskingPayload } from '@/utils/intelligenceTasking';
import type { TaskingBindings, TaskingPayload, TaskingProposal, TaskingState } from '@/types/intelligenceTasking';
import {safeTaskingFieldErrors} from '@/utils/taskingFieldValidation';
async function request(projectId: string, method: string, body?: unknown, signal?: AbortSignal, proposal = false) {
  const response = await fetch(`/api/expedientes/${encodeURIComponent(projectId)}/intelligence-tasking${proposal ? '/proposal' : ''}`, { method, cache: 'no-store', signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(proposal ? 110000 : 30000)]) : AbortSignal.timeout(30000), ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  if (!response.ok) { const data = await response.json().catch(() => null); const code=response.status===401?'TASKING_AUTH_REQUIRED':['TASKING_VERSION_CONFLICT','TASKING_SOURCE_CHANGED','TASKING_ACCESS_DENIED','TASKING_READ_ONLY','TASKING_INPUT_INVALID'].includes(data?.error)?data.error:'TASKING_REQUEST_NOT_CONFIRMED';throw Object.assign(Error(code),{fieldErrors:safeTaskingFieldErrors(data?.fieldErrors)}); }
  return response.json();
}
function checkedState(value: TaskingState, id: string): TaskingState {
  if (!value || value.project_id !== id || !['CURRENT', 'MISSING', 'STALE'].includes(value.status) || typeof value.writable !== 'boolean' || typeof value.objective_text !== 'string' || !Array.isArray(value.reasons) || !Number.isSafeInteger(value.head_version) || value.head_version < 0 || (value.expected_bindings !== null && !validTaskingBindings(value.expected_bindings)) || (value.current !== null && (!isIntelligenceTasking(value.current) || value.current.project_id !== id || value.current.version !== value.head_version)) || (value.status === 'CURRENT' && !value.current) || (value.current === null && value.head_version !== 0)) throw Error('TASKING_RESPONSE_INVALID');
  if (value.current) validateTaskingPayload(value.current.payload,new Date(),value.current.schema);
  return value;
}
export async function readIntelligenceTasking(id: string, signal?: AbortSignal) { return checkedState(await request(id, 'GET', undefined, signal), id); }
export async function confirmIntelligenceTasking(id: string, payload: TaskingPayload, state: TaskingState, signal?: AbortSignal) {
  const value = checkedState(await request(id, 'PUT', { payload, expectedVersion: state.head_version, expectedBindings: state.expected_bindings, confirm: true }, signal), id);
  if (value.status !== 'CURRENT' || !value.current) throw Error('TASKING_CONFIRMATION_NOT_RECEIVED'); return value;
}
export async function suggestIntelligenceTasking(id: string, draft: TaskingPayload, state: TaskingState, signal?: AbortSignal): Promise<TaskingProposal> {
  const proposal = await request(id, 'POST', { draft, expectedVersion: state.head_version, expectedBindings: state.expected_bindings as TaskingBindings }, signal, true);
  if (proposal?.origin !== 'AI_SUGGESTION' || proposal?.review_status !== 'PENDING_HUMAN_REVIEW' || typeof proposal.model !== 'string' || !Array.isArray(proposal.limitations) || proposal.limitations.some((v: unknown) => typeof v !== 'string') || !proposal.payload) throw Error('TASKING_PROPOSAL_INVALID');
  return { ...proposal, payload: validateTaskingPayload(proposal.payload) };
}
