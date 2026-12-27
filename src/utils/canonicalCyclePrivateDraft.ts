import {institutionalExploitationOutputSchema} from '@/prompts/institutionalExploitationPrompt';
import {assertPromptSafe, exactObject, fail} from './intelligenceExploitationContract';

/** A private draft can be structurally valid yet analytically wrong. It is only
 * input to the bounded review, never an admitted or persistable judgment. The
 * final pass still runs the unchanged clean contract and all grounding guards. */
export function parseCanonicalCyclePrivateDraft(text: string): unknown {
  if (Buffer.byteLength(text, 'utf8') > 256 * 1024) fail('CYCLE_PRIVATE_DRAFT_INVALID');
  const value: unknown = JSON.parse(text.replace(/```json|```/g, '').trim());
  const check = (schema: any, item: unknown): void => {
    if (item === null && schema.nullable === true) return;
    if (schema.type === 'OBJECT') {
      exactObject(item, Object.keys(schema.properties));
      for (const [key, child] of Object.entries(schema.properties)) check(child, item[key]);
    } else if (schema.type === 'ARRAY') {
      if (!Array.isArray(item) || item.length > 100) fail('CYCLE_PRIVATE_DRAFT_INVALID');
      item.forEach(child => check(schema.items, child));
    } else if (schema.type === 'STRING') {
      if (typeof item !== 'string' || !item.trim() || item.length > 8000 || schema.enum && !schema.enum.includes(item)) fail('CYCLE_PRIVATE_DRAFT_INVALID');
    } else fail('CYCLE_PRIVATE_DRAFT_INVALID');
  };
  check(institutionalExploitationOutputSchema(), value);
  assertPromptSafe(value);
  return value;
}
