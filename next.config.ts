import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // Nur `next dev`: erlaubt das Testen am Handy über die WLAN-Adresse.
  // Ohne diese Freigabe sperrt Next 16 seine Dev-Bausteine für alles außer
  // localhost, die Seite lädt sich dann in Dauerschleife neu (ChunkLoadError).
  allowedDevOrigins: ['192.168.0.*', '192.168.1.*'],
}

export default nextConfig
