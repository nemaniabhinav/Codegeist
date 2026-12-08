import './style.css'
import { getProject, getVersions, getReleaseIssues } from '../src/jira.js'
import { analyzeIssues } from '../src/rules.js'

const root = document.querySelector('#app')
const state = { project: null, versions: [], selected: '', result: null, error: '', loading: true, analyzing: false, query: '', filter: 'all' }
const el = (tag, text, className) => { const node = document.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node }
const add = (parent, ...children) => { parent.append(...children.filter(Boolean)); return parent }
const button = (label, callback, className) => { const node = el('button', label, className); node.type = 'button'; node.addEventListener('click', callback); return node }
const issueLink = issue => {
  if (!state.project.site || !/^[A-Za-z][A-Za-z0-9_]*-\d+$/.test(issue.key)) return el('strong', issue.key)
  const link = el('a', issue.key); link.href = `${state.project.site}/browse/${encodeURIComponent(issue.key)}`; link.target = '_blank'; link.rel = 'noopener noreferrer'; return link
}
function metric(label, value, detail) { return add(el('div', null, 'metric'), el('small', label), el('strong', value), el('p', detail)) }
function renderFinding(finding) {
  const { issue, dependency } = finding
  const card = el('article', null, 'finding')
  const summary = typeof issue.fields.summary === 'string' ? issue.fields.summary : 'Summary unavailable'
  add(card, add(el('div', null, 'finding-tags'), el('span', `${finding.severity} priority`, 'tag'), el('span', `${finding.confidence} evidence confidence`, 'tag unknown'), el('span', finding.state === 'unknown' ? 'Status unknown' : 'Needs verification', 'tag unknown')), el('h3', finding.title), el('p', summary), el('p', finding.explanation))
  const evidence = el('div', null, 'evidence')
  if (dependency) add(evidence, issueLink(issue), el('span', 'is blocked by'), issueLink(dependency), el('span', `· ${finding.status}`))
  else add(evidence, issueLink(issue), el('span', `· ${finding.status}`), el('span', `· Target date: ${finding.releaseDate}`))
  add(card, evidence, el('p', `Source: Jira ${dependency ? 'issue link and statuses' : 'release date and issue status'} · Issue owner: ${issue.fields.assignee?.displayName || 'Unassigned or unavailable'}.`), add(el('p', null, 'next-step'), el('strong', 'Next step: '), document.createTextNode(finding.next)))
  return card
}
function renderFindings(container) {
  const { findings, checkedAt } = state.result
  const search = state.query.trim().toLowerCase()
  const visible = findings.filter(finding => {
    const matchesFilter = state.filter === 'all' || finding.type === state.filter || (state.filter === 'unknown' && finding.state === 'unknown')
    return matchesFilter && [finding.title, finding.issue.key, finding.issue.fields.summary, finding.dependency?.key].some(value => typeof value === 'string' && value.toLowerCase().includes(search))
  })
  container.replaceChildren()
  add(container, el('p', `${visible.length} of ${findings.length} findings shown · Checked ${checkedAt}. Priority is rule-based, not a prediction. Evidence confidence reflects availability of the Jira statuses, not certainty of impact.`))
  if (!visible.length) container.append(el('div', findings.length ? 'No findings match these filters.' : 'No findings were identified in visible issues. Other risks and inaccessible issues may exist.', 'empty'))
  for (const finding of visible) container.append(renderFinding(finding))
}
function render() {
  root.replaceChildren()
  const main = el('main'); root.append(main)
  add(main, add(el('header', null, 'top'), add(el('div', null, 'brand'), el('span', '≋ '), document.createTextNode('ShipSignal')), el('span', 'Jira project · live data', 'pill')))
  add(main, add(el('div', null, 'intro'), el('div', 'Release intelligence', 'eyebrow'), el('h1', 'Know what is blocking your release.'), el('p', 'Investigate release issues using your own Jira permissions.')))
  if (state.loading) { const status = el('p', 'Loading project and releases…'); status.setAttribute('role', 'status'); main.append(status); return }
  if (state.error) { const notice = el('div', null, 'error'); notice.setAttribute('role', 'alert'); add(notice, el('p', state.error), button('Try again', () => state.project ? analyze() : initialize())); main.append(notice) }
  if (!state.project) return
  const controls = el('section', null, 'controls')
  const select = document.createElement('select'); select.id = 'release'; select.setAttribute('aria-label', 'Release')
  if (!state.versions.length) select.append(new Option('No releases found', ''))
  for (const version of state.versions) select.append(new Option(`${version.name}${version.released ? ' · released' : ''}${version.date ? ` · ${version.date}` : ''}`, version.id))
  select.value = state.selected; select.disabled = !state.versions.length || state.analyzing
  select.addEventListener('change', () => { state.selected = select.value; state.result = null; state.error = ''; state.query = ''; state.filter = 'all'; render() })
  const analyzeButton = button(state.analyzing ? 'Analyzing…' : 'Analyze release', analyze, 'primary'); analyzeButton.disabled = !state.selected || state.analyzing
  const refreshButton = button('Refresh releases', initialize); refreshButton.disabled = state.analyzing
  add(controls, add(el('label', `Release in ${state.project.key}`), select), analyzeButton, refreshButton)
  main.append(controls)
  main.append(el('div', 'Jira access is limited to what you can see. Missing or inaccessible records are not proof of readiness. Confluence, Bitbucket, and persistent triage are not yet implemented.', 'notice'))
  if (state.analyzing) { const status = el('p', 'Reading Jira issues and evaluating release risks…'); status.setAttribute('role', 'status'); main.append(status) }
  if (!state.result) { if (!state.analyzing) main.append(el('p', state.versions.length ? 'Choose a release and run an analysis.' : 'No non-archived Jira releases were returned for this project.')); return }
  const { issues, complete, findings } = state.result
  const open = findings.filter(finding => finding.state === 'open').length
  const unknown = findings.length - open
  const summary = el('div', null, 'summary')
  add(summary, metric('Readiness', open ? 'Attention needed' : 'Not established', open ? 'Potential risks need verification' : 'No readiness guarantee'), metric('Findings', String(findings.length), `${unknown} with unknown status`), metric('Issues inspected', String(issues.length), complete ? 'Search completed' : 'Partial results · limit reached'))
  main.append(summary)
  if (!complete) main.append(el('div', 'Analysis was limited to 1,000 visible issues. Other findings may exist.', 'notice'))
  const section = el('section', null, 'panel'); section.append(el('h2', 'Release findings'))
  const filters = el('div', null, 'filters')
  const searchLabel = el('label', 'Search findings'); const search = document.createElement('input'); search.type = 'search'; search.placeholder = 'Issue key or summary'; search.value = state.query; searchLabel.append(search)
  const filterLabel = el('label', 'Finding type'); const filter = document.createElement('select')
  for (const [value, label] of [['all', 'All findings'], ['dependency', 'Blocking dependencies'], ['overdue', 'Past target date'], ['unknown', 'Status unknown']]) filter.append(new Option(label, value))
  filter.value = state.filter; filterLabel.append(filter)
  const results = el('div'); results.setAttribute('aria-live', 'polite')
  search.addEventListener('input', () => { state.query = search.value; renderFindings(results) })
  filter.addEventListener('change', () => { state.filter = filter.value; renderFindings(results) })
  add(filters, searchLabel, filterLabel); add(section, filters, results); renderFindings(results); main.append(section)
  main.append(el('footer', 'ShipSignal for Jira · Read-only analysis. Data is not saved or modified.'))
}
async function initialize() {
  state.loading = true; state.error = ''; state.result = null; render()
  try { state.project = await getProject(); state.versions = await getVersions(state.project.id); state.selected = state.versions[0]?.id || '' }
  catch (error) { state.project = null; state.error = error instanceof Error ? error.message : 'Could not load Jira project.' }
  finally { state.loading = false; render() }
}
async function analyze() {
  if (!state.project || !state.selected || state.analyzing) return
  state.analyzing = true; state.error = ''; state.result = null; render()
  try {
    const release = state.versions.find(version => version.id === state.selected)
    const data = await getReleaseIssues(state.project.id, state.selected)
    state.result = { ...data, findings: analyzeIssues(data.issues, { releaseDate: release?.date }), checkedAt: new Date().toLocaleString() }
  } catch (error) { state.error = error instanceof Error ? error.message : 'Analysis failed.' }
  finally { state.analyzing = false; render() }
}
initialize()
