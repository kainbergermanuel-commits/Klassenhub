'use client'

import Link from 'next/link'

export default function DruckLeiste({ bereit }: { bereit: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-6 print:hidden">
      <Link href="/klasse" className="min-h-[44px] flex items-center gap-1.5 text-[14px] font-bold text-kh-teal">
        <span className="msym text-[20px]" aria-hidden="true">arrow_back</span>Zur Klasse
      </Link>
      {bereit && (
        <button onClick={() => window.print()} className="min-h-[44px] px-5 rounded-full gradient-teal text-white text-[14px] font-bold flex items-center gap-1.5 tap">
          <span className="msym text-[20px]" aria-hidden="true">print</span>Drucken
        </button>
      )}
    </div>
  )
}
