import { useMemo, useState } from 'react'
import { check } from '../checker'
import { DOC_TYPE_LABEL } from '../rules'
import { revisedOf, useStore } from '../store'
import { CheckCircle2, FileText, Lightbulb, ShieldAlert, UserCheck } from 'lucide-react'
import { Button, Card, go, StatTile, Stepper, useToast } from '../ui'
import { NoDraft } from './ResultPage'

export const REVIEWERS = ['검토자A', '검토자B']

export default function RequestPage() {
  const { state, submitRequest } = useStore()
  const toast = useToast()
  const [reviewer, setReviewer] = useState(REVIEWERS[0])
  const [memo, setMemo] = useState('')
  const draft = state.draft

  const final = useMemo(() => {
    if (!draft) return null
    const doc = revisedOf(draft, check(draft).violations)
    return { doc, result: check(doc) }
  }, [draft])

  if (!draft || !final) return <NoDraft />
  const { doc, result } = final

  const submit = () => {
    const req = submitRequest(reviewer, memo.trim())
    if (!req) return toast('필수 위반이 남아 있어 요청 불가')
    toast(`${reviewer}에게 검토 요청 알림 발송 (시연)`)
    go('inbox')
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Stepper current="request" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile label="판정" value={result.canRequest ? '요청 가능' : '보완 필요'} tone={result.canRequest ? 'green' : 'red'} icon={<CheckCircle2 size={18} />} sub={DOC_TYPE_LABEL[doc.docType]} />
        <StatTile label="필수 위반" value={`${result.must}건`} tone={result.must ? 'red' : 'slate'} icon={<ShieldAlert size={18} />} />
        <StatTile label="권고 잔여" value={`${result.rec}건`} tone={result.rec ? 'amber' : 'slate'} icon={<Lightbulb size={18} />} sub="수락한 수정안은 반영됨" />
      </div>
      <Card className="flex items-center gap-3 px-4 py-3">
        <FileText size={16} className="shrink-0 text-slate-400" />
        <span className="break-all font-mono text-sm">{doc.fileName}</span>
      </Card>

      {result.canRequest ? (
        <Card className="space-y-4 p-4">
          <div>
            <div className="mb-2 text-sm font-medium text-slate-700">검토자</div>
            <div className="grid grid-cols-2 gap-2">
              {REVIEWERS.map((r) => (
                <button
                  key={r}
                  onClick={() => setReviewer(r)}
                  aria-pressed={reviewer === r}
                  className={`flex items-center gap-2 rounded-md border px-3 py-2.5 text-sm ${reviewer === r ? 'border-brand-600 bg-brand-50 font-semibold text-brand-800' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                >
                  <UserCheck size={16} /> {r}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-slate-700">요청 메모</span>
            <textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={3}
              placeholder="예: 결정 사항 이유 보완 여부 중점 검토 요청"
              className="w-full rounded-md border border-slate-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
            />
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => go('result')}>
              취소
            </Button>
            <Button onClick={submit}>검토 요청</Button>
          </div>
        </Card>
      ) : (
        <Card className="p-4 text-sm text-red-700">
          필수 위반 {result.must}건이 남아 있어 검토 요청 불가.{' '}
          <a href="#/result" className="underline">
            점검 결과로 이동
          </a>
        </Card>
      )}
    </div>
  )
}
