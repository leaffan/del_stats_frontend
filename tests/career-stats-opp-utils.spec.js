const { test, expect } = require('@playwright/test');
const {
    SKATER_STATS,
    sumByTeamSeason,
    findMismatches,
    buildOpponentSeasons,
    sortOpponents,
    describeMismatches,
    groupOpponentRowsByPlayer,
} = require('../js/career_stats_opp_utils.js');

function oppRow(opp, stats, season = 2020, team = 'KEC', seasonType = 'RS') {
    const row = { season: season, season_type: seasonType, team: team, opp: opp };
    SKATER_STATS.forEach((stat) => (row[stat] = 0));
    return Object.assign(row, stats);
}

function careerRow(stats, order = 1, season = 2020, team = 'KEC', seasonType = 'RS') {
    const row = { season: season, season_type: seasonType, team: team, order: order, age: 25 };
    SKATER_STATS.forEach((stat) => (row[stat] = 0));
    return Object.assign(row, stats);
}

test.describe('sumByTeamSeason', () => {
    test('sums rows of the same season, season type and team', () => {
        const sums = sumByTeamSeason(
            [oppRow('MAN', { g: 1 }), oppRow('DEG', { g: 2 }), oppRow('MAN', { g: 4 }, 2021)],
            ['g'],
        );
        expect(sums).toEqual({ '2020|RS|KEC': { g: 3 }, '2021|RS|KEC': { g: 4 } });
    });

    test('a sum is null as soon as one row has no value', () => {
        const sums = sumByTeamSeason(
            [oppRow('MAN', { sog: null }), oppRow('DEG', { sog: 3 })],
            ['sog'],
        );
        expect(sums['2020|RS|KEC'].sog).toBeNull();
    });
});

test.describe('findMismatches', () => {
    test('reports every stat whose sums differ', () => {
        expect(
            findMismatches({ gp: 52, g: 5, a: 3 }, { gp: 50, g: 5, a: 4 }, ['gp', 'g', 'a']),
        ).toEqual([
            { stat: 'gp', career: 52, opp: 50 },
            { stat: 'a', career: 3, opp: 4 },
        ]);
    });

    test('no mismatches if all sums are equal', () => {
        expect(findMismatches({ gp: 52 }, { gp: 52 }, ['gp'])).toEqual([]);
    });

    test('null on either side is a gap, not a mismatch', () => {
        expect(
            findMismatches({ sog: 10, plus_minus: null }, { sog: null, plus_minus: 3 }, [
                'sog',
                'plus_minus',
            ]),
        ).toEqual([]);
    });

    test('a missing value is a gap as well', () => {
        expect(findMismatches({ gp: 52 }, { gp: 52, sog: 3 }, ['gp', 'sog'])).toEqual([]);
    });
});

test.describe('buildOpponentSeasons', () => {
    test('keeps rows of the opponent only and takes order and age from the career', () => {
        const career = [careerRow({ gp: 2 }, 2)];
        const rows = [oppRow('MAN', { gp: 1 }), oppRow('DEG', { gp: 1 })];
        const seasons = buildOpponentSeasons(career, rows, 'MAN', SKATER_STATS);
        expect(seasons).toHaveLength(1);
        expect(seasons[0]).toMatchObject({ opp: 'MAN', gp: 1, order: 2, age: 25 });
        expect(seasons[0].mismatches).toBeUndefined();
    });

    test('compares with the sum over all career rows of a team season (season phases)', () => {
        const career = [careerRow({ gp: 1 }, 1), careerRow({ gp: 1 }, 2)];
        const rows = [oppRow('MAN', { gp: 1 }), oppRow('DEG', { gp: 1 })];
        const seasons = buildOpponentSeasons(career, rows, 'MAN', SKATER_STATS);
        expect(seasons[0].order).toBe(1);
        expect(seasons[0].mismatches).toBeUndefined();
    });

    test('marks rows of team seasons deviating from the career stats', () => {
        const career = [careerRow({ gp: 3 })];
        const rows = [oppRow('MAN', { gp: 1 }), oppRow('DEG', { gp: 1 })];
        const seasons = buildOpponentSeasons(career, rows, 'MAN', SKATER_STATS);
        expect(seasons[0].mismatches).toEqual([{ stat: 'gp', career: 3, opp: 2 }]);
    });

    test('ignores combined regular seasons of the career', () => {
        const career = [careerRow({ gp: 2 }), careerRow({ gp: 99 }, 0)];
        const rows = [oppRow('MAN', { gp: 2 })];
        const seasons = buildOpponentSeasons(career, rows, 'MAN', SKATER_STATS);
        expect(seasons[0].mismatches).toBeUndefined();
    });

    test('rows without career row get no mismatches', () => {
        const seasons = buildOpponentSeasons([], [oppRow('MAN', { gp: 1 })], 'MAN', SKATER_STATS);
        expect(seasons[0]).toMatchObject({ order: 1, age: null });
        expect(seasons[0].mismatches).toBeUndefined();
    });
});

test.describe('sortOpponents', () => {
    const teams = [
        { abbr: 'KEC', location: 'Köln', active: true },
        { abbr: 'AEV', location: 'Augsburg', active: true },
        { abbr: 'FRA', location: 'Frankfurt', active: false },
        { abbr: 'BHV', location: 'Bremerhaven', active: false },
    ];

    test('active teams first, then historic ones, each by location', () => {
        expect(sortOpponents(['FRA', 'KEC', 'BHV', 'AEV'], teams)).toEqual([
            'AEV',
            'KEC',
            'BHV',
            'FRA',
        ]);
    });

    test('removes duplicates and keeps unknown teams', () => {
        expect(sortOpponents(['XYZ', 'KEC', 'KEC'], teams)).toEqual(['KEC', 'XYZ']);
    });
});

test.describe('describeMismatches', () => {
    test('uses column labels where available', () => {
        const text = describeMismatches(
            [
                { stat: 'gp', career: 52, opp: 50 },
                { stat: 'plus_minus', career: 1, opp: 2 },
            ],
            { gp: 'GP' },
        );
        expect(text).toBe('GP: 50 statt 52, plus_minus: 2 statt 1');
    });
});

test.describe('groupOpponentRowsByPlayer', () => {
    const careers = [
        { id: 7, seasons: [{ season: 2020, season_type: 'RS', team: 'KEC', age: 25 }] },
        { id: '9xy', seasons: [{ season: 2000, season_type: 'PO', team: 'MAN', age: 30 }] },
    ];

    test('groups skater and goalie rows by ranking player id and adds the career age', () => {
        const oppFile = {
            skaters: [{ id: '7', season: 2020, season_type: 'RS', team: 'KEC', gp: 2 }],
            goalies: [{ id: 'g9xy', season: 2000, season_type: 'PO', team: 'MAN', gp: 1 }],
        };
        const rows = groupOpponentRowsByPlayer(oppFile, careers);
        expect(Object.keys(rows).sort()).toEqual(['7', 'g9xy']);
        expect(rows['7'][0]).toMatchObject({ season: 2020, gp: 2, age: 25 });
        expect(rows['g9xy'][0]).toMatchObject({ season: 2000, gp: 1, age: 30 });
    });

    test('rows without matching career row get no age', () => {
        const oppFile = { skaters: [{ id: '7', season: 2021, season_type: 'RS', team: 'KEC' }] };
        expect(groupOpponentRowsByPlayer(oppFile, careers)['7'][0].age).toBeUndefined();
    });
});
