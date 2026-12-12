import { deck } from './deck.mjs';
import { codes, updateWeight } from './core.mjs';

export const groups = {'無線通信': [], 'Q符号': [], '日常英語': [], '技術・仕事': [], 'すべて': []};
export const meanings = new Map();
for (const [word, meaning, category] of deck) {
  meanings.set(word, meaning);
  groups[category].push(word);
  if (category === 'Q符号') groups['無線通信'].push(word);
  groups['すべて'].push(word);
}

export function newWords() {
  return {history: [], records: {}, correct: 0, category: '無線通信'};
}

export function record(state, word, typed, time = new Date().toISOString(), morse) {
  const entry = state.records[word] ??= {weight: 1, correct: 0, incorrect: 0, streak: 0};
  const before = entry.weight;
  const correct = word === typed;
  entry.weight = updateWeight(before, correct);
  entry[correct ? 'correct' : 'incorrect']++;
  entry.streak = correct ? entry.streak + 1 : 0;
  entry.last = time;
  if (correct) state.correct++;
  state.history.push({word, typed, correct, time, before, after: entry.weight, ...(morse ? {morse} : {})});
  return correct;
}

export function restoreWords(data) {
  const state = newWords();
  if (data === undefined) return state;
  if (!Array.isArray(data.history) || !Object.hasOwn(groups, data.category)) throw Error();
  state.category = data.category;
  for (const {word, typed, time, morse} of data.history) {
    if (!meanings.has(word) || typeof typed !== 'string' || !/^[A-Z]*$/.test(typed)
        || typeof time !== 'string' || !Number.isFinite(Date.parse(time))) throw Error();
    if (morse !== undefined && (typeof morse !== 'string' || !/^[. -]+$/.test(morse))) throw Error();
    record(state, word, typed, time, morse);
  }
  return state;
}

export function distribution(state) {
  const last = state.history.at(-1)?.word;
  const weights = groups[state.category].map(word => [
    word, word === last ? 0 : state.records[word]?.weight ?? 1
  ]);
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  return weights.map(([word, weight]) => [word, weight / total]);
}

export function pick(state, random = Math.random()) {
  let fallback;
  for (const [word, probability] of distribution(state)) {
    if (!probability) continue;
    fallback = word;
    random -= probability;
    if (random < 0) return word;
  }
  return fallback;
}

export function pulses(text) {
  const result = [];
  let start = 0;
  for (const letter of text) {
    for (const mark of codes[letter]) {
      const length = mark === '.' ? 1 : 3;
      result.push({start, length});
      start += length + 1;
    }
    start += 2;
  }
  return result;
}
