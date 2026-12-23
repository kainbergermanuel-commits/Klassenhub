import type { ReactNode } from 'react'

/** Weihnachtskarte statt Sprechblase, siehe lib/weihnachtspost.ts. */
export default function WeihnachtsKarte({ titel, leuchtet, children }: { titel: string; leuchtet: boolean; children: ReactNode }) {
  return (
    <div
      className={`relative ${leuchtet ? 'heft-leuchten' : ''} w-full max-w-[520px] overflow-hidden rounded-[20px] border border-[#E3CE9C]`}
      style={{ background: '#FFFBF2', boxShadow: '0 8px 24px rgba(60, 50, 80, .16)' }}
    >
      {/* Feste Höhe: das Bild darf beim Laden nichts verschieben. */}
      <div
        aria-hidden="true"
        className="h-[170px] sm:h-[220px] bg-cover"
        style={{ backgroundColor: '#5E6A8C', backgroundImage: 'url(/images/season-christmas-evening-1.webp)', backgroundPosition: '72% 22%' }}
      />
      <div className="px-5 sm:px-7 pt-5 pb-6">
        <h3 className="font-display text-[25px] sm:text-[29px] font-bold leading-tight text-center" style={{ color: '#8C2F39' }}>
          {titel}
        </h3>
        <div aria-hidden="true" className="mx-auto mt-3 mb-4 h-[2px] w-14 rounded-full" style={{ background: '#D0A650' }} />
        <div className="text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]" style={{ color: '#3B3633' }}>
          {children}
        </div>
      </div>
    </div>
  )
}
