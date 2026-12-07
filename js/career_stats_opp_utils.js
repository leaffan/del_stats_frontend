/* global module */
// Pure helpers for the opponent filter of player_career_controller.js: turning a player's
// per-opponent rows (data/career_stats_opp/per_player/<id>.json) into season rows that the
// career table can display, and checking them against the player's career stats.
(function (root) {
    // counting stats of a skater's per-opponent row (same names as in the career stats)
    const SKATER_STATS = ['gp', 'g', 'a', 'pts', 'plus_minus', 'pim', 'ppg', 'shg', 'gwg', 'sog'];
    // counting stats of a goalie's per-opponent row (same names as in the career stats)
    const GOALIE_STATS = ['gp', 'w', 'l', 't', 'so', 'sl_so', 'sa', 'ga', 'toi'];

    // a team season is identified by season, season type and team
    function teamSeasonKey(row) {
        return row.season + '|' + row.season_type + '|' + row.team;
    }

    // summing rows by team season, a stat's sum is null if any of the rows has no value for it
    // (structural gaps like plus_minus before 2017/18 or sog before 1998/99)
    function sumByTeamSeason(rows, stats) {
        const sums = {};
        rows.forEach((row) => {
            const key = teamSeasonKey(row);
            const sum = sums[key] || (sums[key] = {});
            stats.forEach((stat) => {
                if (row[stat] === null || row[stat] === undefined || sum[stat] === null) {
                    sum[stat] = null;
                } else {
                    sum[stat] = (sum[stat] || 0) + row[stat];
                }
            });
        });
        return sums;
    }

    // comparing a team season's career sums with its sums over all opponents, returning a list of
    // deviations [{stat, career, opp}], missing values (null or undefined) are gaps, not deviations
    function findMismatches(careerTotals, oppTotals, statsCategories) {
        if (!careerTotals || !oppTotals) {
            return [];
        }
        const mismatches = [];
        statsCategories.forEach((statCategory) => {
            const careerValue = careerTotals[statCategory];
            const oppValue = oppTotals[statCategory];
            if (careerValue != null && oppValue != null && careerValue !== oppValue) {
                mismatches.push({ stat: statCategory, career: careerValue, opp: oppValue });
            }
        });
        return mismatches;
    }

    // building displayable season rows against one opponent: order and age are taken from the
    // team season's first career row, rows whose sums over all opponents deviate from the career
    // stats get a list of mismatches
    function buildOpponentSeasons(careerSeasons, oppRows, opp, stats) {
        // leaving out combined regular seasons (order == 0), they are re-built for the opponent
        const careerRows = careerSeasons.filter((season) => season.order > 0);
        const careerSums = sumByTeamSeason(careerRows, stats);
        const oppSums = sumByTeamSeason(oppRows, stats);
        return oppRows
            .filter((row) => row.opp === opp)
            .map((row) => {
                const key = teamSeasonKey(row);
                const careerRow = careerRows
                    .filter((season) => teamSeasonKey(season) === key)
                    .sort((a, b) => a.order - b.order)[0];
                const season = Object.assign({}, row, {
                    order: careerRow ? careerRow.order : 1,
                    age: careerRow ? careerRow.age : null,
                });
                const mismatches = findMismatches(careerSums[key], oppSums[key], stats);
                if (mismatches.length) {
                    season.mismatches = mismatches;
                }
                return season;
            });
    }

    // sorting opponents: active teams first, then historic ones, each alphabetically by location
    function sortOpponents(opps, teams) {
        const lookup = {};
        teams.forEach((team) => (lookup[team.abbr] = team));
        const team = (abbr) => lookup[abbr] || { abbr: abbr, location: abbr, active: false };
        return Array.from(new Set(opps)).sort((a, b) => {
            const [teamA, teamB] = [team(a), team(b)];
            if (Boolean(teamA.active) !== Boolean(teamB.active)) {
                return teamA.active ? -1 : 1;
            }
            return teamA.location.localeCompare(teamB.location, 'de') || a.localeCompare(b);
        });
    }

    // describing mismatches for a tooltip, e.g. 'GP: 50 statt 52, P: 10 statt 11'
    function describeMismatches(mismatches, labels) {
        return mismatches
            .map((m) => (labels[m.stat] || m.stat) + ': ' + m.opp + ' statt ' + m.career)
            .join(', ');
    }

    // grouping the skater and goalie rows of a per-opponent file (data/career_stats_opp/per_opp/<OPP>.json)
    // by player id as used in the career stats ranking (current id, otherwise g<generic id>), each row
    // with the age of the matching row of the player's career (careers: [{id, seasons}], id being the
    // current id as number or the generic id as string)
    function groupOpponentRowsByPlayer(oppFile, careers) {
        const ages = {};
        careers.forEach((career) => {
            const playerId = typeof career.id === 'number' ? String(career.id) : 'g' + career.id;
            career.seasons.forEach(
                (season) => (ages[playerId + '|' + teamSeasonKey(season)] = season.age),
            );
        });
        const rowsByPlayer = {};
        (oppFile.skaters || []).concat(oppFile.goalies || []).forEach((row) => {
            const season = Object.assign({}, row, { age: ages[row.id + '|' + teamSeasonKey(row)] });
            (rowsByPlayer[row.id] = rowsByPlayer[row.id] || []).push(season);
        });
        return rowsByPlayer;
    }

    const api = {
        SKATER_STATS: SKATER_STATS,
        GOALIE_STATS: GOALIE_STATS,
        teamSeasonKey: teamSeasonKey,
        sumByTeamSeason: sumByTeamSeason,
        findMismatches: findMismatches,
        buildOpponentSeasons: buildOpponentSeasons,
        sortOpponents: sortOpponents,
        describeMismatches: describeMismatches,
        groupOpponentRowsByPlayer: groupOpponentRowsByPlayer,
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.CareerStatsOppUtils = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
