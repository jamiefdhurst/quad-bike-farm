import { clothesSuite } from './helpers/clothesThrough.js';

// Layers over layers at the figures the girls had until #2302 (`figure large`), as every other clothes file has them at their ordinary ones.
for (const id of ['amy', 'jess']) clothesSuite(id, 0, { figure: 'large', names: ['cardiganJumperCoat', 'jumper'] });
