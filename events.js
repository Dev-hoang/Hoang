'use strict';

const ROUTES = {
  fullmoon: 'fullmoon',
  nearfullmoon: 'nearfullmoon',
  nearmoon: 'nearfullmoon',
  mirage: 'mirage',
  elites: 'elites',
  elite: 'elites',
  kitsune: 'kitsune',
  prehistoric: 'prehistoric',
  factory: 'factory',
  '4hours': 'fourhours',
  fourhours: 'fourhours',
  pirate: 'pirate',
  legendarysword: 'legendarysword',
  sword: 'legendarysword',
  fruit: 'fruit',
  cakeprince: 'cakeprince',
  darkbeard: 'darkbeard',
  soulreaper: 'soulreaper',
  cursedcaptain: 'cursedcaptain',
  ripindra: 'ripindra',
  doughking: 'doughking',
  tyrant: 'tyrant',
  castleraid: 'pirate',
};

function normalize(name) {
  return String(name).trim().toLowerCase().replace(/[\s_-]+/g, '');
}

function resolveEvent(name) {
  const key = normalize(name);
  const route = ROUTES[key];
  return route ? { key, route } : null;
}

function listEvents() {
  return [...new Set(Object.keys(ROUTES))].sort();
}

module.exports = { resolveEvent, listEvents };
