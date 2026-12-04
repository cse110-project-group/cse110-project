import Konva from 'konva';
import { LockGameQuestionSource } from '../systems/trigGenerator.ts';
import { loadCachedImage } from '../systems/imageCache.ts';

const WIDTH = 1280;
const HEIGHT = 720;
const TARGET_STREAK = 5;
const BG_IMAGE_PATH = '/assets/minigame_comb_lock.png';

export interface LockMiniGameHandle {
	destroy: () => void;
}

/**
 * Preloads the Combination Lock background image before switching scenes.
 * Returns true even if the image fails so the scene opens with its solid fallback background.
 */
export async function preloadLockMiniGameAssets(): Promise<boolean> {
	try {
		await loadCachedImage(BG_IMAGE_PATH);
	} catch (err) {
		console.error(err);
	}
	return true;
}

/**
 * Converts common LaTeX trig syntax from LockGameQuestionSource into readable Unicode math.
 */
function formatLatexForCanvas(latex: string): string {
	return latex
		.replace(/\$/g, '')
		.replace(/\\sin/g, 'sin')
		.replace(/\\cos/g, 'cos')
		.replace(/\\tan/g, 'tan')
		.replace(/\\pi/g, 'π')
		.replace(/\\sqrt\{([^{}]+)\}/g, '√$1')
		.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 / $2')
		.replace(/[{}]/g, '')
		.trim();
}

/**
 * Initializes the 4-digit unit-circle Combination Lock mini-game on `#container`.
 * Uses standard unit-circle orientation: 0 (0°) at 3 o'clock, increasing counterclockwise by 30° per step.
 * Requires solving {@link TARGET_STREAK} locks in a row; any wrong 4-digit entry resets the streak to 0.
 *
 * @param onComplete - Callback fired once the player solves 5 combinations in a row.
 * @param onCancel - Optional callback fired when the player closes/exits the mini-game.
 * @param difficulty - Difficulty passed to {@link LockGameQuestionSource} ('easy' | 'medium' | 'hard').
 */
