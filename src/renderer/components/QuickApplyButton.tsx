import { BROWSER_NAMES } from '@shared/extension/browsers.js'
import React from 'react'
import { sourceAllowed } from '@shared/extension/protocol.js'
import { quickApplySupported } from '@shared/quickApply.js'
import { activePhase, phaseText, quickErrorText, useExtensionStatus, useQuickEnabled } from './extensionStatus.js'
import { go, requestAction } from '../router.js'
import { rased } from '../api.js'
import { openExtensionWizard } from './ExtensionWizard.js'
export function QuickApplyButton({id,source,lang}:{id:number;source:string;lang:'ar'|'en'}):React.ReactElement|null {
  const [error,setError]=React.useState('')
  const [pending,setPending]=React.useState(false)
  const locked=React.useRef(false)
  const status=useExtensionStatus()
  const browserName=BROWSER_NAMES[status?.browser??'chrome']
  const enabled=useQuickEnabled()
  const ar=lang==='ar'
  const job=status?.lastJob?.projectId===id?status.lastJob:null
  const assistant=status?.assistant
  const active=pending||!!assistant||!!status?.lastJob&&activePhase(status.lastJob.phase)
  const needsSetup=!!status&&(!status.installed||!status.registered||!status.selectedId||status.clients.some(client=>client.selected&&client.version!==status.extensionVersion))
  if(!quickApplySupported(rased.platform))return null
  if(!sourceAllowed(source))return null
  const run=async(useAssistant:boolean):Promise<void>=>{
    if(locked.current)return
    if(enabled===false){go({name:'settings',section:'quick'});return}
    locked.current=true;setPending(true);setError('')
    try {
      const result=await(useAssistant?rased.quickApplyAssistant(id):rased.quickApplyProject(id,'template'))
      if(!result.ok){
        if(result.error==='not-ready')openExtensionWizard()
        else setError(quickErrorText(result.error,ar,status?.browser))
        if(useAssistant&&['consent-required','no-key'].includes(result.error))go({name:'proposal',id,reason:result.error})
      }
    }catch{setError(quickErrorText('generation-failed',ar))}
    finally{locked.current=false;setPending(false)}
  }
  const activate=(useAssistant:boolean):void=>{
    if(needsSetup){openExtensionWizard();return}
    requestAction(()=>void run(useAssistant))
  }
  const hint=job?phaseText(job.phase,ar,job.error,job.browser)+(job.text==='draft'?(ar?' · بعرض المشروع':" · using this project's proposal"):''):''
  return <span className="quick-action" onClick={e=>e.stopPropagation()}>
    <button className="btn sm quick-template-action" title={ar?`يجهز مسودة في ${browserName} دون تقديمها`:`Prepares a draft in ${browserName} without submitting`} disabled={active} onClick={()=>activate(false)}>{needsSetup?(ar?'إعداد التقديم السريع':'Set up Quick Apply'):enabled===false?(ar?'التقديم السريع متوقف':'Quick Apply is off'):(ar?'تقديم سريع':'Quick Apply')}</button>
    {(source==='mostaql'||source==='nafezly')&&<button className="btn sm quick-assistant-action" disabled={active} onClick={()=>activate(true)}>{ar?'تقديم سريع بمساعد العروض':'Quick Apply with Assistant'}</button>}
    {assistant?.projectId===id&&<span role="status">{assistant.phase==='writing'?(ar?'جارٍ كتابة العرض…':'Writing proposal…'):(ar?'جارٍ التجهيز…':'Preparing…')} <button className="btn sm" onClick={()=>void rased.cancelQuickAssistant(assistant.operationId)}>{ar?'إلغاء':'Cancel'}</button></span>}
    {job&&<span className="hint" role="status">{hint}</span>}{error&&<span className="field-err" role="alert">{error}</span>}
  </span>
}
