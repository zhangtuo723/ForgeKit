import { success } from '@/lib/api'
import { handleWorkbenchAgent } from '@/lib/workbench-agent'
import { getDirectorAgentResources, parseAgentResourceOptions } from '@/lib/director/agent-resources'

export const runtime = 'nodejs'

/** Shared render resources; a read-only workbench key is sufficient. */
export async function GET(request: Request) {
  return handleWorkbenchAgent(request, async () => success(
    getDirectorAgentResources(parseAgentResourceOptions(new URL(request.url).searchParams)),
  ))
}
