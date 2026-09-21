// config.js: every tunable number in one place.

// The Four Tempers from the show. Each bin tracks all four.
export const TEMPERS = ['WO', 'FC', 'DR', 'MA'];

export const TEMPER_INFO = {
    WO: { name: 'Woe', motion: 'sinks and sags' },
    FC: { name: 'Frolic', motion: 'skips and hops' },
    DR: { name: 'Dread', motion: 'trembles' },
    MA: { name: 'Malice', motion: 'lashes out sideways' },
};

export const BIN_COUNT = 5;

// Every file is the same size, so a file name always produces the same layout.
export const GRID_COLS = 64;
export const GRID_ROWS = 40;

// Hidden "scary" clusters planted in each file.
export const CLUSTERS_MIN = 16;
export const CLUSTERS_MAX = 20;
export const CLUSTER_SIZE_MIN = 5;
export const CLUSTER_SIZE_MAX = 12;

// Files are worked in this order. Cold Harbor comes last, like in the show.
export const FILES = [
    'Dranesville', 'Gaines Mill', 'Lexington', 'Malvern Hill',
    'Manassas', 'Seven Pines', 'The Wilderness', 'Antietam',
    'Gettysburg', 'Fredericksburg', 'Cedar Creek', 'Cold Harbor',
];
export const FINALE_FILE = 'Cold Harbor';

// One quarterly quota = every file above.
export const QUOTA = FILES.length;

// Perks unlock when the number of completed files reaches `at`.
export const PERKS = [
    {
        at: 1, id: 'finger-traps', name: 'Finger Traps',
        blurb: 'A set of finger traps has been placed at your desk. Please enjoy them responsibly.',
    },
    {
        at: 3, id: 'melon-bar', name: 'Melon Bar',
        blurb: 'A melon bar will be served in the break room. Cantaloupe is to be shared.',
    },
    {
        at: 6, id: 'mde', name: 'Music Dance Experience',
        blurb: 'You have earned a Music Dance Experience. Movement is encouraged but not required.',
    },
    {
        at: 12, id: 'waffle-party', name: 'Waffle Party',
        blurb: 'You have earned the Waffle Party, the highest honor a refiner can receive.',
    },
];

// `tell` scales how strongly scary numbers move. `threshold` is the minimum share
// of scary numbers a batch needs before a bin will accept it.
export const DIFFICULTIES = {
    orientation: { label: 'Orientation', tell: 1.7, threshold: 0.25, note: 'Obvious tells. Loose batches are accepted.' },
    standard: { label: 'Standard', tell: 1.0, threshold: 0.4, note: 'Subtle tells. At least 40% of a batch must be scary.' },
    senior: { label: 'Senior Refiner', tell: 0.55, threshold: 0.55, note: 'Faint tells. Only precise batches are accepted.' },
};
export const DEFAULT_DIFFICULTY = 'standard';
