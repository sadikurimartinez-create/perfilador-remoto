import 'server-only';
import { Session } from 'node:inspector/promises';

/** Reclaim completed renderer working sets before starting the next large artifact.
 * The session is in-process only: no inspector listener or heap snapshot is opened.
 */
export async function releaseInstitutionalReportWorkingMemory(memoryBudgetBytes = 768 * 1024 * 1024): Promise<void> {
  if (process.memoryUsage().rss < memoryBudgetBytes) return;
  const session = new Session();
  try {
    session.connect();
    await session.post('HeapProfiler.collectGarbage');
  } finally {
    session.disconnect();
  }
}
