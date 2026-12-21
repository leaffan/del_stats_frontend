/* global module */
// Pure helpers for displaying the jersey numbers of a player's career (rows of
// data/jersey_numbers/per_player/<id>.json: {season, team, number, gp, first_date, last_date})
// as jerseys in team colors (cfg/teams_historic.json).
(function (root) {
    // A jersey (team and number) is only drawn if it was worn in at least this share of the
    // player's games for that team, otherwise it is listed as worn for a short time. Measured per
    // team, not over the whole career, so that every team of a player keeps at least one jersey.
    // Also documented in docs/export_jersey_numbers.md of the del_archive repository.
    const MIN_TEAM_SHARE = 0.05;
    // border, background and number of teams without colors
    const DEFAULT_COLORS = ['#6C757D', '#FFFFFF', '#6C757D'];

    // name and colors of a team in a season: an abbreviation may have been used by an earlier club
    // (earlier: [{to_season, full_name, colors}] in the team's configuration)
    function teamInSeason(teams, abbr, season) {
        const team = teams.find((t) => t.abbr === abbr) || {};
        const earlier = (team.earlier || []).find((club) => season <= club.to_season);
        const club = earlier || team;
        return {
            full_name: club.full_name || abbr,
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

    // summing up a player's rows to one jersey per team and number, in order of the first game with
    // it, returning those to be drawn (main) and those only worn for a short time (brief)
    function buildJerseys(rows, teams) {
        const jerseys = new Map();
        const teamGames = {};
        rows.forEach((row) => {
            const team = teamInSeason(teams, row.team, row.season);
            const key = team.full_name + '|' + row.number;
            if (!jerseys.has(key)) {
                jerseys.set(key, {
                    number: row.number,
                    team: row.team,
                    full_name: team.full_name,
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
            teamGames[team.full_name] = (teamGames[team.full_name] || 0) + row.gp;
        });
        const sorted = [...jerseys.values()].sort((a, b) =>
            a.first_date < b.first_date ? -1 : a.first_date > b.first_date ? 1 : 0,
        );
        sorted.forEach((jersey) => {
            jersey.title = [
                'Nr. ' + jersey.number,
                jersey.full_name,
                formatSeasons(jersey.seasons),
                formatGames(jersey.gp),
            ].join(', ');
        });
        const isMain = (jersey) => jersey.gp / teamGames[jersey.full_name] >= MIN_TEAM_SHARE;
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

    const api = {
        MIN_TEAM_SHARE: MIN_TEAM_SHARE,
        DEFAULT_COLORS: DEFAULT_COLORS,
        teamInSeason: teamInSeason,
        formatSeasons: formatSeasons,
        buildJerseys: buildJerseys,
        describeBriefJerseys: describeBriefJerseys,
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.JerseyUtils = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
