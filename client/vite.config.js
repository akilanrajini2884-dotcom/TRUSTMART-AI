import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
    base: '/',
    plugins: [
        react(),
        VitePWA({
            selfDestroying: false,
            registerType: 'autoUpdate',
            injectRegister: 'auto',
            includeAssets: [
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
            ],
            manifest: {
                id: '/',
                name: 'TRUSTMARK AI — Digital Trust',
                short_name: 'TRUSTMARK',
                description: 'Verify authentic products in 3D and detect fake certificates with AI forensics.',
                start_url: '/?source=pwa',
                scope: '/',
                display: 'standalone',
                display_override: ['standalone', 'minimal-ui'],
                orientation: 'portrait-primary',
                theme_color: '#A3E635',
                background_color: '#F9FAFB',
                icons: [
                    {
                        src: '/pwa-192x192.png',
                        sizes: '192x192',
                        type: 'image/png',
                        purpose: 'any',
                    },
                    {
                        src: '/pwa-512x512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'any',
                    },
                    {
                        src: '/pwa-maskable-512x512.png',
                        sizes: '512x512',
                        type: 'image/png',
                        purpose: 'maskable',
                    },
                ],
            },
            workbox: {
                skipWaiting: true,
                clientsClaim: true,
                cleanupOutdatedCaches: true,
                // Never hijack HTML navigation or precache JS chunks — mobile/desktop always loads live code.
                navigateFallback: null,
                globPatterns: ['manifest.webmanifest', '*.png', '*.svg'],
            },
        }),
    ],
    resolve: {
        alias: {
            '@': '/src',
        },
    },
    server: {
        port: 5173,
        proxy: {
            '/api': {
                target: 'http://127.0.0.1:4000',
                changeOrigin: true,
            },
            '/socket.io': {
                target: 'http://127.0.0.1:4000',
                ws: true,
                changeOrigin: true,
            },
        },
    },
});
