const { test, expect } = require('@playwright/test');
const {
    SITUATIONS,
    parseGames,
    listMonths,
    filterGames,
    nameTeams,
    buildStandings,
} = require('../js/all_time_standings_utils.js');
const teamsHistoric = require('../cfg/teams_historic.json');
const champions = require('../cfg/champions.json');
const columns = require('../cfg/columns_all_time_standings.json');

function game(extra = {}) {
    return {
        season: 2020,
        phase: 'RS',
        game_date: '2021-01-10',
        month: 1,
        team: 'KEC',
        opp_team: 'MAN',
        home_road: 'home',
        score: 3,
        opp_score: 1,
        result: 'rw',
        points: 3,
        max_points: 3,
        armchair: false,
        diff_20: 1,
        diff_40: 0,
        scored_first: true,
        goal_diff: 1,
        max_lead: 2,
        max_deficit: 0,
        rest: 1,
        b2b: false,
        ...extra,
    };
}

const ARMCHAIR = {
    armchair: true,
    diff_20: null,
    diff_40: null,
    scored_first: null,
    goal_diff: null,
    max_lead: null,
    max_deficit: null,
    rest: null,
    b2b: null,
};

function matchingSituations(entry) {
    return Object.keys(SITUATIONS).filter(
        (situation) => filterGames([entry], { situation }).length,
    );
}

test('parseGames restores objects from fields and values, listMonths follows the season', () => {
    const games = parseGames({
        as_of_season: 2026,
        fields: ['team', 'game_date'],
        games: [
            ['KEC', '2026-01-02'],
            ['MAN', '2025-10-03'],
            ['KEC', '2026-01-04'],
            ['MAN', '2025-09-12'],
        ],
    });

    expect(games[0]).toEqual({ team: 'KEC', game_date: '2026-01-02', month: 1 });
    expect(listMonths(games)).toEqual([9, 10, 1]);
});

test.describe('filterGames', () => {
    test('combines all filters', () => {
        const games = [
            game(),
            game({ phase: 'PO' }),
            game({ home_road: 'road' }),
            game({ month: 2 }),
            game({ opp_team: 'RBM' }),
            game({ season: 2018 }),
            game({ season: 2022 }),
            game({ diff_20: -1 }),
        ];
        const filter = {
            phase: 'RS',
            home_road: 'home',
            month: 1,
            opp_team: 'MAN',
            from_season: 2019,
            to_season: 2021,
            situation: 'lead20',
        };

        expect(filterGames(games, filter)).toEqual([games[0]]);
        expect(filterGames(games)).toHaveLength(games.length);
    });

    test('counts playdowns as playoffs', () => {
        const games = ['RS', 'PO', 'PD'].map((phase) => game({ phase }));

        expect(filterGames(games, { phase: 'RS' })).toEqual([games[0]]);
        expect(filterGames(games, { phase: 'PO' })).toEqual([games[1], games[2]]);
        expect(filterGames(games, { phase: '' })).toHaveLength(3);
    });

    test('recognizes situations', () => {
        expect(matchingSituations(game())).toEqual([
            'tied40',
            'lead20',
            'scored_first',
            'one_goal',
            'max_lead_2',
            'rest_1',
        ]);
        expect(
            matchingSituations(
                game({
                    diff_20: -1,
                    diff_40: -3,
                    scored_first: false,
                    goal_diff: -5,
                    max_lead: 0,
                    max_deficit: -5,
                    rest: 0,
                    b2b: true,
                }),
            ),
        ).toEqual([
            'trail40',
            'trail20',
            'trailed_first',
            'four_goal',
            'max_deficit_gt_2',
            'rest_0',
            'b2b',
        ]);
    });

    test('leaves out armchair games only if a situation is selected', () => {
        const armchair = game(ARMCHAIR);

        expect(filterGames([armchair], { phase: 'RS' })).toHaveLength(1);
        expect(matchingSituations(armchair)).toEqual([]);
    });
});

test('nameTeams uses full names for teams sharing a location', () => {
    const names = nameTeams(teamsHistoric);

    expect(names.KEC.label).toBe('Köln');
    expect(names.RBM.label).toBe('EHC Red Bull München');
    expect(names.MUC.label).toBe('München Barons');
    expect(new Set(Object.values(names).map((name) => name.label)).size).toBe(teamsHistoric.length);
    // umlauts are sorted like their base letters
    expect(names.KEC.order).toBeLessThan(names.KEV.order);
});

