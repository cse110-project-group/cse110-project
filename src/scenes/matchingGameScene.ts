import Konva from 'konva';
import { MatchingGameQuestionSource } from "../systems/trigGenerator.ts";
import { formatLatexForCanvas } from "../systems/latexFormatter.ts";
import { Round, buildPairs } from "../systems/matchingRound.ts";

const WIDTH = 1920;
const HEIGHT = 1080;

const PAIR_COUNT = 4;

const CARD_W = 200;
const CARD_H = 280;
const GAP = 40;
const COLS = 4;
const START_X = (WIDTH - (COLS * CARD_W + (COLS - 1) * GAP)) / 2;
const ROWS = Math.ceil((PAIR_COUNT * 2) / COLS);
const GRID_H = ROWS * CARD_H + (ROWS - 1) * GAP;
const START_Y = (HEIGHT - GRID_H) / 2;
const BUTTON_Y = START_Y + GRID_H + 50;

const TRANSITION_MS = 700;


const DEFAULT_STATUS = 'Click two cards that have the same value.';

const BG_IMAGE_PATH = '/assets/minigame_matching.png';

type CardState = 'default' | 'selected' | 'matched' | 'wrong';

const CARD_FILL: Record<CardState, string> = {
	default: 'rgba(212, 185, 126, 0.92)',
	selected: '#3182ce',
	matched: '#2f855a',
	wrong: '#c53030',
};

/** Handle returned by {@link initMatchingMiniGame} so callers can tear the scene down. */
export interface MatchingMiniGameHandle {
	destroy: () => void;
}

/**
 * Initializes the equivalent-cards matching mini-game on `#container`.
 * The player pairs each trig expression with its exact value (4 pairs per round).
 *
 * @param onComplete - Fired once every pair has been matched.
 * @param onCancel - Optional callback fired when the player exits the mini-game.
 * @param difficulty - Difficulty passed to {@link MatchingGameQuestionSource}.
 */
