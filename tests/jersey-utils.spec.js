const { test, expect } = require('@playwright/test');
const {
    DEFAULT_COLORS,
    teamInSeason,
    formatSeasons,
    buildJerseys,
    describeBriefJerseys,
} = require('../js/jersey_utils.js');
const teamsHistoric = require('../cfg/teams_historic.json');

const TEAMS = [
    { abbr: 'KEC', full_name: 'Kölner Haie', colors: ['#000000', '#E30613', '#FFFFFF'] },
    {
        abbr: 'FRA',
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

    test('does not mix up clubs sharing an abbreviation', () => {
        const { main } = buildJerseys([row(2009, 'FRA', 19, 500), row(2022, 'FRA', 19, 1)], TEAMS);
        expect(main.map((j) => [j.full_name, j.gp])).toEqual([
            ['Frankfurt Lions', 500],
            ['Löwen Frankfurt', 1],
        ]);
    });
});
