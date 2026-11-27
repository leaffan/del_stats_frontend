const { test, expect } = require('./support/test-base');
const {
    requireFixture,
    hasAggregatedPlayerStats,
    hasCareerData,
    hasTeamGameStats,
    hasPlayerFile,
    hasTeamTriviaData,
    hasGameTriviaData,
    hasPlayerTriviaData,
    hasShotExplorerData,
} = require('./support/probes');

// Mobile layout guard (Playwright project "mobile", 390 x 844). For every main
// page it checks that the page itself is no wider than the screen. Wide stats
// tables scroll inside their own frame (.table-responsive-md) and do not count.
// Whether a page actually looks good on a phone is still checked by hand.
//
// A page is switched on (done: true) in the commit that makes it phone-ready;
// until then its test is marked fixme, so the guard only protects finished pages.
const PAGES = [
    { name: 'Startseite', route: '', probe: hasAggregatedPlayerStats, done: false },
    {
        name: 'Spielerstatistiken',
        route: 'del_stats/2025',
        probe: hasAggregatedPlayerStats,
        done: false,
    },
    {
        name: 'Teamstatistiken',
        route: 'team_stats/2025',
        probe: hasTeamGameStats('2025'),
        done: false,
    },
    {
        name: 'Spielerprofil',
        route: 'player_profile/2025/NIT/4',
        probe: hasPlayerFile('2025', 'NIT', '4'),
        done: false,
    },
    {
        name: 'Teamprofil',
        route: 'team_profile/2025/NIT',
        probe: hasTeamGameStats('2025'),
        done: false,
    },
    { name: 'Karrierestatistiken', route: 'career_stats', probe: hasCareerData, done: false },
    { name: 'Team-Trivia', route: 'team_trivia', probe: hasTeamTriviaData, done: false },
    { name: 'Spiel-Trivia', route: 'game_trivia', probe: hasGameTriviaData, done: false },
    { name: 'Spieler-Trivia', route: 'player_trivia', probe: hasPlayerTriviaData, done: false },
    {
        name: 'Schussanalyse',
        route: 'shot_explorer/2025/100',
        probe: hasShotExplorerData('2025', '100'),
        done: false,
    },
];

test.describe('Mobile layout', () => {
    for (const { name, route, probe, done } of PAGES) {
        test(`${name} is no wider than a phone screen`, async ({ page }) => {
            test.fixme(!done, 'page not yet adapted for phones');
            await requireFixture(page, probe);

            await page.goto(`http://localhost:8000/index.html#!/${route}`);
            await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});

            const { scrollWidth, innerWidth } = await page.evaluate(() => ({
                scrollWidth: document.documentElement.scrollWidth,
                innerWidth: window.innerWidth,
            }));
            expect(
                scrollWidth,
                `page is ${scrollWidth}px wide on a ${innerWidth}px screen`,
            ).toBeLessThanOrEqual(innerWidth);
        });
    }
});
