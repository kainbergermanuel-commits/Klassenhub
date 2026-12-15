import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Nur `next dev`: erlaubt das Testen am Handy über die WLAN-Adresse.
  // Ohne diese Freigabe sperrt Next 16 seine Dev-Bausteine für alles außer
  // localhost, die Seite lädt sich dann in Dauerschleife neu (ChunkLoadError).
  allowedDevOrigins: ['192.168.0.*', '192.168.1.*'],
  // Kurzadresse für das Gipfeltraining (Vokabeltrainer, läuft bei Cloudflare).
  // Vorübergehend (307), damit sich das Ziel später ändern lässt, etwa auf
  // eine eigene Subdomain. Läuft vor proxy.ts, braucht also keine Anmeldung.
  async redirects() {
    return [
      { source: '/training', destination: 'https://vokabeltrainer.kainberger-manuel.workers.dev', permanent: false },
      { source: '/training/:pfad*', destination: 'https://vokabeltrainer.kainberger-manuel.workers.dev/:pfad*', permanent: false },
    ]
  },
}

export default nextConfig
