'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { bereichReiter, type MenueRolle } from '@/lib/menue'

/** Reiter über Seiten, die sich im neuen Menü einen Punkt teilen. */
export default function BereichReiter({ rolle }: { rolle: MenueRolle }) {
  const pathname = usePathname()
  const reiter = bereichReiter(rolle, pathname)
  if (reiter.length === 0) return null
  return (
    <nav aria-label="Bereich" className="seg inline-flex mb-5">
      {reiter.map(r => (
        <Link key={r.href} href={r.href} aria-current={r.href === pathname ? 'page' : undefined}
          className={`min-h-[36px] px-4 max-md:px-3 max-[359px]:!px-2 max-[359px]:!text-[13px] flex items-center text-[14px] font-bold ${r.href === pathname ? 'seg-an' : ''}`}>
          {r.label}
        </Link>
      ))}
    </nav>
  )
}
