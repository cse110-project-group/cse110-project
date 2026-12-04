import { describe, it, expect } from 'vitest';
import { Round, buildPairs } from '../../src/systems/matchingRound.ts';
import { MatchingGameQuestionSource } from '../../src/systems/trigGenerator.ts';

const pairs = [
	{ prompt: 'A', answer: 'a' },
	{ prompt: 'B', answer: 'b' },
];

const keepOrder = <T>(arr: T[]) => arr;

describe('Round', () => {
	it('creates two cards per pair', () => {
		const round = new Round(pairs, keepOrder);
		expect(round.cards).toHaveLength(4);
	});

	it('first pick returns "first"', () => {
		const round = new Round(pairs, keepOrder);
		expect(round.pick(0).kind).toBe('first');
	});

	it('picking both halves of a pair returns "match"', () => {
		const round = new Round(pairs, keepOrder);
		round.pick(0);
		expect(round.pick(1).kind).toBe('match');
	});

	it('picking cards from different pairs returns "mismatch"', () => {
		const round = new Round(pairs, keepOrder);
		round.pick(0);
		expect(round.pick(2).kind).toBe('mismatch');
	});

	it('ignores picking the same card twice', () => {
		const round = new Round(pairs, keepOrder);
		round.pick(0);
		expect(round.pick(0).kind).toBe('ignored');
	});

	it('ignores cards that are already matched', () => {
		const round = new Round(pairs, keepOrder);
		round.pick(0);
		round.pick(1);
		expect(round.pick(0).kind).toBe('ignored');
	});

	it('after a mismatch, the next pick starts fresh', () => {
		const round = new Round(pairs, keepOrder);
		round.pick(0);
		round.pick(2);
		expect(round.pick(1).kind).toBe('first');
	});

	it('is complete only after all pairs are matched', () => {
		const round = new Round(pairs, keepOrder);
		expect(round.isComplete()).toBe(false);
		round.pick(0); round.pick(1);
		expect(round.isComplete()).toBe(false);
		round.pick(2); round.pick(3);
		expect(round.isComplete()).toBe(true);
	});
});

describe('buildPairs', () => {
	it('returns 4 pairs with distinct answers', () => {
		const result = buildPairs(new MatchingGameQuestionSource(), 'easy');
		expect(result).toHaveLength(4);
		const answers = result.map((p) => p.answer);
		expect(new Set(answers).size).toBe(4);
	});
});
