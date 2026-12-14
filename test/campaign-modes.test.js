const test = require('node:test');
const assert = require('node:assert/strict');
const { Run, maps, normal, difficulties, cell } = require('../src/game.js');
const { basic, modes, Progress, Selection, pages } = require('../src/campaign-modes.js');
const { Setup } = require('../src/custom.js');

function storage() {
  const saved = new Map();
  return () => new Progress(
    (id, d) => saved.get(id + '/' + d.name),
    (id, d, row) => saved.set(id + '/' + d.name, row.slice())
  );
}

test('all three campaigns share the 30 maps, bosses and tower unlocks with independent rules', () => {
  assert.deepEqual(modes.map((m) => m.name), ['Basic', 'Mutation', 'Living Map']);
  const selection = new Selection(storage()());
  selection.selectMode('missing');
  assert.equal(selection.modeId, basic.id);
  assert.throws(() => new Run(0, undefined, normal, 'missing'), /Unavailable campaign mode/);
  for (const [i, map] of maps.entries()) {
    const plain = new Run(i);
    const mutation = new Run(i, undefined, normal, 'mutation');
    const living = new Run(i, undefined, normal, 'living-map');
    assert.equal(plain.garden, null);
    for (const run of [plain, mutation, living]) {
      assert.equal(run.map, map);
      assert.equal(run.custom, undefined);
      assert.equal(run.mapId, i);
      assert.equal(run.gold, 50);
      assert.equal(run.selling, 100);
      assert.deepEqual(run.forms, plain.forms);
    }
    assert.equal(mutation.garden.choices.length, 3);
    assert.equal(mutation.start(), false);
    assert.equal(mutation.garden.spirits, null);
    assert.ok(living.garden.spirits);
    assert.equal(living.garden.choices.length, 0);
    assert.equal(living.start(), true);
  }
  const setup = new Setup();
  setup.mode('Wild Garden');
  const custom = new Run(setup.build());
  assert.equal(custom.modeId, null);
  assert.equal(custom.garden.choices.length, 3);
  assert.ok(custom.garden.spirits);
});

test('each mode unlocks on any difficulty, keeps separate best scores and resumes after reload', () => {
  const reload = storage();
  const progress = reload();
  const easy = difficulties[0];
  for (const { id } of modes) {
    assert.equal(progress.unlocked(id, 0), true);
    assert.equal(progress.unlocked(id, 1), false);
  }
  for (const [i, { id }] of modes.entries()) {
    const win = { modeId: id, mapId: 0, difficulty: easy, hp: 80 + i, phase: 'won' };
    progress.record(win);
    progress.record({ ...win, hp: 1 });
    progress.record({ ...win, difficulty: normal, hp: 40 + i });
    progress.record({ ...win, phase: 'lost', hp: 100 });
    progress.record({ ...win, modeId: null, hp: 100 });
    for (const [j, mode] of modes.entries())
      assert.equal(progress.unlocked(mode.id, 1), j <= i);
  }
  const restored = reload();
  for (const [i, { id }] of modes.entries()) {
    assert.equal(restored.scores(id, easy)[0], 80 + i);
    assert.equal(restored.scores(id, normal)[0], 40 + i);
    assert.equal(restored.unlocked(id, 1), true);
    assert.equal(restored.unlocked(id, 2), false);
    assert.equal(restored.unlocked(id, maps.length), false);
  }
});

test('Mutation offers picks on 1, 4 and 7, swaps on 12 and 17, and repeats the draw on retry', () => {
  function draft(id) {
    const run = new Run(id, undefined, normal, 'mutation');
    const garden = run.garden;
    const draws = [];
    for (let wave = 1; wave <= 20; wave++) {
      run.waveIndex = wave - 1;
      if (wave > 1) garden.draft();
      if (![1, 4, 7, 12, 17].includes(wave)) {
        assert.equal(garden.choices.length, 0);
        continue;
      }
      assert.equal(garden.choices.length, 3);
      draws.push(garden.choices.map((card) => card.id));
      assert.equal(garden.swapping, wave > 7);
      if (wave === 17) assert.ok(garden.choose('keep'));
      else {
        const card = garden.choices[0];
        assert.ok(garden.choose(card.id));
        if (wave === 12) {
          assert.equal(run.start(), false);
          assert.ok(garden.choose(garden.picks[1].id));
          assert.equal(garden.picks[1], card);
        }
      }
    }
    assert.equal(garden.picks.length, 3);
    return draws;
  }
  assert.deepEqual(draft(0), draft(0));
  assert.notDeepEqual(draft(0), draft(1));
});

test('Living Map repeats the spirit warning, visit and recap when replaying the same defense', () => {
  function firstWave() {
    const run = new Run(0, undefined, normal, 'living-map');
    const id = cell(10, 4);
    run.plant(id);
    run.upgrade(id, 1);
    run.upgrade(id, 1);
    run.start();
    const visit = [];
    while (run.phase === 'fight') {
      run.tick();
      const spirit = run.garden.spirits.visitor;
      if (spirit && spirit.warning !== visit.at(-1)?.warning)
        visit.push({ warning: spirit.warning, x: spirit.x, y: spirit.y, time: run.elapsed });
    }
    assert.deepEqual(visit.map((event) => event.warning), [true, false]);
    const [recap] = run.garden.recap;
    assert.equal(recap.title, 'Hungry Mushroom');
    assert.match(recap.info, /poisoned/);
    return { visit, recap };
  }
  assert.deepEqual(firstWave(), firstWave());
});

test('selection resumes the current run or the first uncleared map and can preview every page', () => {
  const progress = new Progress(() => Array(29).fill(100));
  const draft = new Selection(progress);
  assert.equal(draft.mapId, 29);
  assert.equal(draft.canStart, true);
  assert.equal(draft.page, pages.at(-1));
  assert.equal(draft.completed, 29);
  draft.move(1);
  assert.equal(draft.mapId, 29);
  const run = new Run(5, undefined, difficulties[2]);
  const current = new Selection(progress, run);
  assert.equal(current.mapId, 5);
  assert.equal(current.difficulty, difficulties[2]);
  current.move(1);
  assert.equal(current.page, pages[1]);
  assert.equal(run.mapId, 5);
  const complete = new Selection(new Progress(() => Array(30).fill(100)));
  assert.equal(complete.mapId, 29);
  assert.equal(complete.completed, 30);
});
