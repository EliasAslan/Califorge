// Structured coaching cues for every exercise in Califorge.
// Powers the unified Coach & Form sheet and Exercise Detail with clear,
// step-by-step "How to do it" instructions, common faults to avoid,
// breathing/tempo guidance, and CNS demand tier.

export const HIGH_CNS_EXERCISE_IDS = new Set([
  'hs_freestanding',
  'pl_tuck',
  'pl_adv_tuck',
  'pl_straddle',
  'pl_full',
  'hspu_wall_back',
  'hspu_wall_chest',
  'hspu_freestanding',
  'fl_tuck',
  'fl_adv_tuck',
  'fl_straddle',
  'fl_half_lay',
  'fl_full',
  'bl_tuck',
  'muscleup',
  'explosive_pullup',
  'weighted_pullup',
  'pistol_squat',
  'nordic_curl',
  'dragon_flag_tuck',
  'lsit_vsit',
]);

const EXERCISE_COACH_CUES = {
  // ── Handstand ──
  hs_wall_back: {
    setup: [
      'Place hands shoulder-width apart with fingers spread wide and gripping the floor lightly.',
      'Kick up gently so only your heels kiss the wall, pushing tall through your shoulders so your ears stay covered.',
      'Tuck your ribs and squeeze your glutes to hold a straight line rather than arching into the wall.',
    ],
    mistakes: [
      'Banana-back arch from flared ribs and disengaged glutes.',
      'Looking far up between the hands instead of keeping a neutral gaze.',
    ],
    tempo: 'Calm nasal breaths; hold steady finger pressure and step down before form collapses.',
  },
  hs_wall_chest: {
    setup: [
      'Start in a plank facing away from the wall and walk your feet up while stepping hands within 15–20 cm of the wall.',
      'Point your toes lightly against the wall, tuck your pelvis slightly, and push tall through locked shoulders.',
      'Practice gentle fingertip presses to float one toe off the wall at a time while staying stacked.',
    ],
    mistakes: [
      'Letting shoulders sink toward the floor instead of actively elevating.',
      'Over-kicking or collapsing elbows when bailing—cartwheel out cleanly to one side.',
    ],
    tempo: 'Slow 4-second inhales and exhales; stop the set while alignment is still crisp.',
  },
  hs_freestanding: {
    setup: [
      'Kick up smoothly into a stacked hollow line rather than rushing past vertical.',
      'Press finger pads firmly into the floor to stop falling forward; soften into palm heels if falling back.',
      'Keep elbows locked straight and shoulders actively pushed tall throughout the hold.',
    ],
    mistakes: [
      'Chasing sloppy marathon holds with bent elbows or piked hips.',
      'Holding your breath—tension locks up small balance corrections.',
    ],
    tempo: 'Quality first: 20–40s recovery between attempts keeps your nervous system sharp.',
  },

  // ── Planche ──
  pl_lean: {
    setup: [
      'Start in a high plank with fingers turned 30–45° outward to spare the wrists and lock your elbows completely straight.',
      'Round your upper back into full scapular protraction, tuck your pelvis, and squeeze your glutes.',
      'Shift your shoulders forward past your wrists until you feel strong front-shoulder load, keeping toes grounded.',
    ],
    mistakes: [
      'Micro-bending the elbows as fatigue builds—straight arms are mandatory.',
      'Piking the hips up to escape the forward shoulder lean.',
    ],
    tempo: 'Steady brace and smooth breathing; stop 1–2s before elbow lock fails.',
  },
  pl_tuck: {
    setup: [
      'Grip parallettes or floor firmly, lock elbows completely straight, and push into full scapular protraction.',
      'Lean shoulders forward until your center of mass sits directly over your hands.',
      'Lift both feet cleanly off the floor with knees tucked tight and hips level with shoulder height.',
    ],
    mistakes: [
      'Elbows unlocking even slightly—straight arms protect your biceps tendons.',
      'Dropping hips below shoulder height or shrugging shoulders into your ears.',
    ],
    tempo: 'Max-quality isometric holds; take 2.5–3 min rest to recharge straight-arm strength.',
  },
  pl_adv_tuck: {
    setup: [
      'Enter a clean tuck planche with locked elbows and full scapular protraction.',
      'Flatten your lower back and push your knees back behind your hips until thighs are vertical (~90° hip angle).',
      'Lean slightly further forward so hips stay completely level with your shoulders.',
    ],
    mistakes: [
      'Letting the lower back round heavily instead of opening the hip angle.',
      'Bending the elbows to hold the position longer.',
    ],
    tempo: 'Short crisp 5–10s holds; rest a full 3 min so straight-arm tendons stay fresh.',
  },
  pl_straddle: {
    setup: [
      'Lock elbows straight and establish strong forward lean with full scapular protraction.',
      'Extend both legs wide into a straight straddle with knees locked and toes pointed.',
      'Squeeze glutes and core hard so your torso and legs form one flat horizontal plane.',
    ],
    mistakes: [
      'Piking the hips upward or letting legs droop below torso height.',
      'Unlocking elbows under heavy anterior shoulder load.',
    ],
    tempo: 'Max-intent holds of 4–8s with calm bracing; rest 3 min between attempts.',
  },
  pl_full: {
    setup: [
      'Grip firmly with locked elbows, protracted shoulders, and deep forward lean past the hands.',
      'Squeeze legs tightly together with pointed toes and posterior pelvic tilt.',
      'Hold your entire body parallel to the floor from shoulders to ankles without sagging.',
    ],
    mistakes: [
      'Bending elbows or letting the lower back arch into a banana shape.',
      'Attempting too many fatigued sets—stop once line quality drops.',
    ],
    tempo: '3–6s elite-quality holds; rest 3.5 min for full CNS and tendon recovery.',
  },

  // ── HSPU & Pike Push-ups ──
  pike_pushup_floor: {
    setup: [
      'Set up in an inverted V (pike) with hands shoulder-width apart and heels lifted high on your toes.',
      'Shift your shoulders forward as you bend your elbows, lowering the crown of your head ahead of your hands to form a triangle.',
      'Press strongly through your palms back up the same arc and push your head through your arms at full lockout.',
    ],
    mistakes: [
      'Lowering your head straight between your hands instead of slightly in front of them.',
      'Flaring elbows 90° out to the sides instead of tracking them ~45° forward.',
    ],
    tempo: '2s controlled descent, gentle floor touch, strong exhale on the press.',
  },
  hspu_pike: {
    setup: [
      'Place toes or shins on a bench or box and walk hands back so hips stack nearly vertical over your shoulders.',
      'Bend elbows forward (~45°) and lower your head ahead of your hands into a solid tripod position.',
      'Drive through the palms all the way to locked elbows, pushing shoulders tall at the top.',
    ],
    mistakes: [
      'Dropping straight down between the hands, which turns it into a shallow shrug.',
      'Allowing elbows to flare wide at the bottom or cutting lockout short.',
    ],
    tempo: '2s controlled lower, gentle touch, exhale smoothly as you drive to full lockout.',
  },
  hspu_wall_back: {
    setup: [
      'Kick up into a back-to-wall handstand with hands slightly wider than shoulders and heels resting lightly.',
      'Lower under control toward a tripod point slightly ahead of your hands while keeping elbows tracking forward.',
      'Touch lightly at the bottom and drive strictly back to full overhead lockout without kipping.',
    ],
    mistakes: [
      'Crashing the head into the floor or kipping with the knees on strict sets.',
      'Over-arching the lower back so the press turns into an incline bench.',
    ],
    tempo: '2–3s controlled descent, 0.5s pause, exhale past the sticking point. Rest 2.5–3 min.',
  },
  hspu_wall_chest: {
    setup: [
      'Walk up facing the wall with toes pointed, hollow ribs, and hands 20–25 cm from the wall.',
      'Keep elbows stacked over wrists and track your head forward into a clean tripod as you descend.',
      'Press smoothly along the exact same vertical path until elbows lock completely overhead.',
    ],
    mistakes: [
      'Sagging your belly against the wall or losing the hollow rib brace.',
      'Flaring elbows out wide under fatigue.',
    ],
    tempo: '2–3s slow eccentric, crisp vertical drive. High CNS demand—give yourself 3 min rest.',
  },
  hspu_freestanding: {
    setup: [
      'Find a calm, stacked freestanding handstand before initiating the descent.',
      'Shift shoulders slightly forward as elbows bend so your center of mass stays balanced over your palms.',
      'Press smoothly through the sticking point back to a stacked vertical line.',
    ],
    mistakes: [
      'Rushing the drop before locking in vertical balance.',
      'Letting the back arch heavily to save the press.',
    ],
    tempo: 'Controlled 2s lower, crisp drive, steady finger-pad balance. Rest 3.5 min.',
  },

  // ── Horizontal Push & Dips ──
  pushup: {
    setup: [
      'Plant hands just outside shoulder width, brace your abs and glutes into one rigid straight line from heels to head.',
      'Lower all the way down under control with elbows angled ~40° back until your chest lightly touches or hovers 1 cm above the floor.',
      'Drive through your palms to full elbow lockout, finishing by gently pushing your shoulder blades apart at the top.',
    ],
    mistakes: [
      'Stopping halfway down—full chest-to-floor range builds real pressing strength.',
      'Letting hips sag toward the floor or flaring elbows straight out at 90°.',
    ],
    tempo: '2s smooth lower all the way down, brief bottom control, 1s strong press up.',
  },
  close_grip_pushup: {
    setup: [
      'Place hands slightly inside shoulder width directly under your chest in a tight hollow plank.',
      'Keep elbows brushing close alongside your ribs as you lower your chest all the way toward your thumbs.',
      'Press straight up to full triceps lockout without letting your hips sag.',
    ],
    mistakes: [
      'Flaring elbows outward, which takes work off the triceps and irritates shoulders.',
      'Cutting the bottom inch short instead of touching chest near the hands.',
    ],
    tempo: '2s controlled descent, brief bottom pause, crisp exhale to full lockout.',
  },
  diamond_pushup: {
    setup: [
      'Bring thumbs and index fingers together under your sternum (or slightly apart if wrists feel tight) in a rigid plank.',
      'Lower slowly with elbows angling cleanly back at ~45° until your chest nearly touches your hands.',
      'Drive firmly through the heels of your palms to full elbow extension.',
    ],
    mistakes: [
      'Placing hands up near the face instead of under the mid-chest.',
      'Letting the lower back sag or forcing an uncomfortable wrist angle.',
    ],
    tempo: '2s controlled descent, light touch at the bottom, 1s strong triceps press.',
  },
  deficit_pushup: {
    setup: [
      'Grip parallettes shoulder-width apart with wrists neutral and body locked into a rigid hollow plank.',
      'Lower your chest well below the height of the handles until you feel a deep, controlled stretch across your pecs.',
      'Pause briefly in the deep stretch, then press strongly to full elbow lockout and upper-back protraction.',
    ],
    mistakes: [
      'Dropping too fast into the deep bottom position instead of controlling the shoulder stretch.',
      'Stopping at floor height and missing the extra deficit range.',
    ],
    tempo: '2–3s deep controlled descent, 1s bottom pause, explosive exhale on the press.',
  },
  archer_pushup: {
    setup: [
      'Take a wide hand stance (~1.5× shoulder width) with fingers turned outward ~45° and core braced tight.',
      'Lower smoothly toward your working hand until your chest nears the floor while the assisting arm stays locked straight.',
      'Drive through the working palm back to center without twisting your hips or shoulders.',
    ],
    mistakes: [
      'Bending the assisting elbow so it turns into a wide standard push-up.',
      'Letting hips sag or rotate away from the floor.',
    ],
    tempo: '2s controlled lower, 1s strong drive up, exhale through the press.',
  },
  ring_dips: {
    setup: [
      'Start in a steady ring support hold with locked arms, depressed shoulders, and rings turned slightly outward.',
      'Keep rings tucked tight against your torso as you lower smoothly until shoulders drop slightly below elbows.',
      'Press cleanly back to full lockout and rotate the rings outward (RTO) at the top of every rep.',
    ],
    mistakes: [
      'Letting the rings drift far out to the sides—hugging them close keeps shoulders safe.',
      'Shrugging shoulders up toward your ears at the bottom or top.',
    ],
    tempo: '2s controlled lower to full depth, 1s press, 1s steady RTO lockout.',
  },
  chair_dips: {
    setup: [
      'Place hands firmly on a stable chair or bench edge behind you, chest lifted tall and shoulders rolled back.',
      'Walk feet forward (knees bent for easier, straight legs for harder) and keep hips close to the edge.',
      'Lower smoothly until elbows reach ~90°—never past shoulder comfort—then press to crisp lockout.',
    ],
    mistakes: [
      'Letting shoulders roll forward and shrug up toward your ears at the bottom.',
      'Hips drifting far forward away from the chair.',
    ],
    tempo: '2s controlled lower, brief pause at 90°, strong triceps press up.',
  },
  ring_support_hold: {
    setup: [
      'Press up onto the rings with elbows completely locked and straps clear of your forearms.',
      'Push your shoulders firmly down away from your ears and brace your core into a slight hollow line.',
      'Turn the rings outward (palms facing forward) as far as you can hold steadily without shaking.',
    ],
    mistakes: [
      'Sinking your neck down between your shoulders or letting elbows bend slightly.',
      'Resting your forearms against the straps for artificial stability.',
    ],
    tempo: 'Calm steady breaths throughout the hold; dismount before elbow lock slips.',
  },
  ring_pushup_elev: {
    setup: [
      'Place feet on a box or bench so your body is horizontal, gripping low rings with a rigid hollow core.',
      'Lower your chest deeply between the rings while keeping elbows angled ~40° back.',
      'Press all the way up and squeeze the rings slightly inward with a clean rings-turned-out finish.',
    ],
    mistakes: [
      'Letting hips sag between the rings or elbows flare wide.',
      'Rushing the top lockout instead of owning ring stability.',
    ],
    tempo: '2s deep descent, brief stretch pause, 1s press with clean RTO finish.',
  },
  pppu: {
    setup: [
      'Set up in a plank with hands placed back near your lower ribs/hips and fingers turned 30–45° outward.',
      'Shift your shoulders far forward over your hands, protract your upper back, and lock your hollow line.',
      'Lower your chest all the way down while keeping that forward shoulder lean, then press back up without shifting backward.',
    ],
    mistakes: [
      'Shifting your shoulders backward on the way up to make the press easier.',
      'Letting the hips drop or forgetting to protract at the top.',
    ],
    tempo: '2s controlled descent holding lean, crisp press to full protraction at top.',
  },
  weighted_pushup: {
    setup: [
      'Cinch your loaded backpack snug and high across your upper back so it does not slide toward your neck.',
      'Brace abs and glutes into a solid straight plank before bending your elbows.',
      'Lower your chest all the way down under control, then drive smoothly to full lockout.',
    ],
    mistakes: [
      'Letting a loose pack pull your lower back into an arch.',
      'Shortening depth once the extra weight gets challenging.',
    ],
    tempo: '2s smooth descent, brief control at chest height, powerful press up.',
  },

  // ── Front & Back Lever ──
  fl_tuck: {
    setup: [
      'Hang from the bar or rings, lock your elbows completely straight, and pull your shoulder blades down away from your ears.',
      'Tuck your knees tightly into your chest and pull your torso up until your back is completely flat and horizontal.',
      'Keep your gaze neutral and push downward on the bar with your lats as if bringing it toward your hips.',
    ],
    mistakes: [
      'Bending the arms to stay horizontal—regress slightly instead of bending elbows.',
      'Dropping hips below shoulder level.',
    ],
    tempo: 'Steady brace, short crisp holds; rest 2.5–3 min for straight-arm recovery.',
  },
  fl_adv_tuck: {
    setup: [
      'Start from a flat tuck front lever with locked elbows and depressed, retracted lats.',
      'Push your knees away from your chest until your thighs are vertical (90° hip angle) and back stays razor flat.',
      'Drive downward on the bar through straight arms to keep hips level with shoulders.',
    ],
    mistakes: [
      'Letting the hips drop below shoulder height as the lever lengthens.',
      'Micro-bending elbows to hold a few extra seconds.',
    ],
    tempo: 'Crisp 6–12s isometric holds; take 3 min rest for full lat and tendon recharge.',
  },
  fl_straddle: {
    setup: [
      'Lock elbows straight and pull into a horizontal lever from an inverted hang or controlled raise.',
      'Open both legs wide into a straight straddle with knees locked, glutes squeezed, and hips fully extended.',
      'Hold shoulders, hips, and legs in one parallel horizontal line.',
    ],
    mistakes: [
      'Piking at the hips so glutes sit below shoulder height.',
      'Letting arms bend slightly under high lat tension.',
    ],
    tempo: '5–10s clean horizontal holds; rest 3 min between quality efforts.',
  },
  fl_half_lay: {
    setup: [
      'Establish locked elbows and strong lat depression from inverted hang.',
      'Lower into a horizontal body line with hips completely open and straight, keeping knees bent at 90° with shins tucked.',
      'Squeeze glutes hard so thighs stay aligned with your torso.',
    ],
    mistakes: [
      'Closing the hip angle back into a tuck instead of keeping hips flat.',
      'Dropping below horizontal or unlocking elbows.',
    ],
    tempo: '4–8s high-tension holds; rest 3 min between sets.',
  },
  fl_full: {
    setup: [
      'Lock arms straight and brace lats, core, and glutes hard from inverted hang.',
      'Lower smoothly until your entire body is one straight horizontal plank from shoulders to pointed toes.',
      'Maintain active downward pressure on the bar with zero hip pike or elbow bend.',
    ],
    mistakes: [
      'Letting the lower back sag or hips pike slightly below horizontal.',
      'Training to sloppy failure instead of stopping while line is crisp.',
    ],
    tempo: '3–8s razor-straight holds; rest 3.5 min for full nervous system recovery.',
  },
  bl_tuck: {
    setup: [
      'Rotate smoothly through an inverted tuck into a face-down horizontal back lever with elbows locked straight.',
      'Protract shoulders gently and keep your back flat and parallel to the floor.',
      'Grip firmly and brace your core so hips stay level with shoulders.',
    ],
    mistakes: [
      'Jumping into longer levers before biceps tendons adapt—build tuck time patiently.',
      'Letting the lower back arch heavily instead of holding a neutral pelvis.',
    ],
    tempo: 'Controlled 8–15s holds; stop 2s before form fades and rest 2.5 min.',
  },
  skin_the_cat: {
    setup: [
      'Hang from rings or bar with straight elbows and active shoulders.',
      'Tuck knees tightly to chest and rotate backward smoothly through inverted hang into a gentle German hang.',
      'Pause calmly at a comfortable shoulder extension depth, then reverse cleanly back to start.',
    ],
    mistakes: [
      'Dropping fast into the German hang—always lower slowly to protect shoulders and biceps.',
      'Forcing depth past a comfortable stretch on early sets.',
    ],
    tempo: 'Slow 3–4s rotation each way, calm 3–5s pause in German hang with steady breath.',
  },

  // ── Pull-ups, Rows & Arm Pulls ──
  muscleup: {
    setup: [
      'Use a high grip (false grip on rings) and initiate an explosive pull sweeping slightly around the bar toward your lower ribs.',
      'Whip your chest aggressively over the bar as wrists turn smoothly into the bottom of a dip.',
      'Press strictly out of the deep dip to full straight-arm lockout.',
    ],
    mistakes: [
      'Pulling straight vertically into your chin, leaving no room to clear the bar.',
      'Grinding high fatigued reps—muscle-ups thrive on crisp, fresh 1–3 rep power sets.',
    ],
    tempo: 'Explosive pull and fast transition, controlled dip descent. Rest 3 min.',
  },
  explosive_pullup: {
    setup: [
      'Start from a controlled dead hang with shoulder-width pronated grip and quiet core.',
      'Depress your shoulder blades and pull as fast and forcefully as possible, driving elbows down toward your hips.',
      'Aim to clear your chest or sternum to the bar, then lower all the way down smoothly and reset.',
    ],
    mistakes: [
      'Kipping knees forward to fake height instead of generating lat power.',
      'Rushing reps without resetting at full arm extension.',
    ],
    tempo: 'Max-speed explosive pull, 2s controlled lower, brief reset. Rest 3 min.',
  },
  weighted_pullup: {
    setup: [
      'Secure your weight belt or loaded pack snug so the load hangs calmly without swinging.',
      'Start from a full active dead hang, pull shoulder blades down, and drive elbows smoothly until chin clears the bar.',
      'Keep ribs tucked and legs quiet while lowering all the way back to straight arms.',
    ],
    mistakes: [
      'Bouncing out of the bottom dead hang on heavy sets.',
      'Under-resting between heavy sets—rushing drops rep quality sharply.',
    ],
    tempo: 'Powerful 1s pull, 2–3s controlled eccentric. High CNS demand—rest 2.5–3 min.',
  },
  bodyweight_pullup: {
    setup: [
      'Grip the bar slightly wider than shoulder width with palms facing away and arms fully straight.',
      'Start every rep by pulling your shoulder blades down away from your ears before bending your elbows.',
      'Drive elbows down toward your ribs until your chest rises to the bar, then lower all the way to full extension.',
    ],
    mistakes: [
      'Half-repping out of the bottom—extend elbows completely on every single rep.',
      'Kipping knees or rounding shoulders forward at the top.',
    ],
    tempo: 'Explosive 1s pull, brief top hold, 2s smooth lower. Exhale through the pull.',
  },
  door_pullup: {
    setup: [
      'Place a folded towel over the top edge and wedge a heavy book/stopper under the door base so it cannot swing.',
      'Grip the top edge firmly with open fingers and tuck knees slightly forward so your torso stays close to the door face.',
      'Drive elbows down toward your ribs until chin clears the edge, then lower with full control to straight arms.',
    ],
    mistakes: [
      'Pushing off the door with your knees or toes—keep legs quiet so your lats do the work.',
      'Dropping too fast into the bottom; control the lowering to protect fingers and hinges.',
    ],
    tempo: '1s strong pull, brief squeeze at top, 2–3s controlled lower. Exhale on the way up.',
  },
  towel_pullup: {
    setup: [
      'Drape a sturdy towel evenly over the bar and grip firmly with thumbs wrapped high near the bar.',
      'Start from an active dead hang—depress shoulder blades before bending your elbows.',
      'Pull elbows smoothly toward your ribs while keeping your torso upright and wrists neutral.',
    ],
    mistakes: [
      'Letting grip slip into fingertips without resetting—keep hands choked high on the towel.',
      'Swinging legs to clear the top once forearms fatigue.',
    ],
    tempo: 'Crisp pull, 1s pause at chest height, 2s lower. Rest 2.5 min so grip recovers.',
  },
  chinup: {
    setup: [
      'Take a shoulder-width underhand (palms facing you) grip and hang with arms fully extended.',
      'Keep your chest proud and draw elbows down in front of your torso until chin clears the bar.',
      'Lower all the way back to locked arms under control without rolling shoulders forward.',
    ],
    mistakes: [
      'Stopping halfway down to keep a biceps pump—full range builds more strength.',
      'Letting shoulders shrug up toward your ears at the top.',
    ],
    tempo: '1s pull, 1s top squeeze, 2s smooth lower. Exhale on the ascent.',
  },
  scap_pullup: {
    setup: [
      'Hang from the bar with elbows completely locked and a calm hollow core.',
      'Pull your shoulder blades straight down and slightly together, lifting your body 5–10 cm without bending elbows.',
      'Pause at peak depression before lowering smoothly back into a relaxed hang.',
    ],
    mistakes: [
      'Bending the elbows even slightly—this is pure scapular control.',
      'Rushing reps without pausing at the top depression.',
    ],
    tempo: '1s pull, 1–2s pause at top, 2s slow release.',
  },
  fl_rows: {
    setup: [
      'Enter a flat tuck or advanced-tuck front lever with straight arms and horizontal torso.',
      'Row your body vertically upward toward the bar or rings, pulling elbows smoothly toward your hips.',
      'Lower back to full straight-arm horizontal hang without letting your hips drop.',
    ],
    mistakes: [
      'Dropping hips down so the movement turns into a steep upright row.',
      'Cutting out of the bottom before elbows lock fully straight.',
    ],
    tempo: '1s strong pull, brief pause at top, 2s controlled lower to full lock.',
  },
  ring_rows: {
    setup: [
      'Set rings around waist height, walk your feet forward into a rigid straight plank from heels to head.',
      'Start with arms straight, pull your sternum all the way up to the rings while squeezing shoulder blades together.',
      'Pause briefly with chest touching the rings, then lower smoothly to full arm extension.',
    ],
    mistakes: [
      'Letting hips sag toward the floor or craning your chin forward to reach the rings.',
      'Cutting the top inch short instead of finishing with full shoulder-blade squeeze.',
    ],
    tempo: '1s strong row, 1s chest squeeze, 2s smooth lowering.',
  },
  feet_elev_ring_rows: {
    setup: [
      'Place heels on a box or bench so your body forms a flat horizontal line hanging under the rings.',
      'Brace glutes and abs hard so your hips stay level from start to finish.',
      'Pull the rings smoothly to your lower ribs, pause briefly, and lower all the way to locked arms.',
    ],
    mistakes: [
      'Letting your hips dip toward the ground as reps get tough.',
      'Shrugging shoulders toward ears instead of pulling elbows back toward ribs.',
    ],
    tempo: '1s pull, 1s peak pause at ribs, 2s controlled lower.',
  },
  rear_delt_ring_rows: {
    setup: [
      'Lean back under the rings with a rigid plank line and palms facing down (pronated grip).',
      'Pull your hands wide toward shoulder height with elbows flaring high at ~70–80°.',
      'Squeeze the back of your shoulders hard at the top, then lower slowly with control.',
    ],
    mistakes: [
      'Tucking elbows tight to the ribs—that turns it into a standard lat row.',
      'Using hip drive or shrugging traps to finish the rep.',
    ],
    tempo: '1s wide pull, 1s upper-back squeeze, 2s controlled lower.',
  },
  door_row: {
    setup: [
      'Loop a sturdy towel cleanly around both door handles (or grip the vertical doorframe edges firmly).',
      'Walk feet forward to set your lean angle and lock your body into a rigid plank.',
      'Pull your sternum smoothly toward your hands, squeezing shoulder blades together at the top, then lower under control.',
    ],
    mistakes: [
      'Letting hips sag toward the floor or shrugging shoulders up toward your ears.',
      'Cutting the top inch short instead of finishing with full scapular retraction.',
    ],
    tempo: '1s pull, 1s pause at peak squeeze, 2s controlled lower. Exhale as you row.',
  },
  backpack_row: {
    setup: [
      'Hold a loaded backpack by its top handle or straps, push hips back into a flat-backed hinge (~45° torso).',
      'Brace your core so your lower back stays neutral and your shoulders stay relaxed.',
      'Row the pack smoothly toward your lower ribs, squeeze shoulder blades for a beat, and lower to full arm extension.',
    ],
    mistakes: [
      'Rounding the lower back or jerking the torso upright to heave the pack.',
      'Pulling straight up to the collarbone instead of back toward the lower ribs.',
    ],
    tempo: '1s row, 1–2s top squeeze, 2s controlled lowering.',
  },
  ring_reardelt_fly: {
    setup: [
      'Lean back holding rings with arms straight out in front of your chest and a slight bend locked in your elbows.',
      'Open both arms wide into a T shape using the backs of your shoulders, keeping shoulders depressed.',
      'Pause briefly at the open T, then resist gravity slowly back to the start.',
    ],
    mistakes: [
      'Bending your elbows into a row instead of keeping a wide fly arc.',
      'Shrugging shoulders up toward your ears or swinging hips forward.',
    ],
    tempo: '1.5s smooth open, 1s peak pause, 2–3s slow return.',
  },
  ring_curl: {
    setup: [
      'Lean back gripping rings palms-up with elbows lifted high in front of your shoulders.',
      'Keep your upper arms pinned high as you curl your hands smoothly toward your temples.',
      'Lower slowly back to full straight-arm extension without dropping your elbows.',
    ],
    mistakes: [
      'Dropping elbows down to your sides—that turns the curl into a row.',
      'Swinging hips forward to initiate the curl.',
    ],
    tempo: '1s curl, 1s biceps squeeze near temples, 2–3s slow lower.',
  },
  db_curl: {
    setup: [
      'Stand tall with dumbbells at your sides, palms facing forward, and elbows resting calmly by your ribs.',
      'Curl both dumbbells up smoothly to shoulder height without letting your elbows swing forward.',
      'Lower all the way down to straight arms under full control.',
    ],
    mistakes: [
      'Leaning back and swinging the torso to heave heavier weights.',
      'Stopping short of full elbow extension at the bottom.',
    ],
    tempo: '1s crisp curl, 1s squeeze at top, 2–3s controlled eccentric.',
  },
  self_resisted_curl: {
    setup: [
      'Stand tall with your working elbow pinned calmly by your ribcage and palm facing up.',
      'Place your opposite hand over the working wrist and apply steady downward resistance.',
      'Curl smoothly from full extension to the top while matching pressure all the way up and back down.',
    ],
    mistakes: [
      'Applying zero resistance on the lowering phase—resist both directions.',
      'Shrugging the working shoulder or letting the elbow drift behind your torso.',
    ],
    tempo: '2s resisted curl up, 1s top squeeze, 3s resisted lower.',
  },
  band_facepull: {
    setup: [
      'Anchor a light band at face height and grip with thumbs pointing back toward you.',
      'Step back into light tension with ribs tucked and elbows raised to shoulder height.',
      'Pull the band apart toward your temples while rotating your forearms upright into a double-biceps pose.',
    ],
    mistakes: [
      'Leaning backward or flaring ribs to pull a band that is too heavy.',
      'Letting elbows drop below wrist height.',
    ],
    tempo: '1s pull apart, 1–2s external rotation squeeze, 2s controlled return.',
  },
  prone_lat_hold: {
    setup: [
      'Lie face down on the floor with legs straight, glutes lightly engaged, and arms extended overhead.',
      'Lift your chest slightly off the floor and drive your elbows firmly back and down toward your ribs.',
      'Squeeze your lats and upper back hard while keeping your neck long and gaze at the floor.',
    ],
    mistakes: [
      'Craning your head upward to look ahead instead of keeping your neck neutral.',
      'Relaxing elbow tension halfway through the hold.',
    ],
    tempo: 'Steady max lat squeeze with smooth shallow breathing throughout the hold.',
  },
  prone_w_raise: {
    setup: [
      'Lie face down with forehead resting lightly over a folded towel or hovering 2 cm off the floor.',
      'Bend your elbows to form a W shape with thumbs pointing toward the ceiling.',
      'Lift arms and squeeze your shoulder blades back and down off the floor, pause, then lower gently.',
    ],
    mistakes: [
      'Shrugging shoulders up toward your ears or lifting your lower back off the floor.',
      'Rushing through reps without holding the top shoulder-blade squeeze.',
    ],
    tempo: '1s lift, 2s upper-back squeeze, 2s slow lower.',
  },

  // ── Legs ──
  pistol_squat: {
    setup: [
      'Root your whole standing foot (heel, big toe, pinky toe) firmly into the floor and reach arms forward for balance.',
      'Extend your free leg straight ahead and lower all the way down under control until hamstring meets calf.',
      'Keep your standing heel flat and drive smoothly back up to full lockout.',
    ],
    mistakes: [
      'Collapsing the standing knee inward or letting the heel pop off the floor.',
      'Bouncing violently out of the bottom hole instead of controlling the descent.',
    ],
    tempo: '2–3s slow descent, controlled bottom pause, strong exhale standing up.',
  },
  cossack_squat: {
    setup: [
      'Take a wide stance (~1.5× shoulder width) with toes angled slightly outward.',
      'Shift your hips back and all the way down over one flat heel while keeping the straight leg’s toes pointed up.',
      'Keep your chest proud at the bottom, then drive through the planted foot back to center.',
    ],
    mistakes: [
      'Letting the working heel peel off the floor or folding your chest down onto your thigh.',
      'Rushing through the deep hip-opening bottom position.',
    ],
    tempo: '2–3s lower into the stretch, 1s bottom pause, smooth drive back up.',
  },
  bulgarian_split_squat: {
    setup: [
      'Rest the top of your back foot on a bench or chair behind you and step your front foot out into a balanced lunge.',
      'Keep your torso tall (or slight athletic forward lean) and lower straight down until your back knee nearly touches the floor.',
      'Drive strongly through your whole front foot back to the top without locking the knee harshly.',
    ],
    mistakes: [
      'Standing too close to the bench so the front heel lifts at the bottom.',
      'Pushing off the back foot instead of loading the front leg.',
    ],
    tempo: '2–3s controlled descent, gentle bottom hover, 1s drive through front foot.',
  },
  floor_split_squat: {
    setup: [
      'Take a long, stable split stance with both feet on the floor and back heel lifted high.',
      'Lower your hips straight down under control until your back knee lightly kisses the floor.',
      'Drive through your front mid-foot and heel to stand tall, keeping your front knee aligned over your toes.',
    ],
    mistakes: [
      'Walking on a tightrope (feet lined up directly behind each other)—keep hip-width space for balance.',
      'Letting the front knee cave inward.',
    ],
    tempo: '2s controlled lower, gentle touch, 1s smooth drive upright.',
  },
  backpack_squat: {
    setup: [
      'Wear a loaded pack snug and high on your upper back (or hug it tightly in front of your chest) with feet shoulder-width.',
      'Brace your core, sit hips back and down between your heels to full parallel or deeper while keeping heels flat.',
      'Drive knees slightly out over toes and stand smoothly to full hip extension.',
    ],
    mistakes: [
      'Letting knees cave inward or heels peel off the floor at the bottom.',
      'Stopping shallow when full depth is available.',
    ],
    tempo: '2–3s controlled descent, brief bottom pause, strong exhale driving up.',
  },
  tempo_squat: {
    setup: [
      'Stand with feet shoulder-width apart, toes turned slightly out, and hands forward for balance.',
      'Count three full seconds as you lower smoothly all the way down to deep squat depth.',
      'Hold steady at the bottom for one full beat with heels flat, then stand cleanly back up.',
    ],
    mistakes: [
      'Rushing the 3-second lowering phase or bouncing at the bottom.',
      'Letting the chest collapse or heels lift off the floor.',
    ],
    tempo: '3s slow descent, 1s dead-stop bottom pause, 1s crisp stand.',
  },
  weighted_stepup: {
    setup: [
      'Plant your entire lead foot firmly on a sturdy box or bench at roughly knee height.',
      'Lean your chest slightly over the front foot and drive straight up through that leg without pushing off the floor.',
      'Lower your back foot slowly all the way down under full control before starting the next rep.',
    ],
    mistakes: [
      'Bouncing off the bottom foot to jump onto the box.',
      'Dropping down quickly instead of controlling the eccentric.',
    ],
    tempo: '1s controlled drive up, 2–3s slow lowering without bouncing.',
  },
  db_rdl: {
    setup: [
      'Stand tall holding dumbbells in front of your thighs with knees softly unlocked and shoulder blades set back.',
      'Push your hips straight backward while grazing the dumbbells down your thighs and shins until you feel a strong hamstring stretch.',
      'Keep your spine flat throughout, then drive your hips forward to stand tall and squeeze your glutes.',
    ],
    mistakes: [
      'Rounding the lower back to chase extra depth past your hamstring flexibility.',
      'Turning the hinge into a squat by bending the knees too much.',
    ],
    tempo: '3s slow hip hinge into stretch, 1s crisp hip drive to stand.',
  },
  nordic_curl: {
    setup: [
      'Anchor ankles firmly under a heavy couch, bed frame, or strap and place a folded mat under your knees.',
      'Squeeze your glutes hard so your body stays completely straight from knees to shoulders—never bend at the hips.',
      'Lower your torso forward as slowly as humanly possible until you catch yourself lightly with your hands, then push gently back up.',
    ],
    mistakes: [
      'Breaking at the hips (sticking glutes back), which takes tension off the hamstrings.',
      'Free-falling through the final 30 degrees instead of fighting every inch.',
    ],
    tempo: '4–5s maximal-control eccentric, light push-off back to tall kneeling. Rest 2.5 min.',
  },
  single_leg_hinge: {
    setup: [
      'Stand on one softly unlocked leg with hips square to the floor.',
      'Hinge smoothly forward while extending your free leg straight behind you in one line with your torso.',
      'Feel a clean stretch in your standing hamstring, then drive your hip forward to stand tall.',
    ],
    mistakes: [
      'Opening the rear hip sideways instead of keeping both hip bones pointing at the floor.',
      'Rounding the back to reach lower toward the floor.',
    ],
    tempo: '2–3s balanced hinge down, brief pause, 1s strong glute return.',
  },
  single_leg_bridge: {
    setup: [
      'Lie on your back with one foot planted flat near your glutes and the other knee tucked or leg extended.',
      'Drive straight through the planted heel to lift your hips until torso and thigh form one straight line.',
      'Squeeze your glute hard for a full beat with pelvis level, then lower smoothly to a light touch.',
    ],
    mistakes: [
      'Over-arching your lower back at the top instead of squeezing the glute.',
      'Letting the unsupported hip drop sideways.',
    ],
    tempo: '1s drive up, 1–2s top glute squeeze, 2s controlled lower.',
  },
  standing_calf_raise: {
    setup: [
      'Stand on the ball of one foot on a step edge with one hand lightly touching a wall for balance.',
      'Lower your heel slowly below the step into a deep, controlled Achilles stretch and pause for a beat.',
      'Drive as high as possible onto the big-toe ball of your foot, pause at the top, and repeat.',
    ],
    mistakes: [
      'Bouncing rapidly out of the bottom using Achilles spring instead of calf muscle.',
      'Rolling outward onto the pinky toe at the top.',
    ],
    tempo: '2s deep lower, 1s bottom stretch pause, 1s full-height press, 1s top squeeze.',
  },
  seated_calf_raise: {
    setup: [
      'Sit tall on a bench or chair with knees bent 90° and balls of your feet elevated on a book or step.',
      'Rest dumbbells or a loaded pack comfortably across your lower thighs just above your knees.',
      'Drop heels slowly into a deep stretch, pause briefly, then press all the way up onto your toes.',
    ],
    mistakes: [
      'Bouncing through tiny half-reps without stretching fully at the bottom.',
      'Letting knees drift inward or outward.',
    ],
    tempo: '2s lower, 1s bottom pause, 1s high drive, 1s peak squeeze.',
  },

  // ── Core ──
  lsit_tuck: {
    setup: [
      'Place palms flat on the floor or grip parallettes beside your hips with elbows completely locked.',
      'Push your shoulders straight down away from your ears to lift your hips cleanly off the surface.',
      'Pull your knees tightly up toward your chest and hold steady without shrugging.',
    ],
    mistakes: [
      'Rounding shoulders forward and sinking your neck down between your arms.',
      'Bending your elbows as triceps fatigue.',
    ],
    tempo: 'Calm, steady breathing; hold strong scapular depression until 1–2s before drop.',
  },
  lsit_full: {
    setup: [
      'Press down hard through locked straight arms with shoulders pushed away from your ears.',
      'Lift your hips slightly forward of your hands and extend both legs straight out horizontally at 90°.',
      'Lock your knees completely straight, point your toes, and compress your quads actively toward your torso.',
    ],
    mistakes: [
      'Bending the knees or letting heels droop below hip height.',
      'Shrugging shoulders into your ears under fatigue.',
    ],
    tempo: 'Short crisp holds with steady breath; rest 2 min between sets.',
  },
  lsit_vsit: {
    setup: [
      'Press tall through locked arms on parallettes or floor with strong shoulder depression.',
      'Push your hips well forward past your hands while leaning your torso slightly back to counterbalance.',
      'Compress straight, locked legs upward past horizontal toward your chest.',
    ],
    mistakes: [
      'Bending knees to fake extra height or collapsing your chest down.',
      'Letting hips sit behind your wrists.',
    ],
    tempo: 'High-tension 4–10s holds; rest 2.5 min for hip-flexor and tricep recovery.',
  },
  scap_pushup: {
    setup: [
      'Set up in a solid high plank with elbows completely locked and core braced tight.',
      'Keep your arms straight as you sink your chest down, letting your shoulder blades pinch smoothly together.',
      'Push the floor away hard to spread your shoulder blades apart into a rounded upper back and hold for 3 seconds.',
    ],
    mistakes: [
      'Bending the elbows even slightly—motion comes purely from the shoulder blades.',
      'Dropping your head or letting your lower back sag.',
    ],
    tempo: '1s sink, 1s push tall, 3s full protraction hold at the top of every rep.',
  },
  hollow_hold: {
    setup: [
      'Lie on your back, tuck your tailbone, and press your lower back completely flat into the floor.',
      'Lift your shoulder blades off the mat and extend arms overhead and legs straight just above the floor.',
      'Hold that rigid banana shape—if your lower back starts to peel up, raise your legs higher or tuck one knee.',
    ],
    mistakes: [
      'Allowing a gap to open under your lower back.',
      'Holding your breath instead of taking tight, steady shallow breaths.',
    ],
    tempo: 'Steady isometric brace with quiet shallow breathing; stop immediately if low back lifts.',
  },
  hollow_rock: {
    setup: [
      'Establish a rock-solid hollow hold with lower back glued flat into the floor and shoulder blades lifted.',
      'Extend arms overhead and legs long just above the floor into one rigid curved arc.',
      'Rock smoothly back and forth like a rocking chair without changing your hip or shoulder angle.',
    ],
    mistakes: [
      'Swinging arms or legs to create momentum—keep your body frozen in one curve.',
      'Letting your lower back arch off the floor.',
    ],
    tempo: 'Smooth rhythmic rocks with tight, steady breaths; tuck one knee if low back lifts.',
  },
  dragon_flag_tuck: {
    setup: [
      'Lie on a bench or mat and anchor both hands securely overhead on the bench edge or sturdy post.',
      'Press your upper back and shoulders into the surface, brace lats and abs hard, and lift your tucked hips vertically.',
      'Lower your pelvis slowly toward the floor while pivoting only off your upper back—never your neck.',
    ],
    mistakes: [
      'Putting pressure on your neck instead of anchoring through your upper back and lats.',
      'Arching the lower back as your hips descend.',
    ],
    tempo: '3s slow eccentric lower, 1s controlled lift; stop if lower back arches.',
  },
  hanging_knee_raise: {
    setup: [
      'Hang calmly from a pull-up bar with active shoulders and zero body swing.',
      'Exhale and curl your pelvis up toward your ribs to bring your knees high toward your chest.',
      'Lower smoothly all the way back to a controlled hang before starting the next rep.',
    ],
    mistakes: [
      'Swinging legs forward with momentum instead of curling the pelvis with your abs.',
      'Only lifting knees to hip height without rounding the lower back slightly at the top.',
    ],
    tempo: '1s controlled curl up, 1s top squeeze, 2s smooth hang return.',
  },
  hanging_leg_raise: {
    setup: [
      'Hang from the bar with straight elbows, active shoulders, and legs locked together.',
      'Press down gently on the bar with your lats and raise straight legs smoothly to horizontal or all the way to the bar.',
      'Lower slowly under full control to stop any swing at the bottom.',
    ],
    mistakes: [
      'Kipping or swinging between reps to generate momentum.',
      'Bending knees halfway up once hip flexors tire.',
    ],
    tempo: '1.5s lift, brief top control, 2–3s slow lowering to quiet hang.',
  },
  reverse_crunch: {
    setup: [
      'Lie on your back with arms resting beside you and knees bent ~90° above your hips.',
      'Exhale and use your lower abs to curl your tailbone and hips cleanly off the floor toward your ribs.',
      'Lower your spine back down one vertebra at a time until toes hover lightly.',
    ],
    mistakes: [
      'Kicking legs upward using momentum instead of curling the pelvis smoothly.',
      'Letting the lower back arch heavily when lowering feet.',
    ],
    tempo: '1s controlled curl, 1s top squeeze, 2s slow spinal unroll.',
  },
  dead_bug: {
    setup: [
      'Lie on your back with arms pointed straight up and knees bent 90° directly over your hips.',
      'Press your lower back firmly flat into the floor—keep zero gap under your spine.',
      'Exhale slowly as you extend one leg and the opposite arm toward the floor, hover cleanly, then return and switch.',
    ],
    mistakes: [
      'Letting the lower back arch off the mat as the leg lowers.',
      'Rushing through reps without coordinating slow exhales.',
    ],
    tempo: '2s slow reach with exhale, 1s hover pause, 1s smooth return.',
  },
  high_plank: {
    setup: [
      'Place hands directly under shoulders with arms locked straight and fingers spread wide.',
      'Push the floor away so your upper back fills out gently, tuck your ribs, and squeeze glutes and quads.',
      'Hold one straight, tense line from heels to crown of head.',
    ],
    mistakes: [
      'Letting hips sag toward the floor or piking them high to rest.',
      'Collapsing your chest down between your shoulder blades.',
    ],
    tempo: 'Steady full-body brace with calm rhythmic breaths.',
  },

  // ── Prehab & Mobility ──
  wrist_prehab: {
    setup: [
      'Kneel on all fours with palms flat, fingers spread wide, and elbows locked straight.',
      'Rock smoothly forward over your fingertips, side to side, then perform slow heel-of-palm lifts (first-knuckle push-ups).',
      'Finish with gentle backs-of-hands rocks and finger stretches—stay comfortably below any sharp pinch.',
    ],
    mistakes: [
      'Pushing aggressively into sharp wrist pain instead of warming gradually.',
      'Bending the elbows during palm lifts and dorsal rocks.',
    ],
    tempo: 'Slow 2–3s deliberate leans with relaxed shoulders and steady breathing.',
  },
  wall_slide: {
    setup: [
      'Stand with your lower back, upper back, and head resting gently against a wall, feet stepped slightly forward.',
      'Bring elbows and wrists against the wall in a W shape with ribs tucked down.',
      'Slide forearms smoothly overhead into a tall Y while keeping ribs flat and shoulders out of your ears.',
    ],
    mistakes: [
      'Arching your lower back off the wall to reach higher overhead.',
      'Shrugging shoulders up toward your ears at the top.',
    ],
    tempo: '2s smooth overhead slide, 1s top reach, 2s controlled lower.',
  },
  prone_ytw: {
    setup: [
      'Lie face down with forehead resting lightly and neck relaxed.',
      'With thumbs pointing toward the ceiling, raise straight arms smoothly into a Y, lower, then repeat in a T and a bent-elbow W.',
      'Focus on squeezing between and below your shoulder blades rather than lifting your chest high.',
    ],
    mistakes: [
      'Shrugging upper traps toward your ears or straining your lower back.',
      'Rushing reps without holding each letter for a calm squeeze.',
    ],
    tempo: '1s lift, 2s hold in each Y, T, and W shape, 2s gentle lower.',
  },
  shoulder_dislocates: {
    setup: [
      'Hold a band or long towel wide with straight arms and ribs tucked down.',
      'Sweep smoothly overhead and behind your back without bending your elbows.',
      'Narrow your grip gradually only when your shoulders clear smoothly with zero pinch.',
    ],
    mistakes: [
      'Flaring your ribcage and arching the lower back to fake shoulder range.',
      'Bending elbows to force a grip that is too narrow.',
    ],
    tempo: 'Slow 2s arc over, 2s arc back; inhale lifting overhead, exhale lowering.',
  },
  thoracic_opener: {
    setup: [
      'Start on all fours (or side-lying with top knee pinned down) to lock your lower back.',
      'Thread one arm underneath your torso, then rotate your chest and gaze smoothly open toward the ceiling.',
      'Pause at end-range and exhale deeply to let the upper back open further.',
    ],
    mistakes: [
      'Twisting from the hips instead of keeping the pelvis quiet.',
      'Rushing through reps without breathing into the top position.',
    ],
    tempo: '2s rotation, 2s deep exhale at end-range, slow controlled return.',
  },
};

