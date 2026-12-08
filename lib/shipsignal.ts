export type Severity = 'Critical' | 'High' | 'Medium' | 'Low'
export type RiskStatus = 'Open' | 'Investigating' | 'Resolved' | 'Dismissed'
export type Evidence = { id: string; source: 'Jira' | 'Confluence' | 'Bitbucket'; title: string; excerpt: string; updated: string; relation: string }
export type Risk = { id: string; title: string; severity: Severity; confidence: 'High' | 'Medium' | 'Low'; status: RiskStatus; owner: string; summary: string; impact: string; next: string; evidence: string[]; source: string; verified: string }

export const evidence: Evidence[] = [
  { id:'PLAT-248', source:'Jira', title:'Complete SSO session migration', excerpt:'Status: Done. Acceptance criteria include validating session revocation across all identity providers.', updated:'Oct 24, 2026', relation:'Release requirement' },
  { id:'DEC-017', source:'Confluence', title:'Session revocation design decision', excerpt:'Open question: cross-provider session revocation has not yet been verified in the production-like environment.', updated:'Oct 25, 2026', relation:'Linked technical decision' },
  { id:'PLAT-261', source:'Jira', title:'Validate gateway rollback path', excerpt:'Status: In progress. Rollback verification is blocked by the infrastructure readiness task PLAT-233.', updated:'Oct 24, 2026', relation:'Release dependency' },
  { id:'PLAT-233', source:'Jira', title:'Provision rollback environment', excerpt:'Status: In progress. Staging infrastructure is not yet available for the rollback exercise.', updated:'Oct 23, 2026', relation:'Blocking dependency' },
  { id:'PR-184', source:'Bitbucket', title:'Add audit event export', excerpt:'Pull request is open. Required security review has not been approved.', updated:'Oct 25, 2026', relation:'Required review' },
  { id:'DEC-012', source:'Confluence', title:'Audit export retention policy', excerpt:'Retention decision was last reviewed before the latest compliance checklist revision.', updated:'Sep 18, 2026', relation:'Technical decision' },
  { id:'PLAT-275', source:'Jira', title:'Release checklist: recovery drill', excerpt:'No verification record is linked to this checklist item. Its completion cannot be established.', updated:'Oct 22, 2026', relation:'Missing evidence' },
  { id:'PR-176', source:'Bitbucket', title:'Update deployment health checks', excerpt:'All required reviews approved and the change was merged.', updated:'Oct 21, 2026', relation:'Resolved review' },
]

const baseRisks: Risk[] = [
  {id:'RISK-01',title:'SSO acceptance criteria may be incomplete',severity:'Critical',confidence:'High',status:'Open',owner:'Maya Chen',summary:'A completed Jira requirement conflicts with an unresolved acceptance question in the linked technical decision.',impact:'Session revocation may not behave as expected across identity providers. The discrepancy needs verification before release.',next:'Ask the identity team to verify cross-provider revocation and update both linked records.',evidence:['PLAT-248','DEC-017'],source:'Jira + Confluence',verified:'Oct 25, 2026'},
  {id:'RISK-02',title:'Rollback validation is blocked',severity:'High',confidence:'High',status:'Open',owner:'Alex Rivera',summary:'The release-critical rollback exercise depends on an environment that is still in progress.',impact:'The team may be unable to verify a safe recovery path before the target date.',next:'Unblock the staging environment and schedule the rollback exercise.',evidence:['PLAT-261','PLAT-233'],source:'Jira',verified:'Oct 24, 2026'},
  {id:'RISK-03',title:'Security review still required',severity:'High',confidence:'High',status:'Investigating',owner:'Priya Shah',summary:'The audit export pull request is open without the required security approval.',impact:'The release includes a change that has not completed its required review.',next:'Request a review from the security team before merging.',evidence:['PR-184'],source:'Bitbucket',verified:'Oct 25, 2026'},
  {id:'RISK-04',title:'Retention decision needs revalidation',severity:'Low',confidence:'Medium',status:'Open',owner:'Sam Wilson',summary:'The retention decision predates the latest compliance checklist revision.',impact:'The decision may still be valid, but its applicability has not been reconfirmed.',next:'Revalidate the decision against the current compliance checklist.',evidence:['DEC-012'],source:'Confluence',verified:'Oct 25, 2026'},
  {id:'RISK-05',title:'Recovery drill evidence is missing',severity:'Medium',confidence:'Low',status:'Open',owner:'Unassigned',summary:'There is no linked verification record for the recovery drill checklist item.',impact:'The drill may have happened, but the available evidence is insufficient to confirm it.',next:'Locate the drill record or schedule a verification exercise.',evidence:['PLAT-275'],source:'Jira',verified:'Oct 22, 2026'},
  {id:'RISK-06',title:'Deployment health checks reviewed',severity:'Low',confidence:'High',status:'Resolved',owner:'Alex Rivera',summary:'The previously outstanding health-check review has been approved.',impact:'The review is no longer blocking this release.',next:'No action required.',evidence:['PR-176'],source:'Bitbucket',verified:'Oct 21, 2026'},
]

export type AnalysisFacts = {
  requirementDone: boolean | null; acceptanceVerified: boolean | null;
  dependencyResolved: boolean | null; requiredReviewApproved: boolean | null;
  decisionNeedsRevalidation: boolean | null; recoveryEvidencePresent: boolean | null;
  healthReviewApproved: boolean | null;
}
export const demoFacts: AnalysisFacts = { requirementDone:true, acceptanceVerified:false, dependencyResolved:false, requiredReviewApproved:false, decisionNeedsRevalidation:true, recoveryEvidencePresent:null, healthReviewApproved:true }
type Rule = { id:string; finding:string; matches:(facts:AnalysisFacts)=>boolean }
// Unknown facts are never treated as evidence that a check passed.
export const riskRules: Rule[] = [
  {id:'status-conflict', finding:'RISK-01', matches:f=>f.requirementDone===true && f.acceptanceVerified===false},
  {id:'unresolved-dependency', finding:'RISK-02', matches:f=>f.dependencyResolved===false},
  {id:'required-review', finding:'RISK-03', matches:f=>f.requiredReviewApproved===false},
  {id:'stale-decision', finding:'RISK-04', matches:f=>f.decisionNeedsRevalidation===true},
  {id:'missing-evidence', finding:'RISK-05', matches:f=>f.recoveryEvidencePresent!==true},
  {id:'completed-review', finding:'RISK-06', matches:f=>f.healthReviewApproved===true},
]
export function analyzeDemo(overrides: Record<string, {status:RiskStatus; reason?:string}> = {}, facts:AnalysisFacts = demoFacts): Risk[] {
  const rank: Record<Severity, number> = { Critical:0, High:1, Medium:2, Low:3 }
  return riskRules.filter(rule=>rule.matches(facts)).map(rule=>baseRisks.find(r=>r.id===rule.finding)!).map(r=>({...r, status:overrides[r.id]?.status ?? r.status})).sort((a,b)=>rank[a.severity]-rank[b.severity])
}
export const release = { name:'Platform Release', version:'v2.8.0', target:'Oct 30, 2026', workspace:'Acme Engineering' }
