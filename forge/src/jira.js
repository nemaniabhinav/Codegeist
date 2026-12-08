import { requestJira, view } from '@forge/bridge'

async function getJson(path, options) {
  const response = await requestJira(path, options)
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('Jira denied access. Check your project permissions and app scopes, then retry.')
    throw new Error(`Jira request failed (${response.status}). Try again or check the app configuration.`)
  }
  return response.json()
}

export async function getProject() {
  const context = await view.getContext()
  const project = context?.extension?.project
  if (!/^\d+$/.test(String(project?.id ?? ''))) throw new Error('Open ShipSignal from a Jira project to load its releases.')
  let site = null
  try {
    const url = new URL(context.siteUrl)
    if (url.protocol === 'https:') site = url.origin
  } catch { /* Jira links remain unavailable if the host does not supply a valid site URL. */ }
  return { id: String(project.id), key: String(project.key || project.id), site }
}

export async function getVersions(projectId) {
  if (!/^\d+$/.test(projectId)) throw new Error('Invalid project context.')
  const data = await getJson(`/rest/api/3/project/${encodeURIComponent(projectId)}/versions`)
  if (!Array.isArray(data)) throw new Error('Jira returned an unexpected release list.')
  return data.filter(v => /^\d+$/.test(String(v?.id)) && typeof v.name === 'string' && !v.archived).map(v => ({ id: String(v.id), name: v.name, released: v.released === true, date: typeof v.releaseDate === 'string' ? v.releaseDate : null }))
}

export async function getReleaseIssues(projectId, versionId) {
  if (!/^\d+$/.test(projectId) || !/^\d+$/.test(versionId)) throw new Error('Invalid release selection.')
  const issues = []
  let token
  for (let page = 0; page < 10; page++) {
    const body = { jql: `project = ${projectId} AND fixVersion = ${versionId} ORDER BY updated DESC`, maxResults: 100, fields: ['summary', 'status', 'assignee', 'updated', 'issuelinks'] }
    if (token) body.nextPageToken = token
    const data = await getJson('/rest/api/3/search/jql', { method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!Array.isArray(data?.issues)) throw new Error('Jira returned an unexpected issue response.')
    issues.push(...data.issues)
    if (data.isLast === true) return { issues, complete: true }
    if (typeof data.nextPageToken !== 'string' || !data.nextPageToken || data.nextPageToken === token) throw new Error('Jira did not provide a usable pagination token. Analysis is incomplete.')
    token = data.nextPageToken
  }
  return { issues, complete: false }
}
