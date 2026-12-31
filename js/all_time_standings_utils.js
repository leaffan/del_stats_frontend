/* global module */
// Pure helpers for the all-time standings, calculated from all team games in DEL history
// (data/all_time_standings/team_games.json: {as_of_season, fields, games}, games being lists of
// values in the order of fields, one per team and game). The fields are documented in
// docs/export_all_time_standings.md of the del_archive repository.
(function (root) {
    // months in the order of a season
    const MONTHS = [8, 9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7];
    // phases to select from, playdowns are part of the playoffs
    const PHASES = { RS: ['RS'], PO: ['PO', 'PD'] };
    // results counted for a team, games without a result (not played as a team withdrew) have none
    const RESULTS = ['rw', 'ow', 'sw', 't', 'ol', 'sl', 'rl'];

    // game situations to select from, same definitions as for the season's team stats (where they
    // are part of the data, see get_del_team_game_stats.py of the del_stats_backend repository)
    const SITUATIONS = {
        lead40: (game) => game.diff_40 > 0,
        tied40: (game) => game.diff_40 === 0,
        trail40: (game) => game.diff_40 < 0,
        lead20: (game) => game.diff_20 > 0,
        tied20: (game) => game.diff_20 === 0,
        trail20: (game) => game.diff_20 < 0,
        scored_first: (game) => game.scored_first === true,
        trailed_first: (game) => game.scored_first === false,
        one_goal: (game) => Math.abs(game.goal_diff) === 1,
        two_goal: (game) => Math.abs(game.goal_diff) === 2,
        three_goal: (game) => Math.abs(game.goal_diff) === 3,
        four_goal: (game) => Math.abs(game.goal_diff) > 3,
        max_lead_1: (game) => game.max_lead === 1,
        max_lead_2: (game) => game.max_lead === 2,
        max_lead_gt_2: (game) => game.max_lead > 2,
        max_deficit_1: (game) => game.max_deficit === -1,
        max_deficit_2: (game) => game.max_deficit === -2,
        max_deficit_gt_2: (game) => game.max_deficit < -2,
        rest_0: (game) => game.rest === 0,
        rest_1: (game) => game.rest === 1,
        rest_2: (game) => game.rest === 2,
        rest_3: (game) => game.rest === 3,
        b2b: (game) => game.b2b === true,
    };

    // turning the lists of values into one object per team and game, with the month added
    function parseGames(data) {
        return data.games.map((values) => {
            const game = {};
            data.fields.forEach((field, index) => (game[field] = values[index]));
            game.month = parseInt(game.game_date.slice(5, 7));
            return game;
        });
    }

    // months with games in the order of a season
    function listMonths(games) {
        const months = new Set(games.map((game) => game.month));
        return MONTHS.filter((month) => months.has(month));
    }

    // filter: {phase, home_road, situation, month, opp_team, from_season, to_season}, all optional
    function filterGames(games, filter = {}) {
        const isSituation = SITUATIONS[filter.situation];
        const phases = PHASES[filter.phase];
        return games.filter(
            (game) =>
                (!phases || phases.includes(game.phase)) &&
                (!filter.home_road || game.home_road === filter.home_road) &&
                (!filter.month || game.month === filter.month) &&
                (!filter.opp_team || game.opp_team === filter.opp_team) &&
                (!filter.from_season || game.season >= filter.from_season) &&
                (!filter.to_season || game.season <= filter.to_season) &&
                // armchair games have an official result, but no situations
                (!isSituation || (!game.armchair && isSituation(game))),
        );
    }

    // names of the teams by abbreviation: {label, active, order}. Teams go by their location, those
    // sharing it with another one by their full name. The order is the one of locations, teams from
    // the same one are sorted by their first season in all of the games.
    function nameTeams(teams, games = []) {
        const firstSeasons = {};
        games.forEach((game) => {
            firstSeasons[game.team] = Math.min(firstSeasons[game.team] || Infinity, game.season);
        });
        const firstSeason = (team) => firstSeasons[team.abbr] || 9999;
        const counts = {};
        teams.forEach((team) => (counts[team.location] = (counts[team.location] || 0) + 1));
        const sorted = [...teams].sort(
            (a, b) => a.location.localeCompare(b.location, 'de') || firstSeason(a) - firstSeason(b),
        );
        const lookup = {};
        sorted.forEach((team, index) => {
            lookup[team.abbr] = {
                label: counts[team.location] > 1 ? team.full_name : team.location,
                active: !!team.active,
                order: index,
            };
        });
        return lookup;
    }

    function countChampionships(entry, filter, champions) {
        if (filter.opp_team) return 0;
        const from = entry.season || filter.from_season;
        const to = entry.season || filter.to_season;
        return Object.entries(champions).filter(
            ([season, champion]) =>
                champion === entry.team && (!from || season >= from) && (!to || season <= to),
        ).length;
    }

    // summing up games to one entry per team, only teams with games in the selection are listed.
    // Points are those awarded by the rule valid at the time, the points percentage is their share
    // of the points attainable at the time (two or three per game). Championships (champions: team by
    // season) are those won in the selected seasons, regardless of the other filters. They are not
    // counted if an opponent is selected, like in the players' career stats. Two more options are
    // part of the filter: only_active leaves out teams no longer in the league, single_seasons
    // returns one entry per team and season.
    function buildStandings(games, teams, filter = {}, champions = {}) {
        const names = nameTeams(teams, games);
        const standings = new Map();
        filterGames(games, filter).forEach((game) => {
            const key = filter.single_seasons ? game.team + game.season : game.team;
            if (!standings.has(key)) {
                const entry = { team: game.team, games_played: 0, points: 0, max_points: 0 };
                RESULTS.forEach((result) => (entry[result] = 0));
                standings.set(key, {
                    key: key,
                    season: filter.single_seasons ? game.season : null,
                    ...entry,
                    ...(names[game.team] || { label: game.team, active: false, order: -1 }),
                    score: 0,
                    opp_score: 0,
                    seasons: new Set(),
                });
            }
            const entry = standings.get(key);
            entry.games_played += 1;
            entry.points += game.points;
            entry.max_points += game.max_points;
            entry.score += game.score;
            entry.opp_score += game.opp_score;
            entry.seasons.add(game.season);
            if (game.result) {
                entry[game.result] += 1;
            }
        });
        const entries = [...standings.values()].filter(
            (entry) => !filter.only_active || entry.active,
        );
        return entries.map((entry) => ({
            ...entry,
            seasons: entry.seasons.size,
            // all wins and losses, regardless of when the game was decided
            w: entry.rw + entry.ow + entry.sw,
            l: entry.rl + entry.ol + entry.sl,
            score_diff: entry.score - entry.opp_score,
            championships: countChampionships(entry, filter, champions),
            pt_pctg: (entry.points / entry.max_points) * 100,
        }));
    }

    const api = {
        PHASES: PHASES,
        SITUATIONS: SITUATIONS,
        parseGames: parseGames,
        listMonths: listMonths,
        filterGames: filterGames,
        nameTeams: nameTeams,
        buildStandings: buildStandings,
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.AllTimeStandingsUtils = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
