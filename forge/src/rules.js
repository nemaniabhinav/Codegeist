const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/

function statusCategory(issue) {
  const category = issue?.fields?.status?.statusCategory?.key
  return ['new', 'indeterminate', 'done'].includes(category) ? category : null
}

function releaseIsPastDue(releaseDate, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(releaseDate || '') || !(now instanceof Date) || Number.isNaN(now.valueOf())) return false
  const date = new Date(`${releaseDate}T00:00:00Z`)
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== releaseDate) return false
  return date.valueOf() < Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
}

export function analyzeIssues(issues, { releaseDate = null, now = new Date() } = {}) {
  const findings = []
  const seen = new Set()
  const overdue = releaseIsPastDue(releaseDate, now)
  const add = finding => {
    if (!seen.has(finding.id)) { seen.add(finding.id); findings.push(finding) }
  }
  for (const issue of issues) {
    if (!ISSUE_KEY.test(issue?.key || '') || !issue.fields) continue
    const issueStatus = statusCategory(issue)
    if (issueStatus === 'done') continue
    if (overdue) {
      add({
        id: `overdue:${issue.key}`, type: 'overdue', issue, state: issueStatus ? 'open' : 'unknown',
        severity: issueStatus ? 'High' : 'Medium', confidence: issueStatus ? 'High' : 'Low',
        status: issue.fields.status?.name || 'Unavailable', releaseDate,
        title: 'Release target has passed with work not marked done',
        explanation: issueStatus ? 'The release target date has passed and this issue is not marked done. Verify whether it remains in scope and whether the target date is current.' : 'The release target date has passed, but this issue has no usable status. Its completion cannot be established.',
        next: 'Confirm the issue status and release scope with the team; update the target date if plans changed.',
      })
    }
    if (!Array.isArray(issue.fields.issuelinks)) continue
    for (const link of issue.fields.issuelinks) {
      for (const [side, label] of [['inwardIssue', 'inward'], ['outwardIssue', 'outward']]) {
        const dependency = link?.[side]
        const relationship = link?.type?.[label]
        if (!ISSUE_KEY.test(dependency?.key || '') || typeof relationship !== 'string' || relationship.trim().toLowerCase() !== 'is blocked by') continue
        const dependencyStatus = statusCategory(dependency)
        if (dependencyStatus === 'done') continue
        const known = Boolean(issueStatus && dependencyStatus)
        add({
          id: `dependency:${issue.key}:${dependency.key}`, type: 'dependency', issue, dependency,
          state: known ? 'open' : 'unknown', severity: known ? 'High' : 'Medium', confidence: known ? 'High' : 'Low',
          status: dependency.fields?.status?.name || 'Unavailable',
          title: 'Release issue has an unresolved blocking dependency',
          explanation: known ? 'The release issue is linked to a blocking issue that is not marked done. Verify the relationship and remaining work with the team.' : 'A blocking relationship exists, but an issue status is unavailable. Its effect on the release cannot be determined.',
          next: 'Confirm the dependency is still relevant and coordinate the remaining work with its owner.',
        })
      }
    }
  }
  return findings
}