export function initMatchingMiniGame(
	onComplete: () => void,
	onCancel?: () => void,
	difficulty: 'easy' | 'medium' | 'hard' = 'easy'
): MatchingMiniGameHandle {
	const source = new MatchingGameQuestionSource();
	let round = new Round(buildPairs(source, difficulty, PAIR_COUNT));
	let hasCompleted = false;

	let pairsFound = 0;
	let isTransitioning = false;
	let isDestroyed = false;
	let transitionTimer: ReturnType<typeof setTimeout> | undefined;

	const cardRects = new Map<number, Konva.Rect>();
	const cardStates = new Map<number, CardState>();

	const { stage, layer, resize } = createStage();
	const { setProgress, setStatus } = createHeader(layer);


	const background = new Konva.Rect({
  		x: 0,
  		y: 0,
  		width: WIDTH,
  		height: HEIGHT,
  		fill: '#1a202c',
  		listening: false,
	});
	layer.add(background);
	background.moveToBottom();

	const cardsGroup = new Konva.Group();
	layer.add(cardsGroup);

	const imageObj = new Image();
		imageObj.onload = () => {

			layer.batchDraw();
  			background.fill(null);
  			background.fillPatternImage(imageObj);
  			background.fillPatternRepeat('no-repeat');

  			background.fillPatternScale({
				x: WIDTH / imageObj.width,
				y: HEIGHT / imageObj.height,
  			});
	};

	imageObj.src = BG_IMAGE_PATH;

	/**
	 * Records a card's visual state and recolors its face to match.
	 *
	 * @param cardId - The id of the card to update.
	 * @param state - The new {@link CardState}.
	 */

	function setCardState(cardId: number, state: CardState) {
		cardStates.set(cardId, state);
		cardRects.get(cardId)?.fill(CARD_FILL[state]);
	}

	const playAgainBtn = createButton(
		layer, WIDTH / 2 + 20, BUTTON_Y, 'Play Again', '#2f855a',
		() => startRound()
	);
	playAgainBtn.visible(false);

	/**
	 * Handles a click on a card: asks the {@link Round} what the pick did and
	 * updates colors, status text and progress. Clicks are ignored while a
	 * mismatch is flashing or after all pairs are matched.
	 *
	 * @param cardId - The id of the clicked card.
	 */
	function handleCardClick(cardId: number) {
		if (isTransitioning || isDestroyed) return;

		const result = round.pick(cardId);

		switch (result.kind) {
			case 'ignored':
				return;

			case 'first':
				setCardState(result.card.id, 'selected');
				setStatus(DEFAULT_STATUS);
				break;

			case 'match': {
				setCardState(result.a.id, 'matched');
				setCardState(result.b.id, 'matched');
				pairsFound += 1;
				setProgress(pairsFound, round.cards.length/2);

				if (round.isComplete()) {
					hasCompleted = true;
					isTransitioning = true;
					setStatus('All pairs matched! Play again?', '#68d391');
					playAgainBtn.visible(true);
				} else {
					setStatus('Match!', '#68d391');
				}
				break;
			}

			case 'mismatch': {
				isTransitioning = true;
				setCardState(result.a.id, 'wrong');
				setCardState(result.b.id, 'wrong');
				setStatus('Not a match, try again.', '#fc8181');

				transitionTimer = setTimeout(() => {
					if (isDestroyed) return;
					setCardState(result.a.id, 'default');
					setCardState(result.b.id, 'default');
					setStatus(DEFAULT_STATUS);
					isTransitioning = false;
					layer.batchDraw();
				}, TRANSITION_MS);
				break;
			}
		}

		layer.batchDraw();
	}

	/**
	 * Starts a fresh round: generates new pairs, resets progress and status,
	 * hides Play Again, and rebuilds the card grid from scratch.
	 */
	function startRound() {
		if (transitionTimer !== undefined) clearTimeout(transitionTimer);
		round = new Round(buildPairs(source, difficulty, PAIR_COUNT));
		pairsFound = 0;
		isTransitioning = false;

		cardsGroup.destroyChildren();
		cardRects.clear();
		cardStates.clear();

		round.cards.forEach((card, index) => {
			const col = index % COLS;
			const row = Math.floor(index / COLS);
			const group = new Konva.Group({
				x: START_X + col * (CARD_W + GAP),
				y: START_Y + row * (CARD_H + GAP),
			});

			const BORDER = 8;

			const frame = new Konva.Rect({
				width: CARD_W,
				height: CARD_H,
				cornerRadius: 14,
				fill: '#ffffff',
				stroke: '#000000',
				strokeWidth: 4,
				shadowColor: '#000000',
				shadowBlur: 14,
				shadowOffset: { x: 0, y: 6 },
				shadowOpacity: 0.45,
			});
			const rect = new Konva.Rect({
				x: BORDER,
				y: BORDER,
				width: CARD_W - BORDER * 2,
				height: CARD_H - BORDER * 2,
				cornerRadius: 8,
				fill: CARD_FILL.default,
			});
			const label = new Konva.Text({
				width: CARD_W,
				height: CARD_H,
				padding: 10,
				align: 'center',
				verticalAlign: 'middle',
				text: formatLatexForCanvas(card.text),
				fontSize: 30,
				fontStyle: 'bold',
				fill: '#ffffff',
			});

			group.add(frame, rect, label);
			cardRects.set(card.id, rect);
			cardStates.set(card.id, 'default');

			group.on('mouseenter', () => {
				if (cardStates.get(card.id) === 'default') {
					rect.fill('#9c8145');
					layer.batchDraw();
				}
				document.body.style.cursor = 'pointer';
			});
			group.on('mouseleave', () => {
				if (cardStates.get(card.id) === 'default') {
					rect.fill(CARD_FILL.default);
					layer.batchDraw();
				}
				document.body.style.cursor = 'default';
			});
			group.on('click tap', () => handleCardClick(card.id));

			cardsGroup.add(group);
		});

	setProgress(0, round.cards.length/2);
	setStatus(DEFAULT_STATUS);
	playAgainBtn.visible(false);
	document.body.style.cursor = 'default';
	layer.batchDraw();
	}

	if (onCancel) {
		createButton(layer, (WIDTH/2)-190 , BUTTON_Y, 'Exit', '#c53030', () => {
			if (hasCompleted) {
				onComplete();
			} else onCancel();
		});
	}

	/**
	 * Tears down the scene: clears timers, removes the resize listener, resets
	 * the cursor and destroys the stage. Safe to call more than once.
	 */
	// function destroy() {
	// 	if (isDestroyed) return;
	// 	isDestroyed = true;
	// 	if (transitionTimer !== undefined) clearTimeout(transitionTimer);
	// 	window.removeEventListener('resize', resize);
	// 	document.body.style.cursor = 'default';
	// 	stage.destroy();
	// }

	function destroy() {
	console.log('destroy called, isDestroyed =', isDestroyed);
	if (isDestroyed) return;
	isDestroyed = true;
	if (transitionTimer !== undefined) clearTimeout(transitionTimer);
	window.removeEventListener('resize', resize);
	document.body.style.cursor = 'default';
	stage.destroy();
	console.log('after stage.destroy, still registered:', Konva.stages.includes(stage));
}

	startRound();
	resize();
	return { destroy };
}

