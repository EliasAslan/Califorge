import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'cf-m8-ai-'));

async function copyRewrite(relSrc, outRel, rewrites = []) {
  let src = await fs.readFile(path.resolve(relSrc), 'utf8');
  for (const [from, to] of rewrites) {
    src = src.replaceAll(from, to);
  }
  const fullOut = path.join(tempRoot, outRel);
  await fs.mkdir(path.dirname(fullOut), { recursive: true });
  await fs.writeFile(fullOut, src);
}

try {
  const libRewrites = [
    ["'./storage'", "'./storage.mjs'"],
    ["'./appearance'", "'./appearance.mjs'"],
    ["'./exerciseAdaptations'", "'./exerciseAdaptations.mjs'"],
    ["'./programData'", "'./programData.mjs'"],
  ];
  await copyRewrite('src/lib/storage.js', 'lib/storage.mjs', libRewrites);
  await copyRewrite('src/lib/appearance.js', 'lib/appearance.mjs', libRewrites);
  await copyRewrite('src/lib/exerciseAdaptations.js', 'lib/exerciseAdaptations.mjs', libRewrites);
  await copyRewrite('src/lib/programData.js', 'lib/programData.mjs', libRewrites);
  await copyRewrite('src/domain/catalogProvider.js', 'domain/catalogProvider.mjs', [
    ["'../lib/programData'", "'../lib/programData.mjs'"],
    ["'../lib/exerciseAdaptations'", "'../lib/exerciseAdaptations.mjs'"],
  ]);
  await copyRewrite('src/domain/athleteProfile.js', 'domain/athleteProfile.mjs');
  await copyRewrite('src/domain/programs.js', 'domain/programs.mjs', [
    ["'../lib/programData'", "'../lib/programData.mjs'"],
  ]);
  await copyRewrite('src/ai/contextBuilder.js', 'ai/contextBuilder.mjs', [
    ["'../domain/catalogProvider'", "'../domain/catalogProvider.mjs'"],
    ["'../domain/athleteProfile'", "'../domain/athleteProfile.mjs'"],
  ]);
  await copyRewrite('src/ai/importValidator.js', 'ai/importValidator.mjs', [
    ["'../domain/catalogProvider'", "'../domain/catalogProvider.mjs'"],
    ["'../domain/programs'", "'../domain/programs.mjs'"],
  ]);

  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };

  const programs = await import(pathToFileURL(path.join(tempRoot, 'domain/programs.mjs')));
  const ctx = await import(pathToFileURL(path.join(tempRoot, 'ai/contextBuilder.mjs')));
  const val = await import(pathToFileURL(path.join(tempRoot, 'ai/importValidator.mjs')));

  const templates = programs.buildBuiltinProgramTemplates('2026-12-20T00:00:00.000Z');

  // 1. Privacy redaction by default (displayName & notes excluded) + equipment filtering
  const packet = ctx.buildAiContextPacket({
    athleteProfile: {
      displayName: 'Elias Secret',
      equipment: ['Floor'],
      goals: { primary: ['front_lever'], secondary: [] },
      restrictions: { avoidJoints: ['wrist'], avoidExerciseIds: ['pushup'] },
    },
    activeProgram: templates.skill,
    currentWeek: 2,
    sessions: [{
      date: '2026-12-19T10:00:00.000Z',
      workoutId: 'push_a',
      week: 2,
      durationSec: 2100,
      feel: 'right',
      note: 'Private personal journal note',
      exercises: [{ exerciseId: 'lc_handstand', sets: [{ completed: true, skipped: false, tags: ['wrist'] }] }],
    }],
  });
  const serialized = JSON.stringify(packet);
  assert.equal(serialized.includes('Elias Secret'), false, 'displayName must be redacted by default');
  assert.equal(serialized.includes('Private personal journal note'), false, 'workout notes must be redacted by default');
  assert.ok(serialized.length < 6000, 'Context packet must stay compact');
  assert.equal(packet.allowedExerciseIds.includes('ring_dips'), false, 'Unowned gear must be filtered from allowedExerciseIds');
  assert.equal(packet.allowedExerciseIds.includes('pushup'), false, 'Avoided exercises must be filtered from allowedExerciseIds');
  assert.equal(packet.recentSessions[0].exercises[0], 'hs_freestanding', 'Session IDs must be normalized');

  // Opt-in includes displayName and notes
  const optInPacket = ctx.buildAiContextPacket({
    athleteProfile: { displayName: 'Elias', equipment: ['Floor'] },
    activeProgram: templates.skill,
    sessions: [{ date: '2026-12-19T10:00:00.000Z', note: 'Felt strong', exercises: [] }],
    options: { includeDisplayName: true, includeNotes: true },
  });
  assert.equal(optInPacket.athlete.displayName, 'Elias');
  assert.equal(optInPacket.recentSessions[0].note, 'Felt strong');

  // 2. Prompt builder works for all 3 templates
  for (const tpl of ctx.AI_PROMPT_TEMPLATES) {
    const prompt = ctx.buildExternalAiPrompt({ templateId: tpl.id, contextPacket: packet });
    assert.ok(prompt.includes('califorge.ai.context.v1'));
  }

  // 3. Validator rejects malformed JSON, out-of-bounds duration, unknown exercise IDs, non-contiguous phases
  assert.equal(val.validateAiProgramImport('{ bad json').valid, false);
  assert.equal(val.validateAiProgramImport(JSON.stringify({ name: 'Bad', durationWeeks: 99, schedule: [], workouts: {} })).valid, false);
  const badEx = val.validateAiProgramImport(JSON.stringify({
    name: 'Unknown Move',
    durationWeeks: 4,
    phases: [{ name: 'Build', templateKey: 'accumulation', startWeek: 1, endWeek: 4, durationWeeks: 4 }],
    schedule: [{ day: 'Monday', short: 'MON', workoutId: 'w1' }],
    workouts: { w1: { name: 'Day 1', category: 'push', exercises: ['nonexistent_move'] } },
  }));
  assert.equal(badEx.valid, false);
  assert.ok(badEx.errors.some((e) => e.includes('nonexistent_move')));

  // 4. Valid fenced JSON normalizes aliases, emits equipment & Tier 2 straight-arm warnings, builds v1 draft
  const fencedJson = [
    'Here is your program:',
    '```json',
    JSON.stringify({
      name: '6-Week Skill Block',
      blurb: 'Pull and handstand emphasis',
      durationWeeks: 6,
      phases: [
        { name: 'Accumulation', templateKey: 'accumulation', startWeek: 1, endWeek: 4, durationWeeks: 4 },
        { name: 'Deload', templateKey: 'deload', startWeek: 5, endWeek: 5, durationWeeks: 1 },
        { name: 'Intensification', templateKey: 'intensification', startWeek: 6, endWeek: 6, durationWeeks: 1 },
      ],
      schedule: [
        { day: 'Monday', short: 'MON', workoutId: 'd1' },
        { day: 'Wednesday', short: 'WED', workoutId: 'd1' },
        { day: 'Friday', short: 'FRI', workoutId: 'd1' },
      ],
      workouts: {
        d1: {
          name: 'Skill Day',
          category: 'push',
          exercises: ['lc_handstand', 'pl_tuck', 'fl_tuck'], // pl_tuck (4) + fl_tuck (4) x 3 days = 24 straight-arm sets/wk!
        },
      },
    }),
    '```',
  ].join('\n');

  const ok = val.validateAiProgramImport(fencedJson, {
    equipment: ['Floor'],
    draftId: 'prog_ai_test',
    nowIso: '2026-12-20T18:00:00.000Z',
  });
  assert.equal(ok.valid, true, `Expected valid import, got errors: ${ok.errors.join('; ')}`);
  assert.equal(ok.program?.origin, 'imported');
  assert.equal(ok.program?.version, 1);
  assert.equal(ok.versionRecord?.versionKey, 'prog_ai_test@v1');
  assert.equal(ok.diff?.aliasesResolved.length, 1);
  assert.equal(ok.diff?.aliasesResolved[0].to, 'hs_freestanding');
  assert.ok(ok.warnings.some((w) => w.includes('equipment')), 'Must warn on unowned equipment');
  assert.ok(ok.warnings.some((w) => w.includes('Straight-arm volume')), 'Must warn on high straight-arm weekly volume');

  // Verify upgraded 8-section interactive coach prompt structure
  const coachPrompt = ctx.buildExternalAiPrompt({ templateId: 'design_program', contextPacket: packet });
  assert.ok(coachPrompt.includes('# 1. Role & Responsibilities'), 'Coach prompt must define role');
  assert.ok(coachPrompt.includes('# 3. Interview Protocol'), 'Coach prompt must include interview protocol');
  assert.ok(coachPrompt.includes('# 4. Goal Prioritization'), 'Coach prompt must include goal prioritization');
  assert.ok(coachPrompt.includes('# 6. Phase Design'), 'Coach prompt must include phase design');
  assert.ok(coachPrompt.includes('# 8. Self-Validation Requirements'), 'Coach prompt must include self-validation');

  console.log('Califorge M8 external AI context & import validator checks passed.');
} finally {
  await fs.rm(tempRoot, { recursive: true, force: true });
}
