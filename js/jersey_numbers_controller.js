app.controller(
    'jerseyNumbersController',
    function ($scope, $http, $location, $q, $routeParams, svc, cfgLoader, config) {
        const ctrl = this;
        $scope.svc = svc;

        ctrl.numbers = JerseyUtils.VALID_NUMBERS;
        const requestedNumber = parseInt($routeParams.number);
        ctrl.number = ctrl.numbers.includes(requestedNumber) ? requestedNumber : ctrl.numbers[0];
        svc.setTitle('DEL-Rückennummern: Nr. ' + ctrl.number);

        // the filters are kept in the address, so that they survive switching to another number
        const search = $location.search();
        ctrl.first_season = 1994;
        ctrl.last_season = config.defaultSeason;
        const seasonFromSearch = function (value, defaultSeason) {
            const season = parseInt(value);
            return season >= ctrl.first_season && season <= ctrl.last_season
                ? season
                : defaultSeason;
        };
        ctrl.team = search.team || null;
        ctrl.from_season = seasonFromSearch(search.from, ctrl.first_season);
        ctrl.to_season = Math.max(ctrl.from_season, seasonFromSearch(search.to, ctrl.last_season));

        // sort criteria by column, columns not listed are sorted by their own values
        ctrl.sortCriteria = {
            last_name: ['last_name', 'player_name'],
            team: ['teams_label', '-gp'],
            season: ['first_season', 'last_season', '-gp'],
            gp: ['gp', '-first_season'],
        };
        ctrl.sortConfig = {
            sortKey: 'gp',
            sortCriteria: ctrl.sortCriteria['gp'],
            sortDescending: true,
        };

        // expanded players by id
        ctrl.expanded = {};

        $http.get('./cfg/columns_jersey_numbers.json').then(function (res) {
            ctrl.stats_cols = res.data;
        });

        $q.all([
            cfgLoader.teamsHistoric(),
            $http.get('data/jersey_numbers/per_number/' + ctrl.number + '.json'),
        ])
            .then(function ([teamsRes, res]) {
                ctrl.all_teams = teamsRes.data;
                ctrl.rows = res.data.players;
            })
            .catch(function () {
                ctrl.all_teams = [];
                ctrl.rows = [];
            })
            .then(function () {
                // the selected team stays available, even if nobody wore the number for it
                ctrl.teams = JerseyUtils.listTeams(ctrl.rows, ctrl.all_teams, ctrl.team);
                ctrl.filterWearers();
            });

        ctrl.changeNumber = function () {
            $location.path('/jersey_numbers/' + ctrl.number);
        };

        ctrl.changeFilter = function () {
            $location
                .search('team', ctrl.team || null)
                .search('from', ctrl.from_season > ctrl.first_season ? ctrl.from_season : null)
                .search('to', ctrl.to_season < ctrl.last_season ? ctrl.to_season : null)
                .replace();
            ctrl.filterWearers();
        };

        ctrl.filterWearers = function () {
            ctrl.wearers = JerseyUtils.buildWearers(ctrl.rows, ctrl.all_teams, ctrl.number, {
                team: ctrl.team,
                from_season: ctrl.from_season,
                to_season: ctrl.to_season,
            });
        };

        // word joiners keep a span of seasons (2015/16–2017/18) in one line, only lists are wrapped
        ctrl.formatSeasonsForTable = function (wearer) {
            return wearer.seasons_label.replace(/–/g, '\u{2060}–\u{2060}');
        };

        ctrl.isExpandable = function (wearer) {
            return wearer.stages.length > 1;
        };

        ctrl.isExpanded = function (wearer) {
            return ctrl.isExpandable(wearer) && !!ctrl.expanded[wearer.player_id];
        };

        ctrl.toggle = function (wearer) {
            if (!ctrl.isExpandable(wearer)) return;
            ctrl.expanded[wearer.player_id] = !ctrl.expanded[wearer.player_id];
        };
    },
);
