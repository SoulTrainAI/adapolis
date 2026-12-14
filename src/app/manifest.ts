import type { MetadataRoute } from 'next';

// Lets phones install ADApolis to the home screen and open it full-screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'ADApolis',
    short_name: 'ADApolis',
    description: 'The civic engine for Cardano governance',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0b1020',
    theme_color: '#0b1020',
    categories: ['games', 'news', 'finance'],
    // Press and hold the app icon to jump straight here; on Android each can be dragged out as its own home-screen icon.
    shortcuts: [
      {
        name: 'Daily recap (today so far)',
        short_name: 'Recap',
        description: 'Today’s Cardanathon graphic and post, ready to share to X',
        url: '/cardanathon/share?day=today',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Daily recap (last full day)',
        short_name: 'Last recap',
        url: '/cardanathon/share',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      // The mark sits well inside the 80% safe zone, so Android can crop it to any shape.
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
