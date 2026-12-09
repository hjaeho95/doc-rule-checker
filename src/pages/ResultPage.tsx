import { useEffect, useMemo, useState } from 'react'
import { applyFixes, check, splitLines, type Violation } from '../checker'
import { DOC_TYPE_LABEL, RULE_BY_ID } from '../rules'
import { useStore } from '../store'
import { AlertCircle, Check, CheckCircle2, FileText, Lightbulb, ListChecks, ShieldAlert, Wand2 } from 'lucide-react'
import { Button, Card, CardHeader, Empty, go, JudgeBadge, SeverityBadge, StatTile, Stepper, useToast } from '../ui'

export function NoDraft() {
  return (
    <Card>
      <Empty>
        점검 중인 문서가 없습니다.{' '}
        <a href="#/check" className="text-brand-600 underline">
          점검 입력
        </a>
        에서 문서를 입력하세요.
      </Empty>
    </Card>
  )
}

export default function ResultPage() {
  const { state, updateDraft, decide } = useStore()
  const toast = useToast()
  const draft = state.draft
  const result = useMemo(() => (draft ? check(draft) : null), [draft])
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState('')
  const [editBody, setEditBody] = useState('')

  useEffect(() => {
    if (result && !result.violations.some((v) => v.key === selected)) setSelected(result.violations[0]?.key ?? null)
  }, [result, selected])

  if (!draft || !result) return <NoDraft />

  const sel = result.violations.find((v) => v.key === selected) ?? null
  const lines = splitLines(draft.body)
  const lineSeverity = new Map<number, string>()
  result.violations.forEach((v) => {
    if (v.line && lineSeverity.get(v.line) !== '필수') lineSeverity.set(v.line, v.severity)
  })
  const fileViolation = result.violations.find((v) => v.location === '파일명')
  const accepted = result.violations.filter((v) => draft.decisions[v.key] === 'accepted').length
  const rejectedCnt = result.violations.filter((v) => draft.decisions[v.key] === 'rejected').length

  const focus = (v: Violation) => {
    setSelected(v.key)
    const id = v.line ? `line-${v.line}` : v.location === '파일명' ? 'line-file' : v.location === '머리말' ? 'line-1' : 'line-end'
    document.getElementById(id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const applyNow = (v: Violation) => {
    const next = applyFixes(draft, [v.fix!])
    updateDraft({ fileName: next.fileName, body: next.body })
    const after = check({ ...draft, ...next })
    toast(`${v.ruleId} 수정 적용 → 재점검: 필수 ${after.must}건 / 권고 ${after.rec}건`)
  }

  const startEdit = (v?: Violation) => {
    setEditName(draft.fileName)
    setEditBody(draft.body)
    setEditing(true)
    if (v) setSelected(v.key)
  }

  const recheck = () => {
    updateDraft({ fileName: editName.trim(), body: editBody })
    setEditing(false)
    const after = check({ ...draft, fileName: editName.trim(), body: editBody })
    toast(`재점검 완료: 필수 ${after.must}건 / 권고 ${after.rec}건`)
  }

  const mustFixable = result.violations.filter((v) => v.severity === '필수' && v.fix)
  const recPending = result.violations.filter((v) => v.severity === '권고' && !draft.decisions[v.key])

  const applyAllMust = () => {
    // 같은 수정(예: C-01·C-02의 파일명 교체)은 한 번만 적용
    const fixes = [...new Map(mustFixable.map((v) => [JSON.stringify(v.fix), v.fix!])).values()]
    const next = applyFixes(draft, fixes)
    updateDraft({ fileName: next.fileName, body: next.body })
    const after = check({ ...draft, ...next })
    toast(`필수 ${mustFixable.length}건 일괄 적용 → 필수 ${after.must}건 / 권고 ${after.rec}건`)
  }

  const acceptAllRec = () => {
    recPending.forEach((v) => decide(v.key, 'accepted'))
    toast(`권고 ${recPending.length}건 모두 수락`)
  }

  const groups = [
    { severity: '필수', items: result.violations.filter((v) => v.severity === '필수') },
    { severity: '권고', items: result.violations.filter((v) => v.severity === '권고') },
  ].filter((g) => g.items.length > 0)

  return (
    <div className="space-y-5">
      <Stepper current="result" />

      {/* 요약 */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile
          label="판정"
          value={result.canRequest ? '검토 요청 가능' : '보완 필요'}
          tone={result.canRequest ? 'green' : 'red'}
          icon={result.canRequest ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
          sub={DOC_TYPE_LABEL[draft.docType]}
        />
        <StatTile label="필수 위반" value={`${result.must}건`} tone={result.must ? 'red' : 'slate'} icon={<ShieldAlert size={18} />} sub="0건이어야 요청 가능" />
        <StatTile label="권고" value={`${result.rec}건`} tone={result.rec ? 'amber' : 'slate'} icon={<Lightbulb size={18} />} sub="수락·거부 선택" />
        <StatTile label="처리" value={`${accepted + rejectedCnt} / ${result.rec}`} tone="brand" icon={<ListChecks size={18} />} sub={`수락 ${accepted} · 거부 ${rejectedCnt}`} />
      </div>

      <Card className="flex flex-wrap items-center gap-3 px-4 py-3">
        <FileText size={16} className="shrink-0 text-slate-400" />
        <span className="min-w-0 flex-1 break-all font-mono text-sm text-slate-800">{draft.fileName || '(파일명 없음)'}</span>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => go('check')}>
            ← 입력
          </Button>
          <Button variant="secondary" onClick={() => go('preview')}>
            수정본
          </Button>
          <span title={result.canRequest ? '' : `필수 위반 ${result.must}건 해소 후 요청 가능`}>
            <Button disabled={!result.canRequest} onClick={() => go('request')}>
              검토 요청 →
            </Button>
          </span>
        </div>
      </Card>

      {/* 위반 목록 */}
      <Card>
        {result.violations.length === 0 ? (
          <Empty>
            <CheckCircle2 size={28} className="mx-auto mb-2 text-emerald-600" />
            위반 없음 — 모든 규칙 충족
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="w-[170px] px-3 py-2 font-medium">규칙</th>
                  <th className="w-[130px] px-3 py-2 font-medium">위치</th>
                  <th className="px-3 py-2 font-medium">문제 → 수정안</th>
                  <th className="w-[110px] px-3 py-2 font-medium">판정</th>
                  <th className="w-[140px] px-3 py-2 font-medium">조치</th>
                </tr>
              </thead>
              {groups.map((g) => (
                <tbody key={g.severity} className="divide-y divide-slate-100">
                  <tr className={g.severity === '필수' ? 'bg-red-50/60' : 'bg-amber-50/60'}>
                    <td colSpan={5} className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={g.severity} />
                        <span className="text-sm font-semibold text-slate-800">{g.items.length}건</span>
                        <span className="text-xs text-slate-500">{g.severity === '필수' ? '모두 해결해야 검토 요청 가능' : '수락하면 수정본에 반영'}</span>
                        <span className="ml-auto">
                          {g.severity === '필수' && mustFixable.length > 0 && (
                            <Button size="sm" onClick={applyAllMust}>
                              <Wand2 size={13} /> 필수 모두 적용 ({mustFixable.length})
                            </Button>
                          )}
                          {g.severity === '권고' && recPending.length > 0 && (
                            <Button size="sm" variant="success" onClick={acceptAllRec}>
                              <Check size={13} /> 모두 수락 ({recPending.length})
                            </Button>
                          )}
                        </span>
                      </div>
                    </td>
                  </tr>
                  {g.items.map((v) => {
                    const d = draft.decisions[v.key]
                    return (
                      <tr
                        key={v.key}
                        onClick={() => focus(v)}
                        className={`cursor-pointer align-top ${selected === v.key ? 'bg-brand-50' : 'hover:bg-slate-50'} ${d === 'rejected' ? 'opacity-50' : ''}`}
                      >
                        <td className="px-3 py-2.5">
                          <div className="font-mono text-xs font-bold text-slate-900">{v.ruleId}</div>
                          <div className="text-xs text-slate-500">{RULE_BY_ID[v.ruleId].title}</div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{v.location}</td>
                        <td className="px-3 py-2.5">
                          <div className="text-xs text-slate-500">{v.message}</div>
                          <div className="mt-0.5 break-all font-medium text-slate-900">→ {v.suggestion}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <JudgeBadge judge={v.judge} />
                        </td>
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          {v.severity === '필수' ? (
                            v.fix ? (
                              <Button size="sm" onClick={() => applyNow(v)}>
                                적용
                              </Button>
                            ) : (
                              <Button size="sm" variant="secondary" onClick={() => startEdit(v)}>
                                직접 수정
                              </Button>
                            )
                          ) : (
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant={d === 'accepted' ? 'success' : 'secondary'}
                                onClick={() => decide(v.key, d === 'accepted' ? null : 'accepted')}
                              >
                                {d === 'accepted' ? '수락됨' : '수락'}
                              </Button>
                              <Button
                                size="sm"
                                variant={d === 'rejected' ? 'primary' : 'secondary'}
                                className={d === 'rejected' ? '!bg-slate-500' : ''}
                                onClick={() => decide(v.key, d === 'rejected' ? null : 'rejected')}
                              >
                                {d === 'rejected' ? '거부됨' : '거부'}
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              ))}
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        {/* 원문 */}
        <Card className="min-w-0">
          <CardHeader
            title={editing ? '본문 수정' : '원문'}
            right={
              editing ? (
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
                    취소
                  </Button>
                  <Button size="sm" onClick={recheck}>
                    재점검
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => startEdit()}>
                  본문 수정 후 재점검
                </Button>
              )
            }
          />
          {editing ? (
            <div className="space-y-3 p-4">
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-[13px] focus:border-brand-500 focus:outline-none"
                aria-label="파일명"
              />
              <textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={Math.max(12, splitLines(editBody).length + 2)}
                className="w-full rounded-md border border-slate-300 px-3 py-2 font-mono text-[13px] leading-6 focus:border-brand-500 focus:outline-none"
                aria-label="본문"
              />
              {sel && (
                <div className="rounded bg-brand-50 px-3 py-2 text-xs text-brand-800">
                  수정 대상: {sel.ruleId} · {sel.location} — {sel.suggestion}
                </div>
              )}
            </div>
          ) : (
            <div className="max-h-[480px] overflow-auto py-2 font-mono text-[13px] leading-6">
              <div
                id="line-file"
                className={`flex gap-3 px-3 ${fileViolation ? 'bg-red-50' : ''} ${sel?.location === '파일명' ? 'ring-2 ring-inset ring-brand-500' : ''}`}
              >
                <span className="w-8 shrink-0 select-none text-right text-slate-400">파일</span>
                <span className="break-all text-slate-600">{draft.fileName || '(파일명 없음)'}</span>
              </div>
              <div className="my-1 border-t border-dashed border-slate-200" />
              {lines.map((text, i) => {
                const n = i + 1
                const sev = lineSeverity.get(n)
                const bg = sev === '필수' ? 'bg-red-50' : sev === '권고' ? 'bg-amber-50' : ''
                const isSel = sel?.line === n
                return (
                  <div
                    key={i}
                    id={`line-${n}`}
                    className={`flex gap-3 px-3 ${bg} ${isSel ? 'ring-2 ring-inset ring-brand-500' : ''}`}
                    onClick={() => {
                      const v = result.violations.find((x) => x.line === n)
                      if (v) setSelected(v.key)
                    }}
                  >
                    <span className="w-8 shrink-0 select-none text-right text-slate-400">{n}</span>
                    <span className="min-w-0 whitespace-pre-wrap break-all">{text || ' '}</span>
                  </div>
                )
              })}
              <div
                id="line-end"
                className={`mx-3 mt-1 rounded border border-dashed px-2 py-1 text-xs ${result.violations.some((v) => v.location === '문서 끝') ? 'border-red-300 bg-red-50 text-red-700' : 'border-transparent text-slate-400'} ${sel?.location === '문서 끝' ? 'ring-2 ring-brand-500' : ''}`}
              >
                {result.violations.some((v) => v.location === '문서 끝') ? '⟂ 문서 끝 — "문서 이력" 절 필요' : '⟂ 문서 끝'}
              </div>
            </div>
          )}
        </Card>

        {/* 근거 조항 */}
        <Card className="h-fit lg:sticky lg:top-20">
          <CardHeader title="근거 조항" />
          {sel ? (
            <div className="space-y-3 p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono font-semibold">{sel.ruleId}</span>
                <SeverityBadge severity={sel.severity} />
                <JudgeBadge judge={sel.judge} />
              </div>
              <div className="font-medium text-slate-900">{RULE_BY_ID[sel.ruleId].title}</div>
              <blockquote className="border-l-2 border-brand-500 bg-slate-50 px-3 py-2 text-slate-700">
                {RULE_BY_ID[sel.ruleId].text}
              </blockquote>
              <div>
                <div className="text-xs font-medium text-slate-500">규칙 존재 이유</div>
                <p className="mt-0.5 text-slate-700">{RULE_BY_ID[sel.ruleId].reason}</p>
              </div>
              {sel.judge === 'AI 시연' && (
                <p className="rounded bg-violet-50 px-2.5 py-2 text-xs text-violet-800">
                  AI 판정 (시연용): 실제 LLM 대신 패턴 기반 모의 판정. AI 판정은 권고로만 분류되어 검토 요청을 막지 않음
                </p>
              )}
            </div>
          ) : (
            <Empty>위반 항목을 선택하세요</Empty>
          )}
        </Card>
      </div>
    </div>
  )
}