// ---------- helpers ----------

/**
 * Creates the Konva stage and layer on `#container` and a `resize` function
 * that scales the 1920x1080 design space to fit the window. Registers the
 * resize listener; the caller must remove it when destroying the scene.
 *
 * @returns The stage, its layer, and the `resize` function.
 */
function createStage() {
	const stage = new Konva.Stage({
		container: 'container',
		width: window.innerWidth,
		height: window.innerHeight,
	});
	const layer = new Konva.Layer();
	stage.add(layer);

	function resize() {
		const scale = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT);
		stage.width(window.innerWidth);
		stage.height(window.innerHeight);
		layer.scale({ x: scale, y: scale });
		layer.position({ x: 0, y: 0 });
		layer.batchDraw();
	}
	window.addEventListener('resize', resize);

	return { stage, layer, resize };
}

/**
 * Draws the top banner with the title, how-to-play text, progress counter and
 * status line.
 *
 * @param layer - The layer to draw the header on.
 * @param totalPairs - Total pairs in a round, shown in the progress counter.
 * @returns `setProgress` to update the pairs-found counter and `setStatus` to
 * change the status line's text and color. Callers must redraw the layer afterward.
 */
function createHeader(layer: Konva.Layer) {
	layer.add(
		new Konva.Rect({
			x: 160, y: 16, width: WIDTH - 320, height: 180,
			cornerRadius: 10, fill: 'rgba(21, 35, 61, 0.85)',
			stroke: '#ffffff', strokeWidth: 2,
		})
	);
	layer.add(
		new Konva.Text({
			x: 0, y: 28, width: WIDTH, align: 'center',
			text: 'MATCH THE EQUIVALENT CARDS',
			fontSize: 28, fontStyle: 'bold', fill: '#e6e5e5',
		})
	);
	layer.add(
		new Konva.Text({
			x: 200, y: 68, width: WIDTH - 400, align: 'center',
			text: 'Click two cards to match them. Match each trig expression with its exact value. Find every pair to win!',
			fontSize: 20, fill: '#cbd5e0', lineHeight: 1.3,
		})
	);
	const progressText = new Konva.Text({
		x: 0, y: 118, width: WIDTH, align: 'center',
		text: 'Pairs found: 0',
		fontSize: 22, fontStyle: 'bold', fill: '#63b3ed',
	});
	const statusText = new Konva.Text({
		x: 0, y: 156, width: WIDTH, align: 'center',
		text: DEFAULT_STATUS, fontSize: 20, fill: '#e2e8f0',
	});
	layer.add(progressText, statusText);

	return {
		setProgress: (found: number, total: number) => progressText.text(`Pairs found: ${found} / ${total}`),
		setStatus: (text: string, color = '#e2e8f0') => {
			statusText.text(text);
			statusText.fill(color);
		},
	};
}

/**
 * Creates a clickable rounded button and adds it to the layer. Shows a pointer
 * cursor on hover.
 *
 * @param layer - The layer to add the button to.
 * @param x - Left edge of the button.
 * @param y - Top edge of the button.
 * @param label - Text shown on the button.
 * @param fill - Background color of the button.
 * @param onClick - Callback fired when the button is clicked or tapped.
 * @returns The button's Konva group, so callers can show/hide it.
 */
function createButton(
	layer: Konva.Layer,
	x: number,
	y: number,
	label: string,
	fill: string,
	onClick: () => void
) {
	const btn = new Konva.Group({ x, y });
	btn.add(
		new Konva.Rect({
			width: 170, height: 46, cornerRadius: 8,
			fill, stroke: '#ffffff', strokeWidth: 1.5,
		}),
		new Konva.Text({
			y: 13, width: 170, align: 'center', text: label,
			fontSize: 19, fontStyle: 'bold', fill: '#ffffff',
		})
	);
	btn.on('mouseenter', () => (document.body.style.cursor = 'pointer'));
	btn.on('mouseleave', () => (document.body.style.cursor = 'default'));
	btn.on('click tap', onClick);
	layer.add(btn);
	return btn;
}
