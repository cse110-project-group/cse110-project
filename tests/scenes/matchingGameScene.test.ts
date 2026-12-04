// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Konva from 'konva';
import { initMatchingMiniGame } from "../../src/scenes/matchingGameScene.ts";

// Fake question source: card texts are P0/A0, P1/A1, ... so pairs are predictable.
vi.mock('../../src/systems/trigGenerator.ts', () => {
	class MatchingGameQuestionSource {
		private n = 0;
		getQuestion() {
			const n = this.n++ % 4; // cycle P0..P3 so every round looks the same
			return { difficulty: 'easy', prompt: `P${n}`, answer: `A${n}` };
		}
	}
	return { MatchingGameQuestionSource };
});

/** The Konva stage created by the most recent init call. */
function currentStage() {
	return Konva.stages[Konva.stages.length - 1];
}

/** Finds the Text node with this exact text and fires a click on its parent group. */
function clickByText(text: string) {
	const node = currentStage()
		.find('Text')
		.find((n) => (n as Konva.Text).text() === text);
	if (!node) throw new Error(`No text node "${text}"`);
	node.getParent()!.fire('click');
}

function isVisible(text: string) {
	const node = currentStage()
		.find('Text')
		.find((n) => (n as Konva.Text).text() === text);
	return node!.getParent()!.visible();
}

/** Text of the first Text node matching the predicate. */
function findText(predicate: (t: string) => boolean) {
	const node = currentStage()
		.find('Text')
		.find((n) => predicate((n as Konva.Text).text()));
	return node ? (node as Konva.Text).text() : undefined;
}

/** Matches all four pairs of the current round. */
function winRound() {
	for (let i = 0; i < 4; i++) {
		clickByText(`P${i}`);
		clickByText(`A${i}`);
	}
}

describe('initMatchingMiniGame', () => {
	beforeEach(() => {
		document.body.innerHTML = '<div id="container"></div>';
	});

	afterEach(() => {
		Konva.stages.slice().forEach((s) => s.destroy());
	});

	it('creates a stage and can be destroyed twice without throwing', () => {
		const handle = initMatchingMiniGame(vi.fn(), vi.fn());
		expect(Konva.stages).toHaveLength(1);
		handle.destroy();
		expect(() => handle.destroy()).not.toThrow();
		expect(Konva.stages).toHaveLength(0);
	});

	it('Exit before finishing calls onCancel, not onComplete', () => {
		const onComplete = vi.fn();
		const onCancel = vi.fn();
		initMatchingMiniGame(onComplete, onCancel);

		clickByText('Exit');

		expect(onCancel).toHaveBeenCalledOnce();
		expect(onComplete).not.toHaveBeenCalled();
	});

	it('matching every pair reveals Play Again', () => {
		initMatchingMiniGame(vi.fn(), vi.fn());
		expect(isVisible('Play Again')).toBe(false);

		winRound();

		expect(isVisible('Play Again')).toBe(true);
	});

	it('Exit after finishing a round calls onComplete', () => {
		const onComplete = vi.fn();
		const onCancel = vi.fn();
		initMatchingMiniGame(onComplete, onCancel);

		winRound();
		clickByText('Exit');

		expect(onComplete).toHaveBeenCalledOnce();
		expect(onCancel).not.toHaveBeenCalled();
	});

	it('Play Again deals a fresh round that is playable', () => {
		initMatchingMiniGame(vi.fn(), vi.fn());
		winRound();
		expect(isVisible('Play Again')).toBe(true);

		clickByText('Play Again');

		expect(isVisible('Play Again')).toBe(false);
		expect(findText((t) => t.startsWith('Pairs found'))).toBe('Pairs found: 0 / 4');

		clickByText('P0');
		clickByText('A0');
		expect(findText((t) => t.startsWith('Pairs found'))).toBe('Pairs found: 1 / 4');
	});

});
