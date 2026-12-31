app.controller(
    'allTimeStandingsController',
    function ($scope, $http, $location, $q, svc, cfgLoader, config) {
        const ctrl = this;
        $scope.svc = svc;
        svc.setTitle('Ewige Tabelle der DEL');

        ctrl.first_season = 1994;
        ctrl.last_season = config.defaultSeason;
        ctrl.current_season = config.defaultSeason;

        // the filters are kept in the address, so that a selection may be linked to
        const search = $location.search();
        const seasonFromSearch = function (value, defaultSeason) {
            const season = parseInt(value);
            return season >= ctrl.first_season && season <= ctrl.last_season
                ? season
                : defaultSeason;
        };
        ctrl.phase = search.phase in AllTimeStandingsUtils.PHASES ? search.phase : '';
        ctrl.home_road = ['home', 'road'].includes(search.home_road) ? search.home_road : '';
        ctrl.situation =
            search.situation in AllTimeStandingsUtils.SITUATIONS ? search.situation : '';
        ctrl.month = parseInt(search.month) || null;
        ctrl.opp_team = search.opp || null;
        ctrl.from_season = seasonFromSearch(search.from, ctrl.first_season);
        ctrl.to_season = Math.max(ctrl.from_season, seasonFromSearch(search.to, ctrl.last_season));

        ctrl.only_active = !!search.active;
        ctrl.single_seasons = !!search.single;

        // sort criteria by column, columns not listed are sorted by their own values
        ctrl.sortCriteria = {
            team: ['order', 'season'],
            season: ['season', '-points'],
            points: ['points', 'pt_pctg', 'score_diff', 'score'],
            championships: ['championships', 'points'],
        };
        const defaultSortConfig = {
            sortKey: 'points',
            sortCriteria: ctrl.sortCriteria['points'],
            sortDescending: true,
        };
        ctrl.sortConfig = defaultSortConfig;

        // single seasons have the season instead of the numbers of seasons and championships
        ctrl.selectColumns = function () {
            if (!ctrl.all_stats_cols) return;
            ctrl.stats_cols =
                ctrl.all_stats_cols[ctrl.single_seasons ? 'standings_per_season' : 'standings'];
            // the column sorted by may be gone
            if (!ctrl.stats_cols.some((col) => col.data_key === ctrl.sortConfig.sortKey)) {
                ctrl.sortConfig = defaultSortConfig;
            }
        };

        $http.get('./cfg/columns_all_time_standings.json').then(function (res) {
            ctrl.all_stats_cols = res.data;
            ctrl.selectColumns();
        });

        $q.all([
            cfgLoader.teamsHistoric(),
            $http.get('data/all_time_standings/team_games.json'),
            $http.get('./cfg/champions.json'),
        ])
            .then(function ([teamsRes, res, championsRes]) {
                ctrl.all_teams = teamsRes.data;
                ctrl.games = AllTimeStandingsUtils.parseGames(res.data);
                ctrl.champions = championsRes.data;
            })
            .catch(function () {
                ctrl.all_teams = [];
                ctrl.games = [];
            })
            .then(function () {
                ctrl.months = AllTimeStandingsUtils.listMonths(ctrl.games).map((month) => ({
                    month: month,
                    label: svc.germanMonths()[month - 1],
                }));
                // current teams first, both groups in the same order as in the table
                const names = AllTimeStandingsUtils.nameTeams(ctrl.all_teams, ctrl.games);
                const rank = ({ abbr }) =>
                    names[abbr] ? names[abbr].order + (names[abbr].active ? 0 : 1000) : 2000;
                ctrl.opponents = JerseyUtils.listTeams(
                    ctrl.games,
                    ctrl.all_teams,
                    ctrl.opp_team,
                ).sort((a, b) => rank(a) - rank(b));
                ctrl.filterStandings();
            });

        ctrl.changeFilter = function () {
            $location
                .search('phase', ctrl.phase || null)
                .search('home_road', ctrl.home_road || null)
                .search('situation', ctrl.situation || null)
                .search('month', ctrl.month || null)
                .search('opp', ctrl.opp_team || null)
                .search('from', ctrl.from_season > ctrl.first_season ? ctrl.from_season : null)
                .search('to', ctrl.to_season < ctrl.last_season ? ctrl.to_season : null)
                .search('active', ctrl.only_active ? 1 : null)
                .search('single', ctrl.single_seasons ? 1 : null)
                .replace();
            ctrl.selectColumns();
            ctrl.filterStandings();
        };

        ctrl.filterStandings = function () {
            if (!ctrl.games) return;
            ctrl.standings = AllTimeStandingsUtils.buildStandings(
                ctrl.games,
                ctrl.all_teams,
                {
                    phase: ctrl.phase,
                    home_road: ctrl.home_road,
                    situation: ctrl.situation,
                    month: ctrl.month,
                    opp_team: ctrl.opp_team,
                    from_season: ctrl.from_season,
                    to_season: ctrl.to_season,
                    only_active: ctrl.only_active,
                    single_seasons: ctrl.single_seasons,
                },
                ctrl.champions,
            );
        };
    },
);
