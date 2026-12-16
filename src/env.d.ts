// What the build gives the page that TypeScript cannot see for itself (#1889): the names vite.config.js `define`s.

/** The commit history with each commit's short hash, for the start screen and the game's version (vite.config.js). */
declare const __GIT_LOG_HASHES__: string | undefined;

/** The commit history (date and subject), for the FAQ page's "Recently changed" (vite.config.js). */
declare const __GIT_LOG__: string | undefined;

/** The FAQ's tips, for the start screen (vite.config.js). */
declare const __FAQ_TIPS__: string[] | undefined;
