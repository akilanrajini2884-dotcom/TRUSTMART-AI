import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
export default defineConfig({
    plugins: [
        react(),
        VitePWA({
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
                navigateFallback: '/index.html',
                navigateFallbackDenylist: [/^\/api\//],
                globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
                globIgnores: [
                    '**/*tfjs*',
                    '**/*tensorflow*',
                    '**/*mobilenet*',
                    '**/*tf-vision*',
                    '**/*tesseract*',
                    '**/*three*',
                    '**/*jspdf*',
                    '**/*pdf*',
                    '**/*html2canvas*',
                    '**/*decode*',
                ],
                maximumFileSizeToCacheInBytes: 2 * 1024 * 1024,
            },
        }),
    ],
    resolve: {
        alias: {
            '@': '/src',
        },
    },
    build: {
        rollupOptions: {
            output: {
                manualChunks: function (id) {
                    if (id.includes('node_modules/@tensorflow') || id.includes('node_modules/@tensorflow-models')) {
                        return 'tf-vision-vendor';
                    }
                    if (id.includes('node_modules/tesseract.js')) {
                        return 'tesseract-vendor';
                    }
                    if (id.includes('node_modules/three') ||
                        id.includes('node_modules/@react-three')) {
                        return 'three-vendor';
                    }
                    if (id.includes('node_modules/jspdf') ||
                        id.includes('node_modules/html2canvas') ||
                        id.includes('node_modules/dompurify') ||
                        id.includes('node_modules/canvg') ||
                        id.includes('node_modules/rgbcolor') ||
                        id.includes('node_modules/svg-pathdata') ||
                        id.includes('node_modules/stackblur-canvas')) {
                        return 'jspdf-vendor';
                    }
                    if (id.includes('node_modules/react/') ||
                        id.includes('node_modules/react-dom/') ||
                        id.includes('node_modules/react-router-dom/')) {
                        return 'react-vendor';
                    }
                    if (id.includes('node_modules/lucide-react')) {
                        return 'icons-vendor';
                    }
                },
            },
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