export function initLockMiniGame(
	onComplete: () => void,
	onCancel?: () => void,
	difficulty: 'easy' | 'medium' | 'hard' = 'easy'
): LockMiniGameHandle {
	const source = new LockGameQuestionSource();

	let streak = 0;
	let targetCode: number[] = [];
	let enteredCode: number[] = [];
	let isTransitioning = false;
	let isDestroyed = false;
	let transitionTimer: ReturnType<typeof setTimeout> | undefined;
	const degreeLabels: Konva.Text[] = [];

	const stage = new Konva.Stage({
		container: 'container',
		width: window.innerWidth,
		height: window.innerHeight,
	});

	const layer = new Konva.Layer();
	stage.add(layer);

	function resize() {
		const scale = Math.min(
			window.innerWidth / WIDTH,
			window.innerHeight / HEIGHT
		);
		stage.width(window.innerWidth);
		stage.height(window.innerHeight);
		layer.scale({ x: scale, y: scale });
		layer.position({ x: 0, y: 0 });
		layer.batchDraw();
	}

	window.addEventListener('resize', resize);

	// 1. Background image (with solid + circular dial fallback if image fails to load)
	const bgFallbackGroup = new Konva.Group();
	bgFallbackGroup.add(
		new Konva.Rect({
			x: 0,
			y: 0,
			width: WIDTH,
			height: HEIGHT,
			fill: '#1a202c',
		}),
		new Konva.Circle({
			x: 877,
			y: 425,
			radius: 228,
			fill: '#2d3748',
			stroke: '#718096',
			strokeWidth: 6,
		}),
		new Konva.Circle({
			x: 877,
			y: 425,
			radius: 158,
			fill: '#1a202c',
			stroke: '#4a5568',
			strokeWidth: 3,
		})
	);
	layer.add(bgFallbackGroup);

	// loadCachedImage(BG_IMAGE_PATH)
	// 	.then((bgImg) => {
	// 		if (isDestroyed) return;

	// 		const targetRatio = WIDTH / HEIGHT; // 16:9
	// 		const imgRatio = bgImg.width / bgImg.height;

	// 		let cropX = 0;
	// 		let cropY = 0;
	// 		let cropWidth = bgImg.width;
	// 		let cropHeight = bgImg.height;

	// 		if (imgRatio < targetRatio) {
	// 			cropHeight = bgImg.width / targetRatio;
	// 			cropY = (bgImg.height - cropHeight) / 2;
	// 		} else if (imgRatio > targetRatio) {
	// 			cropWidth = bgImg.height * targetRatio;
	// 			cropX = (bgImg.width - cropWidth) / 2;
	// 		}

	// 		const bgNode = new Konva.Image({
	// 			x: 0,
	// 			y: 0,
	// 			width: WIDTH,
	// 			height: HEIGHT,
	// 			image: bgImg,
	// 			crop: {
	// 				x: cropX,
	// 				y: cropY,
	// 				width: cropWidth,
	// 				height: cropHeight,
	// 			},
	// 		});
	// 		layer.add(bgNode);
	// 		bgNode.moveToBottom();
	// 		bgFallbackGroup.destroy();
	// 		degreeLabels.forEach((label) => label.fill('#000000'));
	// 		layer.batchDraw();
	// 	})
	// 	.catch((err) => {
	// 		console.error('Failed to load lock background:', err);
	// 	});

	// 2. Top Header Banner
	const streakText = new Konva.Text({
		x: 0,
		y: 50,
		width: WIDTH,
		align: 'center',
		text: `STREAK: 0 / ${TARGET_STREAK}`,
		fontSize: 50,
		fontStyle: 'bold',
		fill: '#63b3ed',
	});
	layer.add(streakText);

	layer.add(
		new Konva.Text({
			x: 0,
			y: 120,
			width: WIDTH,
			align: 'center',
			text: 'Put all possible digits in INCREASING order',
			fontSize: 20,
			fontStyle: 'bold',
			fill: '#edf2f7',
		})
	);

	//Equation box
	layer.add(
		new Konva.Rect({
			x: 197,
			y: 250,
			width: 400,
			height: 100,
			cornerRadius: 12,
			fill: 'rgba(26, 32, 44, 0.85)',
			stroke: '#d69e2e',
			strokeWidth: 2,
		})
	);

	const equationText = new Konva.Text({
		x: 197,
		y: 285,
		width: 400,
		align: 'center',
		text: '',
		fontSize: 30,
		fontStyle: 'bold',
		fill: '#fbd38d',
	});
	layer.add(equationText);

	const statusText = new Konva.Text({
		x: 197,
		y: 370,
		width: 400,
		align: 'center',
		text: '',
		fontSize: 18,
		fontStyle: 'bold',
		fill: '#e2e8f0',
	});
	layer.add(statusText);

	// 3. Four combination display slots (left side)
	const slotLabels: Konva.Text[] = [];
	const slotStartX = 288;
	const slotY = 410;

	for (let i = 0; i < 2; i++) {
		const boxX = slotStartX + i * 140;
		layer.add(
			new Konva.Rect({
				x: boxX,
				y: slotY,
				width: 78,
				height: 88,
				cornerRadius: 10,
				fill: 'rgba(45, 55, 72, 0.92)',
				stroke: '#ecc94b',
				strokeWidth: 3,
			})
		);

		const label = new Konva.Text({
			x: boxX,
			y: slotY + 23,
			width: 78,
			align: 'center',
			text: '-',
			fontSize: 38,
			fontStyle: 'bold',
			fill: '#ffffff',
		});
		slotLabels.push(label);
		layer.add(label);
	}

	function refreshSlots() {
		for (let i = 0; i < 2; i++) {
			slotLabels[i].text(
				enteredCode[i] !== undefined ? String(enteredCode[i]) : '-'
			);
		}
		layer.batchDraw();
	}

	function loadNextQuestion() {
		const question = source.getQuestion(difficulty);
		// Map 12 -> 0 (3 o'clock = 0°) while keeping 1..11 -> 1..11 (30°..330° CCW)
		targetCode = question.lockNumbers.map((clockNum) => clockNum % 12);
		enteredCode = [];
		isTransitioning = false;
		equationText.text(`Equation: ${formatLatexForCanvas(question.prompt)}`);
		statusText.text('');
		statusText.fill('#e2e8f0');
		refreshSlots();
	}

	// 4. Circular 12-position unit-circle dial aligned over the stone wheel medallions
	const dialCenterX = 877;
	const dialCenterY = 425;
	const dialRadius = 192;

	// Crosshairs for visual reference
	layer.add(
		new Konva.Line({
			points: [
				dialCenterX - dialRadius + 25,
				dialCenterY,
				dialCenterX + dialRadius - 25,
				dialCenterY,
			],
			stroke: 'rgba(45, 55, 72, 0.65)',
			strokeWidth: 2,
		}),
		new Konva.Line({
			points: [
				dialCenterX,
				dialCenterY - dialRadius + 25,
				dialCenterX,
				dialCenterY + dialRadius - 25,
			],
			stroke: 'rgba(45, 55, 72, 0.65)',
			strokeWidth: 2,
		})
	);

	function handleDialClick(stepNum: number) {
		if (isTransitioning || enteredCode.length >= 4) return;

		enteredCode.push(stepNum);
		refreshSlots();

		if (enteredCode.length === 2) {
			isTransitioning = true;
			const isMatch = enteredCode.every(
				(val, idx) => val === targetCode[idx]
			);

			if (isMatch) {
				streak += 1;
				streakText.text(`PROGRESS: ${streak} / ${TARGET_STREAK}`);
				statusText.text(
					streak >= TARGET_STREAK
						? 'Vault Unlocked!'
						: `Unlocked! (${streak}/${TARGET_STREAK})`
				);
				statusText.fill('#68d391');
				layer.batchDraw();

				transitionTimer = setTimeout(() => {
					if (isDestroyed) return;
					if (streak >= TARGET_STREAK) {
						destroy();
						onComplete();
					} else {
						loadNextQuestion();
					}
				}, 700);
			} else {
				streak = 0;
				streakText.text(`PROGRESS: 0 / ${TARGET_STREAK}`);
				statusText.text(
					`Incorrect! Try again.`
				);
				statusText.fill('#fc8181');
				layer.batchDraw();

				transitionTimer = setTimeout(() => {
					if (isDestroyed) return;
					enteredCode = [];
					isTransitioning = false;
					refreshSlots();
					statusText.text('');
					statusText.fill('#e2e8f0');
					layer.batchDraw();
				}, 900);
			}
		}
	}

	// Place steps 0–11 starting at 3 o'clock (0°) and moving counterclockwise
	for (let step = 0; step < 12; step++) {
		const angleRad = -(step * (2 * Math.PI)) / 12;
		const px = dialCenterX + dialRadius * Math.cos(angleRad);
		const py = dialCenterY + dialRadius * Math.sin(angleRad);

		const nodeGroup = new Konva.Group({ x: px, y: py });

		const circle = new Konva.Circle({
			radius: 24,
			fill: 'rgba(45, 55, 72, 0.88)',
			stroke: '#ecc94b',
			strokeWidth: 2,
		});

		const text = new Konva.Text({
			x: -24,
			y: -10,
			width: 48,
			align: 'center',
			text: String(step),
			fontSize: 20,
			fontStyle: 'bold',
			fill: '#ffffff',
		});

		nodeGroup.add(circle, text);

		nodeGroup.on('mouseenter', () => {
			circle.fill('#3182ce');
			document.body.style.cursor = 'pointer';
			layer.batchDraw();
		});
		nodeGroup.on('mouseleave', () => {
			circle.fill('rgba(45, 55, 72, 0.88)');
			document.body.style.cursor = 'default';
			layer.batchDraw();
		});
		nodeGroup.on('click tap', () => handleDialClick(step));

		layer.add(nodeGroup);

		// Degree label inside the inner stone groove (white on dark fallback, black when image loads)
		const deg = step * 30;
		const labelRadius = dialRadius - 52;
		const lx = dialCenterX + labelRadius * Math.cos(angleRad);
		const ly = dialCenterY + labelRadius * Math.sin(angleRad);

		const degreeText = new Konva.Text({
			x: lx - 24,
			y: ly - 8,
			width: 48,
			align: 'center',
			text: `${deg}°`,
			fontSize: 13,
			fontStyle: 'bold',
			fill: '#ffffff',
		});
		degreeLabels.push(degreeText);
		layer.add(degreeText);
	}

	// 5. Clear & Exit buttons
	function createSimpleButton(
		x: number,
		y: number,
		label: string,
		fill: string,
		onClick: () => void
	) {
		const btn = new Konva.Group({ x, y });
		const rect = new Konva.Rect({
			width: 170,
			height: 46,
			cornerRadius: 8,
			fill,
			stroke: '#ffffff',
			strokeWidth: 1.5,
		});
		const txt = new Konva.Text({
			x: 0,
			y: 13,
			width: 170,
			align: 'center',
			text: label,
			fontSize: 19,
			fontStyle: 'bold',
			fill: '#ffffff',
		});
		btn.add(rect, txt);
		btn.on('mouseenter', () => {
			document.body.style.cursor = 'pointer';
		});
		btn.on('mouseleave', () => {
			document.body.style.cursor = 'default';
		});
		btn.on('click tap', onClick);
		layer.add(btn);
	}

	createSimpleButton(220, 555, 'Clear', '#4a5568', () => {
		if (isTransitioning) return;
		enteredCode = [];
		refreshSlots();
		statusText.text('');
		statusText.fill('#e2e8f0');
		layer.batchDraw();
	});

	if (onCancel) {
		createSimpleButton(406, 555, 'Exit', '#c53030', () => {
			destroy();
			onCancel();
		});
	}

	function destroy() {
		isDestroyed = true;
		if (transitionTimer !== undefined) {
			clearTimeout(transitionTimer);
		}
		window.removeEventListener('resize', resize);
		document.body.style.cursor = 'default';
		stage.destroy();
	}

	loadNextQuestion();
	resize();
	return { destroy };
}
