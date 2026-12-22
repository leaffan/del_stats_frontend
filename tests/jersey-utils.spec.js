const { test, expect } = require('@playwright/test');
const {
    DEFAULT_COLORS,
    teamInSeason,
    formatSeasons,
    buildJerseys,
    buildWearers,
    describeBriefJerseys,
    listTeams,
} = require('../js/jersey_utils.js');
const teamsHistoric = require('../cfg/teams_historic.json');

const TEAMS = [
    {
        abbr: 'KEC',
        location: 'Köln',
        full_name: 'Kölner Haie',
        colors: ['#000000', '#E30613', '#FFFFFF'],
    },
    {
        abbr: 'FRA',
        location: 'Frankfurt',
        full_name: 'Löwen Frankfurt',
        colors: ['#1', '#2', '#3'],
        earlier: [{ to_season: 2009, full_name: 'Frankfurt Lions', colors: ['#4', '#5', '#6'] }],
    },
];

function row(season, team, number, gp, firstDate = `${season}-09-15`) {
    return { season, team, number, gp, first_date: firstDate, last_date: `${season}-12-15` };
}

test.describe('teamInSeason', () => {
    test('tells clubs sharing an abbreviation apart', () => {
        expect(teamInSeason(TEAMS, 'FRA', 2009).full_name).toBe('Frankfurt Lions');
        expect(teamInSeason(TEAMS, 'FRA', 2022).full_name).toBe('Löwen Frankfurt');
    });

    test('falls back to abbreviation and default colors', () => {
        expect(teamInSeason(TEAMS, 'XYZ', 2020)).toEqual({
            full_name: 'XYZ',
            location: 'XYZ',
            colors: DEFAULT_COLORS,
        });
    });

    test('every configured team has three colors', () => {
        teamsHistoric
            .flatMap((team) => [team, ...(team.earlier || [])])
            .forEach((club) => {
                expect(club.colors, club.full_name).toHaveLength(3);
                club.colors.forEach((color) => expect(color).toMatch(/^#[0-9A-F]{6}$/));
            });
    });
});

test('formatSeasons joins consecutive seasons', () => {
    expect(formatSeasons([2015])).toBe('2015/16');
    expect(formatSeasons([2019, 2015, 2018, 2017, 2018])).toBe('2015/16, 2017/18–2019/20');
    expect(formatSeasons([1999])).toBe('1999/00');
});

test.describe('buildJerseys', () => {
    test('sums up seasons per team and number in order of the first game', () => {
        const { main, brief } = buildJerseys(
            [row(2021, 'KEC', 9, 20), row(2019, 'KEC', 7, 1), row(2020, 'KEC', 7, 30)],
            TEAMS,
        );
        expect(main.map((j) => [j.number, j.gp])).toEqual([
            [7, 31],
            [9, 20],
        ]);
        expect(main[0].title).toBe('Nr. 7, Kölner Haie, 2019/20–2020/21, 31 Spiele');
        expect(brief).toEqual([]);
    });

    test('separates numbers below the minimum share of the games for the team', () => {
        const { main, brief } = buildJerseys(
            [row(2019, 'KEC', 7, 95), row(2020, 'KEC', 8, 5), row(2020, 'KEC', 9, 1)],
            TEAMS,
        );
        // 5 of 101 games are just below 5 %
        expect(main.map((j) => j.number)).toEqual([7]);
        expect(describeBriefJerseys(brief)).toBe('8 (KEC, 5 Spiele), 9 (KEC, 1 Spiel)');
    });

    test('keeps a jersey worn in exactly the minimum share', () => {
        const { main } = buildJerseys([row(2019, 'KEC', 7, 95), row(2020, 'KEC', 8, 5)], TEAMS);
        expect(main.map((j) => j.number)).toEqual([7, 8]);
    });

    test('measures the share per team, keeping the only jersey of a short stint', () => {
        const { main } = buildJerseys([row(2008, 'FRA', 19, 500), row(2010, 'KEC', 7, 1)], TEAMS);
        expect(main.map((j) => j.team)).toEqual(['FRA', 'KEC']);
    });

    test("draws a renamed team's jerseys separately, but counts it as one team", () => {
        const { main, brief } = buildJerseys(
            [row(2009, 'FRA', 19, 50), row(2022, 'FRA', 19, 50), row(2023, 'FRA', 91, 1)],
            TEAMS,
        );
        expect(main.map((j) => [j.full_name, j.gp])).toEqual([
            ['Frankfurt Lions', 50],
            ['Löwen Frankfurt', 50],
        ]);
        // the share is measured over all of the team's games, whatever it was called
        expect(brief.map((j) => j.number)).toEqual([91]);
    });
});

test.describe('buildWearers', () => {
    function wearerRow(id, name, season, team, gp) {
        return Object.assign(row(season, team, undefined, gp), { player_id: id, full_name: name });
    }

    const ROWS = [
        wearerRow('1', 'Test van Player', 2021, 'KEC', 5),
        wearerRow('1', 'Test van Player', 2007, 'KEC', 50),
        wearerRow('1', 'Test van Player', 2008, 'KEC', 40),
        wearerRow('1', 'Test van Player', 2009, 'FRA', 1),
        wearerRow('g2x', 'Other Player', 2022, 'FRA', 1),
    ];

    test('sums up all clubs of a player without a minimum share', () => {
        const wearers = buildWearers(ROWS, TEAMS, 17);
        expect(wearers.map((w) => [w.player_id, w.teams_label, w.seasons_label, w.gp])).toEqual([
            ['1', 'Köln, Frankfurt', '2007/08–2009/10, 2021/22', 96],
            ['g2x', 'Frankfurt', '2022/23', 1],
        ]);
        expect(wearers[0].last_name).toBe('Player');
        expect(wearers[0].jerseys.map((j) => j.title)).toEqual([
            'Nr. 17, Kölner Haie, 2007/08–2008/09, 2021/22, 95 Spiele',
            'Nr. 17, Frankfurt Lions, 2009/10, 1 Spiel',
        ]);
    });

    test('splits a player into stages, a return to a club being a new one', () => {
        const [wearer, other] = buildWearers(ROWS, TEAMS, 17);
        expect(wearer.stages.map((s) => [s.full_name, s.seasons_label, s.gp])).toEqual([
            ['Kölner Haie', '2007/08–2008/09', 90],
            ['Frankfurt Lions', '2009/10', 1],
            ['Kölner Haie', '2021/22', 5],
        ]);
        expect(other.stages).toHaveLength(1);
    });

    test('only counts seasons and games passing the filters', () => {
        const wearers = buildWearers(ROWS, TEAMS, 17, { from_season: 2008, to_season: 2009 });
        expect(wearers.map((w) => [w.player_id, w.seasons_label, w.gp])).toEqual([
            ['1', '2008/09–2009/10', 41],
        ]);
        const [wearer] = buildWearers(ROWS, TEAMS, 17, { team: 'KEC' });
        expect([wearer.gp, wearer.stages.length]).toEqual([95, 1]);
    });

    test('names a location only once for several clubs', () => {
        const [wearer] = buildWearers(
            [
                wearerRow('1', 'Test Player', 2009, 'FRA', 1),
                wearerRow('1', 'Test Player', 2022, 'FRA', 1),
            ],
            TEAMS,
            17,
        );
        expect([wearer.teams_label, wearer.stages.length]).toEqual(['Frankfurt', 2]);
    });

    test('returns nothing for a number nobody wore', () => {
        expect(buildWearers([], TEAMS, 99)).toEqual([]);
    });

    test('lists active teams before historic ones, each by location', () => {
        const teams = [
            { abbr: 'WOB', location: 'Wolfsburg', full_name: 'Grizzlys Wolfsburg', active: true },
            { abbr: 'CAP', location: 'Berlin', full_name: 'Berlin Capitals', active: false },
            ...TEAMS.map((team) => Object.assign({ active: true }, team)),
        ];
        const rows = [
            row(2020, 'WOB', 17, 1),
            row(2000, 'FRA', 17, 1),
            row(2000, 'CAP', 17, 1),
            row(2022, 'FRA', 17, 1),
        ];
        expect(listTeams(rows, teams)).toEqual([
            { abbr: 'FRA', full_name: 'Löwen Frankfurt' },
            { abbr: 'WOB', full_name: 'Grizzlys Wolfsburg' },
            { abbr: 'CAP', full_name: 'Berlin Capitals' },
        ]);
        // the selected team is listed in its place, even if nobody wore the number for it
        expect(listTeams(rows, teams, 'KEC').map((team) => team.abbr)).toEqual([
            'FRA',
            'KEC',
            'WOB',
            'CAP',
        ]);
    });
});
