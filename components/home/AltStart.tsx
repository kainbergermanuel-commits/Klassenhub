'use client'

import dynamic from 'next/dynamic'

/**
 * Die alten Startseiten mit Abenteuer als eigene Pakete. Sie ruhen
 * (lib/abenteuer.ts); direkt eingebunden lüde trotzdem jedes Handy ihren Code
 * samt aller Kapiteltexte mit.
 */
export const StudentHomeAlt = dynamic(() => import('./StudentHome'))
export const ParentHomeAlt = dynamic(() => import('./ParentHome'))
