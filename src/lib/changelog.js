// Structured release history shown in Settings -> Version history.
// Newest release first. Keep CURRENT_VERSION in sync with package.json.

export const CURRENT_VERSION = '2.6.1';

export const CHANGELOG = [
  {
    version: '2.6.1',
    date: '19 Dec 2026',
    type: 'fix',
    title: 'Califorge, end to end — plus a smoother, safer ride',
    changes: [
      { label: 'One name everywhere', detail: 'Swept out the last traces of the old APEX name across icons, labels, and messages. Your saved training history stays right where it is.' },
      { label: 'Worry-free backups', detail: 'Backups now double-check their dates and data before importing. Even older backups still load, and a bad date won’t derail a merge.' },
      { label: 'All-or-nothing resets', detail: 'Replacing a backup asks you to confirm first, keeps any workout you’re currently in, and rolls back cleanly if something goes wrong.' },
      { label: 'Rock-solid logging', detail: 'Fast taps won’t drop a set anymore, discarded workouts stay discarded, and late-night sessions are saved to the day you actually trained.' },
      { label: 'Better feedback', detail: 'If a save fails, you’ll hear about it right away instead of wondering. Plus, you’ll get a quick celebration when a new training week unlocks.' },
      { label: 'Easier on the eyes', detail: 'Richer yellow accent in light mode, clearer keyboard focus rings, slightly bigger small text (12 px minimum), arrow-key support on restore options, and calmer confetti when Reduced Motion is on.' },
    ],
  },
  {
    version: '2.6.0',
    date: '16 Dec 2026',
    type: 'feature',
    title: 'A calmer workout screen',
    changes: [
      { label: 'No more box clutter', detail: 'Your active workout now sits directly on the warm Graphite canvas, with your accent color guiding your eye to the next action.' },
      { label: 'Log in a single tap', detail: 'Hit your target and tap once to move on. Plus and minus adjust smoothly without jumping around, and Effort stays right under your thumb.' },
      { label: 'Smarter rest time', detail: 'Jot down a note, how it felt, or adjust added weight while the timer keeps ticking. What’s up next is always in easy reach.' },
      { label: 'Breathe-easy overview', detail: 'Switch between Guided and Overview from the top left. Overview swaps the cramped table for airy rows that show your added weight at a glance.' },
      { label: 'Little safeguards', detail: 'The app checks in before finishing with open sets, number wheels cancel when you tap outside, odd hold times stay exact, and Escape closes menus.' },
    ],
  },
  {
    version: '2.5.0',
    date: '14 Dec 2026',
    type: 'feature',
    title: 'Meet your Personal Coach',
    changes: [
      { label: 'Learns how you train', detail: 'Notices how quickly you progress, where fatigue creeps in across sets, how hard things feel, and when you’ve hit a plateau.' },
      { label: 'Adapts as you go', detail: 'Too tough? Eases off reps and adds rest. Too easy? Steps up your targets or load. Sore wrists or shoulders? Suggests a friendlier variation.' },
      { label: 'One-tap Apply', detail: 'Accept a suggestion for your remaining sets with a single tap. If a longer or shorter rest fits you, Califorge remembers it next time.' },
      { label: 'No black boxes', detail: 'The coach always tells you why it’s suggesting a change—like “You progress fast here.”' },
      { label: 'Wrap-up check-in', detail: 'Tell the app how the session felt when you finish and get a quick plan for next time alongside your new bests.' },
    ],
  },
  {
    version: '2.4.0',
    date: '14 Dec 2026',
    type: 'feature',
    title: 'Faster exercise picking & search that gets you',
    changes: [
      { label: 'A better Add Exercise sheet', detail: 'Browse with visuals, target cues, category filters, and your recent favorites. Pick where to drop it in, how many sets you want, and get instant confirmation.' },
      { label: 'Search that forgives typos', detail: 'Handles spacing, hyphens, muscles, equipment, and even German names like “Klimmzug” or “Liegestütz”—in both workouts and the Routine Builder.' },
      { label: 'Smarter swaps', detail: 'When swapping an exercise, you’ll see similar movement patterns first.' },
      { label: 'Edit mode, simplified', detail: 'Tap “Edit” in Overview to reorder, swap, or remove exercises (with a quick check if you’ve already logged sets). Added an “Add exercise” button at the bottom.' },
      { label: 'Tidied up', detail: 'Fixed adding an exercise after finishing all sets of the current one, gave chart labels more breathing room, and kept the Routine Builder title on one clean line.' },
    ],
  },
  {
    version: '2.3.0',
    date: '09 Dec 2026',
    type: 'feature',
    title: 'Cleaner history & safer confirms',
    changes: [
      { label: 'Delete past sessions', detail: 'Open any workout in History to remove it with a confirmation prompt—your stats update right away.' },
      { label: 'Refreshed Routine Builder', detail: 'Your saved routines sit up top with the searchable library right below, and deleting asks before acting.' },
      { label: 'Look before you leap', detail: 'Starting a new 8-week cycle, restoring a backup, or wiping data all use clear in-app confirmation sheets.' },
      { label: 'Subtle life', detail: 'Exercise art now gently breathes with soft shading, the muscle map got a fresh redraw, and the 404 page is actually helpful.' },
    ],
  },
  {
    version: '2.2.0',
    date: '09 Dec 2026',
    type: 'feature',
    title: 'New visuals & deeper progress',
    changes: [
      { label: 'Every move illustrated', detail: 'Added crisp silhouette artwork for every exercise in the library.' },
      { label: 'See the big picture', detail: 'New widgets for your 14-week attendance heatmap, training load, bodyweight trend, muscle balance, and body muscle map.' },
      { label: 'Polished detail pages', detail: 'Refreshed Week, Phase, Records, Skill Tree, Habits, and Weight views—and gave every exercise its own direct link.' },
      { label: 'Extra peace of mind', detail: 'Added more behind-the-scenes checks to guard training logic and prevent duplicate exercises.' },
    ],
  },
  {
    version: '2.1.0',
    date: '08 Dec 2026',
    type: 'feature',
    title: 'Dedicated skill progressions',
    changes: [
      { label: 'Every stage stands on its own', detail: 'Front lever, planche, handstand, HSPU, and L-sit steps are now separate exercises. Switch between them and see the whole ladder.' },
      { label: 'Skill Tree & Records glow-up', detail: 'Redesigned both views with a clear ranking of your personal bests.' },
      { label: 'Tune your haptics', detail: 'Choose your vibration strength—or turn it off—in Settings with a live tap preview.' },
      { label: 'Better wheel feel', detail: 'Refined tactile feedback when dialing in reps and holds.' },
    ],
  },
  {
    version: '2.0.1',
    date: '07 Dec 2026',
    type: 'fix',
    title: 'Quick tidy-up',
    changes: [
      { label: 'Less repetition', detail: 'Removed duplicate labels from the focused workout view.' },
    ],
  },
  {
    version: '2.0.0',
    date: '07 Dec 2026',
    type: 'major',
    title: 'The Graphite redesign',
    changes: [
      { label: 'A whole new look', detail: 'Introduced calm Graphite dark mode and a crisp light theme across the tab bar, grouped Settings, and Progress widgets.' },
      { label: 'Home, rebuilt', detail: 'Your session card now shows total duration and a “Done by” time across warmup, workout, and cooldown—pick 15, 30, 45, or 60 minutes.' },
      { label: 'Workout upgrades', detail: 'Set dots in guided mode, a clean table in overview, and an easier-to-read wheel highlight.' },
      { label: 'Learns your pace', detail: 'Estimates how long each exercise takes based on your own sets and updates your finish time live.' },
      { label: 'Smarter targets & PRs', detail: 'Better double-progression rep suggestions, and records now rank by weight first, then reps.' },
      { label: 'Key fixes', detail: 'Fixed warmup completion states, stray zero-load labels on skills, and the starting position on hold wheels.' },
    ],
  },
  {
    version: '1.6.1',
    date: '09 Nov 2026',
    type: 'fix',
    title: 'Small reminder fixes',
    changes: [
      { label: 'Test reminders stay out of the way', detail: 'Sending yourself a test ping won’t silence that day’s scheduled reminder anymore.' },
      { label: 'Clean resets', detail: 'Clearing data also resets reminder history.' },
      { label: 'Title layout', detail: 'Brought back the previous exercise title layout.' },
    ],
  },
  {
    version: '1.6.0',
    date: '09 Nov 2026',
    type: 'feature',
    title: 'Reminders & rest sounds',
    changes: [
      { label: 'Never miss a session', detail: 'Set an optional daily reminder with your preferred time and a sound preview.' },
      { label: 'Pick your rest tone', detail: 'Choose the countdown sound that tells you rest is almost over.' },
      { label: 'Polish', detail: 'Refined the workout menu and recovery card.' },
    ],
  },
  {
    version: '1.5.1',
    date: '08 Nov 2026',
    type: 'fix',
    title: 'More breathing room up top',
    changes: [
      { label: 'Cleaner workout header', detail: 'Gave large exercise illustrations more space with crisper title alignment.' },
    ],
  },
  {
    version: '1.5.0',
    date: '08 Nov 2026',
    type: 'feature',
    title: 'Built around your gear & pace',
    changes: [
      { label: 'Equipment-smart plans', detail: 'Tell Califorge what you have and it suggests exercises that actually fit your setup.' },
      { label: 'Honest workout clocks', detail: 'Learns your real exercise pace and pauses the clock when you close the app.' },
      { label: 'Edit on the fly', detail: 'Add exercises, reorder, tweak sets mid-session, and adjust rest times right in overview.' },
      { label: 'Color-coded visuals', detail: 'Exercise art is now tinted by movement pattern.' },
      { label: 'Progress & Settings', detail: 'Per-program layouts, time and attendance widgets, tappable detail pages, and bigger touch targets on phones.' },
    ],
  },
  {
    version: '1.4.0',
    date: '07 Nov 2026',
    type: 'feature',
    title: 'Bodyweight tracking & fresh cycles',
    changes: [
      { label: 'Track your weight', detail: 'Log bodyweight after workouts or anytime with a trend page, widget, automatic profile sync, and backups.' },
      { label: 'Fresh 8-week cycles', detail: 'Start clean after week 8—progress, volume, and calendars focus on your current cycle.' },
      { label: 'Customizable Progress grid', detail: 'Arrange your tiles the way you like them in a compact, balanced grid.' },
      { label: 'Program memory', detail: 'Every session remembers which program it belongs to.' },
    ],
  },
  {
    version: '1.3.0',
    date: '07 Nov 2026',
    type: 'feature',
    title: 'Swaps, checklists & stay-awake screen',
    changes: [
      { label: 'Swap mid-workout', detail: 'Trade an exercise on the spot without messing up your history—plus chair dips as a ring-dip alternative.' },
      { label: 'Foldable checklists', detail: 'Warmup, cooldown, and recovery checklists tuck away when you don’t need them.' },
      { label: 'Screen stays awake', detail: 'Your phone won’t go dark right in the middle of a set.' },
      { label: 'Countdown beeps', detail: 'Rising tones count down the last five seconds of rest, followed by a clear finish chime.' },
      { label: 'Quicker tweaks', detail: 'Tappable set bars, faster difficulty switching, and tidier plan and week views.' },
    ],
  },
  {
    version: '1.2.1',
    date: '02 Nov 2026',
    type: 'fix',
    title: 'Gentler exits',
    changes: [
      { label: 'Friendly leave prompt', detail: 'Leaving a workout now asks in an in-app sheet, and the summary gently flags empty sessions.' },
      { label: 'Smoother page transitions', detail: 'Screens flow into each other a bit more nicely.' },
    ],
  },
  {
    version: '1.2.0',
    date: '01 Nov 2026',
    type: 'feature',
    title: 'Build your own workouts',
    changes: [
      { label: 'Custom routines', detail: 'Put together and save your own sessions, ready to launch straight from Home.' },
      { label: 'Motion, sound & haptics', detail: 'Toggle each separately—and everything calms down automatically when Reduce Motion is on.' },
    ],
  },
  {
    version: '1.1.0',
    date: '01 Nov 2026',
    type: 'feature',
    title: 'New console & scroll wheels',
    changes: [
      { label: 'Rebuilt workout console', detail: 'New rest timer, smoother navigation between moves, and an optional list layout.' },
      { label: 'Dial in your numbers', detail: 'Scroll wheels for reps and weight (with direct typing if you prefer), plus a heads-up if a value is missing.' },
      { label: 'Bigger nav & fixes', detail: 'Roomier bottom navigation, simpler Progress screen, and fixes for a workout crash, a missing Home import, and offline storage.' },
    ],
  },
  {
    version: '1.0.0',
    date: '31 Oct 2026',
    type: 'major',
    title: 'Hello, Califorge',
    changes: [
      { label: 'Day one', detail: 'An offline-first calisthenics app with guided workouts, progress tracking, full history, and installable home-screen support.' },
    ],
  },
];
