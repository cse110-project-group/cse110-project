import { MatchingGameQuestionSource } from "./trigGenerator.ts";
import { formatLatexForCanvas } from "./latexFormatter.ts";

/**
 * One card on the matching board. Two cards share a `pairId` when they are
 * equivalent (a trig expression and its exact value).
 */

export interface Card {
	id: number;
	pairId: number;
	text: string;
}

/**
 * Result of calling {@link Round.pick}, discriminated by `kind`:
 * - `ignored`: the pick had no effect (unknown card, already matched, or same card twice).
 * - `first`: the first card of a guess was selected.
 * - `match`: the second card completed a pair (`a` and `b` are the two cards).
 * - `mismatch`: the second card did not match the first, and the selection is cleared.
 */
export type PickResponse =
	| { kind: 'ignored' }
	| { kind: 'first'; card: Card }
	| { kind: 'match'; a: Card; b: Card }
	| { kind: 'mismatch'; a: Card; b: Card };

/**
 * Game logic for one round of the equivalent-cards matching mini-game.
 * Holds the shuffled cards and tracks selections and matches. It does no
 * drawing, so it can be unit tested without Konva.
 */
export class Round {
	readonly cards: Card[];
	private selected: Card | null = null;
	private matchedPairs = new Set<number>();

	/**
	 * Creates a round with two cards per pair, shuffled together.
	 *
	 * @param pairs - Question/answer pairs; each becomes two cards sharing a `pairId`.
	 * @param shuffle - Ordering function for the cards. Defaults to a random shuffle;
	 * pass `(cards) => cards` in tests for a predictable order.
	 */
	constructor(pairs: { prompt: string; answer: string }[], shuffle = defaultShuffle) {
		const cards = pairs.flatMap((p, i) => [
			{ id: i * 2, pairId: i, text: p.prompt },
			{ id: i * 2 + 1, pairId: i, text: p.answer },
		]);
		this.cards = shuffle(cards);
	}

	/**
	 * Registers the player picking a card. The first pick of a guess is stored;
	 * the second pick is compared against it, and the selection resets either way.
	 *
	 * @param cardId - The {@link Card.id} of the card that was clicked.
	 * @returns A {@link PickResponse} describing what the pick did.
	 */
	pick(cardId: number): PickResponse {
		const card = this.cards.find((c) => c.id == cardId);
		if (!card || this.matchedPairs.has(card.pairId)) return { kind: 'ignored' };
		if (!this.selected) { this.selected = card; return { kind: 'first', card }; }
		if (this.selected.id === card.id) return { kind: 'ignored' };

		const a = this.selected;
		this.selected = null;
		if (a.pairId === card.pairId) {
	  		this.matchedPairs.add(a.pairId);
	  		return { kind: 'match', a, b: card };
		}

		return { kind: 'mismatch', a, b: card };
  		}

	/**
	 * Checks whether every pair in the round has been matched.
	 *
	 * @returns `true` once all pairs are matched, otherwise `false`.
	 */
  	isComplete() {
		return this.matchedPairs.size === this.cards.length / 2;
	}
}

/**
 * Generates question/answer pairs for a round, skipping any question whose
 * displayed answer duplicates one already chosen, so every card has exactly
 * one partner (e.g. avoids both sin(π/6) and cos(π/3), which equal 1/2).
 *
 * Gives up after 50 attempts, so it may return fewer than `count` pairs if the
 * source cannot produce enough distinct answers.
 *
 * @param source - Question source to draw from.
 * @param difficulty - Difficulty passed to {@link MatchingGameQuestionSource.getQuestion}.
 * @param count - Number of pairs to generate. Defaults to 4.
 * @returns The generated pairs, each with a `prompt` and a distinct `answer`.
 */
export function buildPairs(source: MatchingGameQuestionSource, difficulty: 'easy'| 'medium' | 'hard', count = 4) {
	const pairs: { prompt: string; answer: string }[] = [];
	const seen = new Set<string>();
	let attempts = 0;
  	while (pairs.length < count && attempts++ < 50) {
		const q = source.getQuestion(difficulty);
		const key = formatLatexForCanvas(q.answer);
		if (seen.has(key)) continue;
		seen.add(key);
		pairs.push({ prompt: q.prompt, answer: q.answer });
  	}
  	return pairs;
}

/**
 * Returns a randomly ordered copy of an array using the Fisher-Yates shuffle.
 * The input array is not modified.
 *
 * @param arr - The array to shuffle.
 * @returns A new array with the same elements in random order.
 */
function defaultShuffle<T>(arr: T[]): T[] {
	const a = [...arr];
  	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(Math.random() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
  	}
  	return a;
}
