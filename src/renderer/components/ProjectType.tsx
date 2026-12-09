import React from 'react'
import { sanitizeProjectType, type CategoryFilter } from '@shared/types.js'
import { STRINGS, type Lang } from '../i18n.js'

export function ProjectTypeSelect({ lang, value, onChange }: {
  lang: Lang
  value: CategoryFilter['projectType']
  onChange: (value: ReturnType<typeof sanitizeProjectType>) => void
}): React.ReactElement {
  const id = React.useId()
  const t = STRINGS[lang]
  return <div className="set-row">
    <label htmlFor={id}>{t.projectType}</label>
    <select id={id} className="select" value={value ?? 'all'} onChange={e => onChange(sanitizeProjectType(e.target.value))}>
      <option value="all">{t.projectTypeAll}</option>
      <option value="fixed">{t.projectTypeFixed}</option>
      <option value="recurring">{t.projectTypeRecurring}</option>
    </select>
  </div>
}
