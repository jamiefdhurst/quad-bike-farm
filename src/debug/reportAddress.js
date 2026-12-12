// The frame report's farm (#1780): with `?report` in the address, the budget's seed, weather and hour are added to it before anything reads
// it, so the start screen, the save and the game all see a seeded farm, which never loads or writes the save. Imported first by both of the
// page's scripts (src/start/startScreen.js runs before src/main.js).
import { reportSearch } from './frameReport.js';

const search = reportSearch(location.search);
if (search) history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`);
