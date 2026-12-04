// @ts-check
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
    testDir: './tests',
    testMatch: '**/*.spec.js',
    fullyParallel: false,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    workers: process.env.CI ? 1 : undefined,
    reporter: 'html',
    use: {
        baseURL: 'http://localhost:8000',
        trace: 'on-first-retry',
        screenshot: 'only-on-failure',
        video: 'retain-on-failure',
    },

    projects: [
        {
            name: 'chromium',
            use: { ...devices['Desktop Chrome'] },
            testIgnore: '**/mobile.spec.js',
        },
        {
            // phone-sized Chromium (iPhone 12-14 viewport), only for the
            // mobile layout guard; the full suite stays on the desktop project
            name: 'mobile',
            use: {
                ...devices['Desktop Chrome'],
                viewport: { width: 390, height: 844 },
                deviceScaleFactor: 3,
                isMobile: true,
                hasTouch: true,
            },
            testMatch: '**/mobile.spec.js',
        },
    ],

    webServer: {
        command: 'npx http-server -p 8000 -c-1 --silent',
        port: 8000,
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
    },
});
