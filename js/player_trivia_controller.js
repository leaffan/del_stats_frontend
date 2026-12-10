app.controller('playerTriviaController', function ($scope, $http, svc, config, triviaPageBehavior) {
    let ctrl = this;
    $scope.svc = svc;
    svc.setTitle('DEL-Spieler-Trivia');

    triviaPageBehavior(ctrl, {
        configUrl: './cfg/columns_player_trivia.json',
        dataFolder: 'data/historic_trivia/',
        // the age-record categories (youngest/oldest at a milestone game or
        // goal) carry date_of_birth + game_date but no precomputed age, so a
        // numeric sort key is derived here once per row instead of shipping
        // a redundant field in the data; display still goes through
        // svc.calculateAge for the human-readable "X Jahre Y Monate Z Tage"
        //
        // ir_streaks_full_seasons carries first_name/last_name instead of a
        // combined "name" (unlike every other category here), and a
        // from_season/to_season pair instead of a single "season" field -
        // both are derived here so the shared player_column/season_identifier
        // rendering and the season range filter work without special-casing
        // this category in the template
        postProcessData: function (data) {
            return data.map(function (row) {
                if (row.date_of_birth && row.game_date) {
                    row._age_days = moment(row.game_date).diff(moment(row.date_of_birth), 'days');
                }
                if (row.first_name && row.last_name) {
                    row.name = row.first_name + ' ' + row.last_name;
                }
                if (row.from_season !== undefined && row.to_season !== undefined) {
                    row.season = [row.from_season, row.to_season];
                }
                if (row.start_season !== undefined && row.end_season !== undefined) {
                    prepareGoalieStreak(row);
                }
                return row;
            });
        },
    });

    // the goalie streaks (data/goalie_streaks/, see the backend's
    // update_goalie_streaks.py) carry full_name, a comma-separated "teams"
    // string, start_season/end_season and a player_id that is already the
    // id of the player_career route ("123", or "g123" for a player without
    // current id) - all brought into the shapes the shared rendering expects
    // here. The raw player_id is kept for joining the streak's games
    function prepareGoalieStreak(row) {
        row._streak_key = row.player_id + '|' + row.start_date;
        row.name = row.full_name;
        row.teams = row.teams.split(',');
        row.season =
            row.start_season === row.end_season
                ? row.start_season
                : [row.start_season, row.end_season];
        // playerLinkId adds the 'g' prefix back to string ids
        row.player_id = /^\d+$/.test(row.player_id)
            ? Number(row.player_id)
            : row.player_id.replace(/^g/, '');
        // an open streak is only "on-going" if it reaches into the running
        // season, otherwise it ended with the goalie's career
        row.current = row.open && row.end_season === config.defaultSeason;
    }

    // hiding streaks that contain appearances without a decision (e.g. a
    // goalie relieved or replaced in a game in between), off by default
    ctrl.hideSkipped = false;

    ctrl.hasSkippedConcept = function () {
        return !!(
            ctrl.trivia_data &&
            ctrl.trivia_data.length &&
            ctrl.trivia_data[0].skipped_no_decision !== undefined
        );
    };

    ctrl.skippedFilter = function (row) {
        if (!ctrl.hideSkipped || !ctrl.hasSkippedConcept()) return true;
        return !row.skipped_no_decision;
    };

    // the games of a streak, shown below its row on click: loaded per season
    // type (games_file) on first use and grouped by streak key
    ctrl.streakGames = {};
    ctrl.expandedStreaks = {};

    ctrl.isExpandable = function (row) {
        let seasonType = ctrl.currentSeasonType();
        return !!(seasonType && seasonType.games_file && row._streak_key);
    };

    ctrl.isExpanded = function (row) {
        return !!ctrl.expandedStreaks[row._streak_key];
    };

    ctrl.toggleStreak = function (row) {
        if (!ctrl.isExpandable(row)) return;
        ctrl.expandedStreaks[row._streak_key] = !ctrl.expandedStreaks[row._streak_key];
        let gamesFile = ctrl.currentSeasonType().games_file;
        if (ctrl.streakGames[gamesFile]) return;
        ctrl.streakGames[gamesFile] = {};
        $http.get(ctrl.currentDataFolder() + gamesFile).then(function (res) {
            let grouped = {};
            res.data.forEach(function (game) {
                let key = game.player_id + '|' + game.start_date;
                (grouped[key] = grouped[key] || []).push(game);
            });
            ctrl.streakGames[gamesFile] = grouped;
        });
    };

    ctrl.gamesOfStreak = function (row) {
        let gamesFile = ctrl.currentSeasonType().games_file;
        return (ctrl.streakGames[gamesFile] || {})[row._streak_key] || [];
    };

    // own team, then the opponent with "vs." for a home and "@" for a road
    // game (neither for the few archive games without game details)
    ctrl.formatStreakGameTeams = function (game) {
        let separator = { home: ' vs. ', road: ' @ ' }[game.home_road] || ' – ';
        return (
            ctrl.team_location_lookup[game.team] + separator + ctrl.team_location_lookup[game.opp]
        );
    };

    ctrl.formatStreakGameScore = function (game) {
        return game.score.replace('-', ':') + (game.so ? ' (PS)' : game.ot ? ' (VL)' : '');
    };

    // resolves a "player_column"'s id field to the id the player_career route
    // expects: a numeric c_id is used as-is, but a string is a raw g_id that
    // (unlike career_stats' pre-resolved player_id) still needs its 'g'
    // prefix added here, since per_player files for those players are named
    // "g<g_id>.json", not "<g_id>.json"
    ctrl.playerLinkId = function (row, col) {
        let id = row[col.id_field];
        return typeof id === 'string' ? 'g' + id : id;
    };

    // renders a "team_column" cell that may hold either a single team
    // abbreviation (every existing category, shown with its full name) or a
    // list of them (ir_streaks_full_seasons: every team a player represented
    // during the streak) - the array shape is also the signal to use the
    // shorter location name instead, since up to four full names in one
    // cell stop being scannable
    ctrl.formatTeamColumn = function (row, col) {
        let value = row[col.data_key];
        if (Array.isArray(value)) {
            return value.map((team) => ctrl.team_location_lookup[team]).join(', ');
        }
        return ctrl.team_full_name_lookup[value];
    };

    ctrl.nameFilter = '';

    // finds the data_key of the (single) "player_column" in the current
    // season type, so the name search stays category-agnostic even though a
    // future category (hattricks, first shutouts, ...) may name its player
    // field differently than "scorer"
    ctrl.playerColumnField = function () {
        let seasonType = ctrl.currentSeasonType();
        if (!seasonType) return null;
        let col = seasonType.columns.find((col) => col.player_column);
        return col ? col.data_key : null;
    };

    ctrl.nameFilterFn = function (row) {
        if (!ctrl.nameFilter) return true;
        let field = ctrl.playerColumnField();
        if (!field) return true;
        return (row[field] || '').toLowerCase().indexOf(ctrl.nameFilter.toLowerCase()) !== -1;
    };

    // formats the age at a milestone (game_date/goal_date) as "X Jahre Y
    // Monate Z Tage", reusing the same date-diff logic already used for a
    // player's current age on player_career.html/player_information.html -
    // just called with a historical second date instead of "now"
    ctrl.formatAge = function (row, col) {
        return svc.calculateAge(row.date_of_birth, new Date(row[col.age_reference_field]));
    };

    // buckets the raw position code (C, D, F, G, LD, LW, RD, RW, ...) into
    // the same three groups used by the position filter on career_stats/
    // player_stats (Torhüter/Verteidiger/Stürmer), since these categories
    // use the granular position codes rather than career_stats' GK/DE/FO
    ctrl.positionFilterFn = function (row) {
        if (!ctrl.positionFilter || row.position === undefined) return true;
        if (ctrl.positionFilter === 'GK') return row.position.startsWith('G');
        if (ctrl.positionFilter === 'DE') return row.position.includes('D');
        return !row.position.startsWith('G') && !row.position.includes('D');
    };

    ctrl.initFromRoute();
});
