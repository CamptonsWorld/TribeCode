// What the prefabs cannot say goes in a rule. This one greets people and cheers for the last gem.
export default {
  about: 'Says hello, and points to the light when the gems are found',
  start(w) { w.say('Find the gems, then follow the light.'); },
  on: {
    pickup(w) { if (w.vars.gems === 3) { w.say('That is all of them!'); const l = w.find('light'); if (l) w.burst(l, '#ffe2a0'); } },
  },
};
