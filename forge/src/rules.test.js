import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeIssues } from './rules.js'

const issue = (category = 'indeterminate', dependencyCategory = 'indeterminate', relation = 'is blocked by') => ({ key: 'REL-1', fields: { status: { statusCategory: { key: category } }, issuelinks: [{ type: { inward: relation }, inwardIssue: { key: 'REL-2', fields: { status: dependencyCategory ? { name: 'In progress', statusCategory: { key: dependencyCategory } } : undefined } } }] } })
const past = { releaseDate: '2026-10-29', now: new Date('2026-10-30T12:00:00Z') }

test('reports an unfinished blocking dependency with source evidence', () => { const finding = analyzeIssues([issue()])[0]; assert.equal(finding.state, 'open'); assert.equal(finding.type, 'dependency'); assert.equal(finding.dependency.key, 'REL-2'); assert.equal(finding.confidence, 'High') })
test('does not report resolved issues or dependencies', () => { assert.equal(analyzeIssues([issue('done')]).length, 0); assert.equal(analyzeIssues([issue('indeterminate', 'done')]).length, 0) })
test('does not reverse blocking links', () => assert.equal(analyzeIssues([issue('indeterminate', 'indeterminate', 'blocks')]).length, 0))
test('supports outward blocking links', () => { const value = issue(); value.fields.issuelinks = [{ type: { outward: 'is blocked by' }, outwardIssue: { key: 'REL-3', fields: { status: { statusCategory: { key: 'new' } } } } }]; assert.equal(analyzeIssues([value])[0].dependency.key, 'REL-3') })
test('treats absent or unrecognized status as unknown', () => { assert.equal(analyzeIssues([issue('indeterminate', null)])[0].state, 'unknown'); assert.equal(analyzeIssues([issue('indeterminate', 'other')])[0].state, 'unknown'); const value = issue(); delete value.fields.status; assert.equal(analyzeIssues([value])[0].state, 'unknown') })
test('flags unresolved issues after release date', () => { const finding = analyzeIssues([issue()], past).find(value => value.type === 'overdue'); assert.equal(finding.state, 'open'); assert.equal(finding.releaseDate, '2026-10-29') })
test('does not treat today, a future date, missing or invalid dates as overdue', () => { for (const releaseDate of ['2026-10-30', '2026-10-31', null, '2026-02-30']) assert.equal(analyzeIssues([issue()], { ...past, releaseDate }).some(value => value.type === 'overdue'), false) })
test('does not flag completed issues after release date', () => assert.equal(analyzeIssues([issue('done')], past).length, 0))
test('marks overdue issues with missing status unknown', () => { const value = issue(); delete value.fields.status; assert.equal(analyzeIssues([value], past).find(finding => finding.type === 'overdue').state, 'unknown') })
test('deduplicates repeated dependency links', () => { const value = issue(); value.fields.issuelinks.push(value.fields.issuelinks[0]); assert.equal(analyzeIssues([value]).length, 1) })
test('does not crash or link malformed issue data', () => assert.deepEqual(analyzeIssues([null, { key: 'A', fields: {} }]), []))