function buildFallbackCue(ex) {
  const cat = ex?.category || 'skill';
  const isHold = ex?.type === 'hold' || ex?.type === 'skill';
  const isWeighted = ex?.type === 'weighted';
  const isPrehab = ex?.type === 'prehab' || cat === 'prehab';

  if (isPrehab) {
    return {
      setup: [
        ex?.notes || 'Move slowly through your comfortable full range with relaxed shoulders.',
        'Keep joints stacked and breathing steady rather than forcing range.',
      ],
      mistakes: [
        'Rushing through reps or pushing into sharp joint discomfort.',
        'Compensating with lower-back arch instead of isolating the target joint.',
      ],
      tempo: 'Slow, smooth 2–3s tempo with calm nasal breathing.',
    };
  }

  if (cat === 'push') {
    return {
      setup: [
        ex?.notes || 'Set a rigid hollow body line with ribs tucked and glutes engaged.',
        'Track elbows cleanly (~30–45°) and finish every rep with full scapular control.',
      ],
      mistakes: [
        'Letting hips sag or ribs flare as fatigue builds late in the set.',
        'Cutting the bottom stretch or rushing lockout without control.',
      ],
      tempo: isHold
        ? 'Steady brace, locked arms, and smooth breathing; stop 1–2s before form fades.'
        : '2s controlled descent, crisp drive, exhale through the sticking point.',
    };
  }

  if (cat === 'pull') {
    return {
      setup: [
        ex?.notes || 'Start from full extension and initiate by depressing your shoulder blades.',
        'Pull elbows smoothly toward your ribs with a rigid, swing-free torso.',
      ],
      mistakes: [
        'Shrugging shoulders toward the ears or cutting the bottom extension short.',
        'Using body English or leg kipping once grip and lats tire.',
      ],
      tempo: isHold
        ? 'Lock elbows straight, hold steady lat tension, and rest 2.5–3 min between efforts.'
        : `1s crisp pull, brief pause at peak squeeze, 2s controlled lower.${isWeighted ? ' Rest 2.5–3 min on heavy sets.' : ''}`,
    };
  }

  if (cat === 'legs') {
    return {
      setup: [
        ex?.notes || 'Root your whole foot firmly into the floor and brace your trunk before moving.',
        'Track your knee cleanly over your middle toes through full controlled depth.',
      ],
      mistakes: [
        'Collapsing the knee inward or peeling your heel off the floor.',
        'Bouncing out of the bottom instead of owning the transition.',
      ],
      tempo: '2–3s controlled eccentric, brief bottom control, exhale driving up.',
    };
  }

  return {
    setup: [
      ex?.notes || 'Press ribs down, engage your pelvis into a tight hollow brace, and move with control.',
      'Own both ends of the range without relying on momentum.',
    ],
    mistakes: [
      'Letting the lower back arch off the floor or swinging through reps.',
      'Holding your breath instead of keeping steady tension while breathing.',
    ],
    tempo: isHold
      ? 'Controlled brace with steady shallow breaths; stop before lower back loses position.'
      : '1s controlled lift, brief squeeze, 2s smooth lowering.',
  };
}

export function getStructuredCoachCue(exercise) {
  if (!exercise) return buildFallbackCue(null);
  const specific = EXERCISE_COACH_CUES[exercise.id];
  const base = specific || buildFallbackCue(exercise);
  return {
    setup: base.setup,
    steps: base.setup,
    mistakes: base.mistakes,
    tempo: base.tempo,
    isHighCns: HIGH_CNS_EXERCISE_IDS.has(exercise.id) || exercise.type === 'weighted',
    recommendedRestSec: exercise.restSec || (HIGH_CNS_EXERCISE_IDS.has(exercise.id) ? 180 : 90),
  };
}
