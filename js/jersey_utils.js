/* global module */
// Pure helpers for displaying jersey numbers as jerseys in team colors (cfg/teams_historic.json):
// those of a player's career (rows of data/jersey_numbers/per_player/<id>.json: {season, team,
// number, gp, first_date, last_date}) and the players who wore a number (rows of
// data/jersey_numbers/per_number/<number>.json: the same with player_id and full_name instead of
// number).
(function (root) {
    // numbers the backend provides a file for
    const VALID_NUMBERS = Array.from({ length: 99 }, (_, index) => index + 1);
    // A jersey (team and number) is only drawn if it was worn in at least this share of the
    // player's games for that team, otherwise it is listed as worn for a short time. Measured per
    // team, not over the whole career, so that every team of a player keeps at least one jersey.
    // Also documented in docs/export_jersey_numbers.md of the del_archive repository.
    const MIN_TEAM_SHARE = 0.05;
    // border, background and number of teams without colors
    const DEFAULT_COLORS = ['#6C757D', '#FFFFFF', '#6C757D'];

    // name, location and colors of a team in a season: it may have had another name and other colors
    // earlier (earlier: [{to_season, full_name, colors}] in the team's configuration)
    function teamInSeason(teams, abbr, season) {
        const team = teams.find((t) => t.abbr === abbr) || {};
        const earlier = (team.earlier || []).find((club) => season <= club.to_season);
        const club = earlier || team;
        return {
            full_name: club.full_name || abbr,
            location: club.location || team.location || abbr,
            colors: club.colors || DEFAULT_COLORS,
        };
    }

    function formatSeason(season) {
        return season + '/' + String(season + 1).slice(-2);
    }

    // formatting seasons as a list of spans of consecutive seasons, e.g. 2015/16, 2017/18–2019/20
    function formatSeasons(seasons) {
        const spans = [];
        [...new Set(seasons)]
            .sort((a, b) => a - b)
            .forEach((season) => {
                const span = spans[spans.length - 1];
                if (span && span[1] === season - 1) {
                    span[1] = season;
                } else {
                    spans.push([season, season]);
                }
            });
        return spans
            .map(([from, to]) =>
                from === to ? formatSeason(from) : formatSeason(from) + '–' + formatSeason(to),
            )
            .join(', ');
    }

    function formatGames(gp) {
        return gp + (gp === 1 ? ' Spiel' : ' Spiele');
    }

    function compareFirstDates(a, b) {
        return a.first_date < b.first_date ? -1 : a.first_date > b.first_date ? 1 : 0;
    }

    // summing up a player's rows to one jersey per club and number, in order of the first game
    function sumUpJerseys(rows, teams) {
        const jerseys = new Map();
        rows.forEach((row) => {
            const team = teamInSeason(teams, row.team, row.season);
            const key = team.full_name + '|' + row.number;
            if (!jerseys.has(key)) {
                jerseys.set(key, {
                    number: row.number,
                    team: row.team,
                    full_name: team.full_name,
                    location: team.location,
                    colors: team.colors,
                    gp: 0,
                    first_date: row.first_date,
                    seasons: [],
                });
            }
            const jersey = jerseys.get(key);
            jersey.gp += row.gp;
            jersey.seasons.push(row.season);
            if (row.first_date < jersey.first_date) {
                jersey.first_date = row.first_date;
            }
        });
        const sorted = [...jerseys.values()].sort(compareFirstDates);
        sorted.forEach((jersey) => (jersey.title = describeJersey(jersey)));
        return sorted;
    }

    function describeJersey(jersey) {
        return [
            'Nr. ' + jersey.number,
            jersey.full_name,
            formatSeasons(jersey.seasons),
            formatGames(jersey.gp),
        ].join(', ');
    }

    // summing up a player's rows to one jersey per team and number, in order of the first game with
    // it, returning those to be drawn (main) and those only worn for a short time (brief)
    function buildJerseys(rows, teams) {
        const teamGames = {};
        const sorted = sumUpJerseys(rows, teams);
        sorted.forEach((jersey) => {
            teamGames[jersey.team] = (teamGames[jersey.team] || 0) + jersey.gp;
        });
        const isMain = (jersey) => jersey.gp / teamGames[jersey.team] >= MIN_TEAM_SHARE;
        return {
            main: sorted.filter(isMain),
            brief: sorted.filter((jersey) => !isMain(jersey)),
        };
    }

    // listing jerseys only worn for a short time, e.g. 4 (ING, 1 Spiel), 45 (KEV, 2 Spiele)
    function describeBriefJerseys(jerseys) {
        return jerseys
            .map((jersey) => `${jersey.number} (${jersey.team}, ${formatGames(jersey.gp)})`)
            .join(', ');
    }

    // splitting a player's rows with the same number into stages: consecutive seasons (or parts of
    // seasons) for the same club, a return after wearing the number for another club is a new stage
    function buildStages(rows, teams) {
        const stages = [];
        [...rows].sort(compareFirstDates).forEach((row) => {
            const club = teamInSeason(teams, row.team, row.season).full_name;
            const stage = stages[stages.length - 1];
            if (stage && stage.club === club) {
                stage.rows.push(row);
            } else {
                stages.push({ club: club, rows: [row] });
            }
        });
        return stages.map((stage) => {
            const [jersey] = sumUpJerseys(stage.rows, teams);
            return Object.assign(jersey, { seasons_label: formatSeasons(jersey.seasons) });
        });
    }

    // all teams in the rows (and the selected one, even if it isn't among them) as {abbr, full_name},
    // active teams first, then historic ones, each sorted by location. An abbreviation is one team
    // with its current name, even if the club had another name earlier.
    function listTeams(rows, teams, selected) {
        const abbrs = new Set(rows.map((row) => row.team));
        if (selected) {
            abbrs.add(selected);
        }
        return [...abbrs]
            .map(
                (abbr) =>
                    teams.find((team) => team.abbr === abbr) || {
                        abbr: abbr,
                        location: abbr,
                        full_name: abbr,
                    },
            )
            .sort(
                (a, b) =>
                    !!b.active - !!a.active ||
                    a.location.localeCompare(b.location, 'de') ||
                    a.full_name.localeCompare(b.full_name, 'de'),
            )
            .map((team) => ({ abbr: team.abbr, full_name: team.full_name }));
    }

    // summing up a number's rows to one entry per player over all clubs, regardless of how often it
    // was worn (no minimum share here). Only rows passing the filter ({team, from_season,
    // to_season}, all optional) count, so that games and seasons match the selection.
    function buildWearers(rows, teams, number, filter = {}) {
        const players = new Map();
        rows.filter(
            (row) =>
                (!filter.team || row.team === filter.team) &&
                (!filter.from_season || row.season >= filter.from_season) &&
                (!filter.to_season || row.season <= filter.to_season),
        ).forEach((row) => {
            if (!players.has(row.player_id)) {
                players.set(row.player_id, []);
            }
            players.get(row.player_id).push(Object.assign({}, row, { number: number }));
        });
        return [...players.entries()].map(([playerId, playerRows]) => {
            const seasons = playerRows.map((row) => row.season);
            const jerseys = sumUpJerseys(playerRows, teams);
            const name = playerRows[0].full_name;
            return {
                player_id: playerId,
                player_name: name,
                // the data only has full names, the last word is good enough for sorting
                last_name: name.split(' ').pop(),
                jerseys: jerseys,
                // clubs from the same location are only told apart by their jerseys and stages
                teams_label: [...new Set(jerseys.map((jersey) => jersey.location))].join(', '),
                stages: buildStages(playerRows, teams),
                gp: playerRows.reduce((sum, row) => sum + row.gp, 0),
                first_season: Math.min(...seasons),
                last_season: Math.max(...seasons),
                seasons_label: formatSeasons(seasons),
            };
        });
    }

    const api = {
        VALID_NUMBERS: VALID_NUMBERS,
        MIN_TEAM_SHARE: MIN_TEAM_SHARE,
        DEFAULT_COLORS: DEFAULT_COLORS,
        teamInSeason: teamInSeason,
        formatSeasons: formatSeasons,
        buildJerseys: buildJerseys,
        buildStages: buildStages,
        buildWearers: buildWearers,
        listTeams: listTeams,
        describeBriefJerseys: describeBriefJerseys,
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.JerseyUtils = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