test('nameTeams sorts by location, then by first season', () => {
    const games = [
        game({ team: 'RBM', season: 2010 }),
        game({ team: 'MUC', season: 1999 }),
        game({ team: 'MUC', season: 2001 }),
        game({ team: 'MAD', season: 1994 }),
        game({ team: 'EBB', season: 1994 }),
    ];
    const names = nameTeams(teamsHistoric, games);

    expect(
        ['RBM', 'MUC', 'NIT', 'EBB', 'MAD', 'MAN'].sort((a, b) => names[a].order - names[b].order),
    ).toEqual(['EBB', 'MAN', 'MAD', 'MUC', 'RBM', 'NIT']);
});

test.describe('buildStandings', () => {
    test('sums up games by team with points percentages by the rule of the season', () => {
        const standings = buildStandings(
            [
                game(),
                game({
                    season: 1995,
                    result: 't',
                    score: 2,
                    opp_score: 2,
                    points: 1,
                    max_points: 2,
                }),
                game({
                    season: 1995,
                    result: 'ol',
                    score: 1,
                    opp_score: 2,
                    points: 1,
                    max_points: 2,
                }),
                game({ team: 'MAN', opp_team: 'KEC', result: 'rl', points: 0 }),
            ],
            teamsHistoric,
            {},
        );

        expect(standings.map((entry) => entry.team)).toEqual(['KEC', 'MAN']);
        expect(standings[0]).toMatchObject({
            label: 'Köln',
            active: true,
            seasons: 2,
            games_played: 3,
            w: 1,
            rw: 1,
            t: 1,
            l: 1,
            ol: 1,
            rl: 0,
            points: 5,
            score: 6,
            opp_score: 5,
            score_diff: 1,
        });
        expect(standings[0].pt_pctg).toBeCloseTo((5 / 7) * 100);
        Object.values(columns)
            .flat()
            .filter((column) => !['rank', 'team'].includes(column.data_key))
            .forEach((column) => expect(standings[0]).toHaveProperty(column.data_key));
    });

    test('counts championships of the selected seasons', () => {
        const titles = { 1994: 'KEC', 1995: 'DEG', 2001: 'KEC' };
        const count = (filter) =>
            buildStandings([game()], teamsHistoric, filter, titles)[0].championships;

        expect(count({})).toBe(2);
        expect(count({ phase: 'RS', to_season: 2020 })).toBe(2);
        expect(count({ from_season: 1995 })).toBe(1);
        expect(count({ opp_team: 'MAN' })).toBe(0);
    });

    test('lists single seasons and only active teams', () => {
        const games = [
            game({ season: 2001 }),
            game({ season: 2001 }),
            game({ season: 2002 }),
            game({ team: 'MUC', season: 2001 }),
        ];
        const titles = { 2001: 'KEC' };

        const seasons = buildStandings(games, teamsHistoric, { single_seasons: true }, titles);
        expect(seasons.map((e) => [e.team, e.season, e.games_played, e.championships])).toEqual([
            ['KEC', 2001, 2, 1],
            ['KEC', 2002, 1, 0],
            ['MUC', 2001, 1, 0],
        ]);
        expect(new Set(seasons.map((e) => e.key)).size).toBe(3);

        const active = buildStandings(games, teamsHistoric, { only_active: true }, titles);
        expect(active.map((e) => [e.team, e.season, e.games_played])).toEqual([['KEC', null, 3]]);
    });

    test('all champions are configured teams', () => {
        const abbrs = teamsHistoric.map((team) => team.abbr);
        Object.values(champions).forEach((team) => expect(abbrs).toContain(team));
    });

    test('counts games without result as played', () => {
        const [entry] = buildStandings(
            [game({ ...ARMCHAIR, result: null, points: 1, max_points: 2, score: 0, opp_score: 0 })],
            teamsHistoric,
        );

        expect(entry).toMatchObject({ games_played: 1, points: 1, rw: 0, t: 0, rl: 0 });
    });
});
