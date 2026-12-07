/// <reference types="vitest" />
import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { existsSync, readFileSync, writeFileSync } from 'fs';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

function isPlaceholderApiKey(val?: string): boolean {
    if (!val) return true;
    const lower = val.trim().toLowerCase();
    return (
        lower === 'my_gemini_api_key' ||
        lower.includes('my_gemini_api_key') ||
        lower.includes('your_') ||
        lower.includes('placeholder') ||
        lower.includes('example') ||
        lower === 'null' ||
        lower === 'undefined'
    );
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '');
    if (env.GEMINI_API_KEY && !isPlaceholderApiKey(env.GEMINI_API_KEY)) {
        process.env.GEMINI_API_KEY = env.GEMINI_API_KEY;
    }
    if (env.FIREBASE_SERVICE_ACCOUNT_JSON && !isPlaceholderApiKey(env.FIREBASE_SERVICE_ACCOUNT_JSON)) {
        process.env.FIREBASE_SERVICE_ACCOUNT_JSON = env.FIREBASE_SERVICE_ACCOUNT_JSON;
    }

    const readFirebaseEnv = (key: string): string | undefined => {
        const val = env[key] || process.env[key];
        return val && !isPlaceholderApiKey(val) ? val.trim() : undefined;
    };

    const firebaseSwApiKey = readFirebaseEnv('VITE_FIREBASE_API_KEY');
    const firebaseSwProjectId = readFirebaseEnv('VITE_FIREBASE_PROJECT_ID');
    const firebaseSwSenderId = readFirebaseEnv('VITE_FIREBASE_MESSAGING_SENDER_ID');
    const firebaseSwAppId = readFirebaseEnv('VITE_FIREBASE_APP_ID');
    const firebaseSwConfig =
        firebaseSwApiKey && firebaseSwProjectId && firebaseSwSenderId && firebaseSwAppId
            ? {
                  apiKey: firebaseSwApiKey,
                  authDomain: readFirebaseEnv('VITE_FIREBASE_AUTH_DOMAIN') || `${firebaseSwProjectId}.firebaseapp.com`,
                  projectId: firebaseSwProjectId,
                  storageBucket: readFirebaseEnv('VITE_FIREBASE_STORAGE_BUCKET') || `${firebaseSwProjectId}.firebasestorage.app`,
                  messagingSenderId: firebaseSwSenderId,
                  appId: firebaseSwAppId,
                  ...(readFirebaseEnv('VITE_FIREBASE_MEASUREMENT_ID')
                      ? { measurementId: readFirebaseEnv('VITE_FIREBASE_MEASUREMENT_ID') }
                      : {}),
              }
            : null;

    const renderFirebaseSwSource = (source: string): string => {
        if (!firebaseSwConfig) return source;
        return `self.__SJCCC_FIREBASE_CONFIG__ = ${JSON.stringify(firebaseSwConfig)};\n${source}`;
    };

    return {
        test: {
            environmentMatchGlobs: [
                ['tests/unit/school-dates-timeline.test.ts', 'jsdom'],
                ['tests/unit/timeline-stagger-entrance.test.ts', 'jsdom'],
                ['tests/unit/faq-accordion.test.ts', 'jsdom'],
                ['tests/unit/location-qr-code.test.ts', 'jsdom'],
            ],
        },
        root: './',
        server: {
            host: '0.0.0.0',
            port: 3000,
            allowedHosts: true
        },
        plugins: [
            {
                name: 'dev-sw-server',
                configureServer(server) {
                    server.middlewares.use((req, res, next) => {
                        const cleanPath = req.url?.split('?')[0];
                        if (cleanPath === '/sw.js') {
                            const distSwPath = resolve(rootDir, 'dist/sw.js');
                            if (existsSync(distSwPath)) {
                                res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                                res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
                                res.end(readFileSync(distSwPath, 'utf-8'));
                                return;
                            }
                        }
                        if (cleanPath === '/firebase-messaging-sw.js') {
                            const publicFcmSwPath = resolve(rootDir, 'public/firebase-messaging-sw.js');
                            if (existsSync(publicFcmSwPath)) {
                                res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                                res.setHeader('Cache-Control', 'no-cache');
                                res.end(renderFirebaseSwSource(readFileSync(publicFcmSwPath, 'utf-8')));
                                return;
                            }
                        }
                        if (req.url === '/api/gemini' || req.url?.startsWith('/api/gemini?')) {
                            import('./api/gemini.ts').then(({ default: handler }) => {
                                handler(req, res);
                            }).catch((err) => {
                                res.statusCode = 500;
                                res.setHeader('Content-Type', 'application/json');
                                res.end(JSON.stringify({ error: 'SERVER', message: String(err) }));
                            });
                            return;
                        }
                        if (req.url === '/api/fcm-topic' || req.url?.startsWith('/api/fcm-topic?')) {
                            import('./api/fcm-topic.ts').then(({ default: handler }) => {
                                handler(req, res);
                            }).catch((err) => {
                                res.statusCode = 500;
                                res.setHeader('Content-Type', 'application/json');
                                res.end(JSON.stringify({ ok: false, error: 'SERVER', message: String(err) }));
                            });
                            return;
                        }
                        next();
                    });
                },
                closeBundle() {
                    const distFcmSwPath = resolve(rootDir, 'dist/firebase-messaging-sw.js');
                    if (firebaseSwConfig && existsSync(distFcmSwPath)) {
                        const raw = readFileSync(distFcmSwPath, 'utf-8');
                        if (!raw.includes('self.__SJCCC_FIREBASE_CONFIG__ =')) {
                            writeFileSync(distFcmSwPath, renderFirebaseSwSource(raw), 'utf-8');
                        }
                    }
                }
            }
        ],
        build: {
            outDir: 'dist',
            emptyOutDir: true,
            target: 'esnext',
            manifest: true,
            cssTarget: ['chrome100', 'safari15', 'firefox100'],
            cssMinify: "esbuild",
            copyPublicDir: true,
            rolldownOptions: {
                input: {
                    main: resolve(rootDir, 'index.html'),
                    prospectus: resolve(rootDir, 'prospectus.html')
                },
                output: {
                    codeSplitting: {
                        minSize: 20000,
                        groups: [
                            {
                                name: 'vendor',
                                test: /node_modules/,
                                priority: 20,
                            },
                            {
                                name: 'calendar',
                                test: /src[\\/]features[\\/]calendar[\\/]/,
                                priority: 15,
                            },
                            {
                                name: 'campus',
                                test: /src[\\/]features[\\/](campus|carousel)[\\/]/,
                                priority: 10,
                            },
                        ],
                    },
                },
            }
        }
    };
});
