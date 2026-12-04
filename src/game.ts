import Input from './systems/input.ts';
import kv from 'konva';
import Player from './entities/player/player.ts';
import Action from './entities/action/action.ts';
import { ActionType } from './entities/action/action.ts';
import ActionManager from './systems/actionManager.ts';
import Slope from './entities/slope/slope.ts';
import { checkLevelClear } from './systems/collision.ts';
import type { Level } from './levels/level.ts';
import { LevelParser } from './levels/levelParser.ts';
import { loadLevel, unloadLevel } from './scenes/gameScene.ts';

/**
 * Top-level game object. Creates the Konva stage, owns the shared
 * {@link Input} and all entities, and runs the main loop.
 *
 * Expects an element with id `container` to exist in the page (see
 * `index.html`); the stage is sized to fill the window.
 *
 * @example
 * const game = new Game();
 * game.start();
 */
export default class Game {
	/** Side length for a unit grid in a level */
	public static readonly GRID_UNIT = 30;
	/**
	 * Longest frame the game will simulate, in seconds. When the tab is in the
	 * background `requestAnimationFrame` pauses, so the first frame back would
	 * otherwise see a huge delta and entities would jump across the screen.
	 */
	private static readonly MAX_DELTA_TIME = 0.1;

	private input: Input;
	private stage: kv.Stage;
	private gameLayer: kv.Layer;
	private player: Player;
	private actionManager?: ActionManager;
	private levels: Level[];
	private currentLevelIndex = 0;
	/** Timestamp of the previous frame, in milliseconds. */
	private lastTime = 0;
	private hasLoggedEmptyLevels = false;
	private rafId: number | null = null;
	private isDestroyed = false;

	slopeArray: Slope[] = [];

	private handleResize = () => {
		const width = window.innerWidth;
		const height = window.innerHeight;
		this.stage.width(width);
		this.stage.height(height);

		const bottomSpikes = this.gameLayer.findOne('.bottom-spikes');
		if (bottomSpikes) {
			bottomSpikes.y(height - 30);
			bottomSpikes.width(width);
		}

		const actions = this.gameLayer.find('.action');
		const actionSeparation = 300;
		const actionYOffset = 50;
		actions.forEach((actionNode, index) => {
			const offsetX =
				index * actionSeparation -
				Math.max(0, actions.length / 2.0 - 0.5) * actionSeparation;
			actionNode.position({
				x: width / 2 + offsetX,
				y: height - actionYOffset,
			});
		});

		this.gameLayer.batchDraw();
	};

	/** Builds the stage and layer and places the player at the center. */
	constructor() {
		this.stage = new kv.Stage({
			container: 'container',
			width: window.innerWidth,
			height: window.innerHeight
		});
		this.gameLayer = new kv.Layer();
		this.stage.add(this.gameLayer);

		// below are the test platforms so u can test movement, delete when we have levels
		// START TEST PLATFORMS
		/*
		const unit = Game.GRID_UNIT; // 30
		const snap = (val: number) => Math.floor(val / unit) * unit;

		const gridWidth = snap(this.stage.width());
		const centerX = snap(this.stage.width() / 2);
		const floorTop = snap(this.stage.height() - 90);

		const floor = new kv.Rect({
			x: 0,
			y: this.stage.height() - 100,
			width: this.stage.width(),
			height: 100,
			fill: '#555',
			name: 'solid'
		});
		this.gameLayer.add(floor);

		const platforms = [
			{ x: centerX + 90, rise: 120 },
			{ x: centerX + 300, rise: 210 },
			{ x: centerX + 90, rise: 330 },
			{ x: centerX - 240, rise: 120 },
			{ x: centerX - 450, rise: 210 },
		];

		const tempLevel1: Level = {
			levelId: 1,
			spawnPoint: { x: this.stage.width() / 2, y: this.stage.height() / 2 },
			platforms: [
				{
					upperLeft: { x: 0, y: floorTop },
					width: gridWidth,
					height: 120
				},
				// Temporary test platforms, placed relative to the screen center and
				// the floor's top. Each step rises 120px (under JUMP_HEIGHT) so every
				// one is reachable, and none overlap the player's spawn point.
				...platforms.map(({ x, rise }) => ({
					upperLeft: { x, y: floorTop - rise },
					width: 150,
					height: 30
				}))
			],
			walls: [],
			slopes: [
					{startPoint: {x: 1380, y: 360}, xComponent: 300, yComponent: -90},
					{startPoint: {x: 1080, y: 450}, xComponent: 300, yComponent: -90},
					{startPoint: {x: 120, y: 540}, xComponent: 300, yComponent: 0}
			],
			spikes: [],
			actions: [ActionType.COS, ActionType.SIN]
		};

		const tempLevel2: Level = {
			levelId: 2,
			spawnPoint: { x: 100, y: floorTop - 120 },
			platforms: [
				{
					upperLeft: { x: 0, y: floorTop },
					width: gridWidth,
					height: 120
				},
				{ upperLeft: { x: 210, y: floorTop - 90 }, width: 180, height: 30 },
				{ upperLeft: { x: 450, y: floorTop - 210 }, width: 180, height: 30 },
				{ upperLeft: { x: 720, y: floorTop - 150 }, width: 180, height: 30 },
				{ upperLeft: { x: 990, y: floorTop - 240 }, width: 180, height: 30 },
			],
			walls: [],
			slopes: [],
			spikes: [],
			actions: []
		};
		*/
		// END TEST PLATFORMS

		const parser = new LevelParser();
		const rawLevelModules = import.meta.glob('./levels/*.json', {
			eager: true,
			import: 'default',
		});

		this.levels = Object.entries(rawLevelModules)
			.map(([path, rawData]) => parser.validate(rawData, path))
			.sort((a, b) => a.levelId - b.levelId);

		this.input = new Input(this.stage.container());
		this.player = new Player(
			this.input, this.stage.width() / 2, this.stage.height() / 2
		);

		// SLOPES AND ACTIONS TEST
		// let cosAction = new Action(this.input, this.actionManager, ActionType.COS, this.stage.width() / 2 - 150, this.stage.height() - 50);
		// let sinAction = new Action(this.input, this.actionManager, ActionType.SIN, this.stage.width() / 2 + 150, this.stage.height() - 50);
		// this.gameLayer.add(cosAction.getSprite());
		// this.gameLayer.add(sinAction.getSprite());

		// let slope1 = new Slope(this.input, 1080, 510, 300, -90);
		// let slope2 = new Slope(this.input, 120, 540, 300, 0);
		// this.slopeArray = [slope1, slope2];
		// this.gameLayer.add(slope1.getSprite());
		// this.gameLayer.add(slope2.getSprite());
		// SLOPES AND ACTIONS TEST END

		this.gameLayer.add(this.player.getSprite());

		if (this.levels.length > 0) {
			[this.slopeArray, this.actionManager] =
					loadLevel(this.levels[this.currentLevelIndex],
							  this.gameLayer, this.player);
		}
		window.addEventListener('resize', this.handleResize);

		this.gameLayer.draw();
	}

	/**
	 * Runs once per animation frame: computes the time since the last frame
	 * (in seconds, capped at {@link Game.MAX_DELTA_TIME}) and updates every
	 * entity with it, then schedules itself
	 * again. Konva redraws the layer automatically when shapes change.
	 *
	 * @param time - High-resolution timestamp from `requestAnimationFrame`.
	 */
	private gameLoop = (time: number) => {
		if (this.isDestroyed) return;

		const deltaTime = Math.min(
			Game.MAX_DELTA_TIME,
			Math.max(0, (time - this.lastTime) / 1000)
		);
		this.lastTime = time;

		/** Remember to populate slopeArray with array containing level slopes */

		this.player.update(deltaTime, this.gameLayer.getChildren(), this.slopeArray);
		this.actionManager?.update(this.slopeArray);

		if (this.levels.length === 0) {
			// window.location.reload();
			if (!this.hasLoggedEmptyLevels) {
				console.error('No valid levels available.');
				this.hasLoggedEmptyLevels = true;
			}
			this.rafId = requestAnimationFrame(this.gameLoop);
			return;
		}

		const playerBox = this.player.getSprite().getClientRect({
			relativeTo: this.gameLayer
		});

		if (checkLevelClear(playerBox, this.stage.width())) {
			if (this.currentLevelIndex + 1 < this.levels.length) {
				this.currentLevelIndex += 1;
				[this.slopeArray, this.actionManager] =
						loadLevel(this.levels[this.currentLevelIndex],
								  this.gameLayer, this.player);
			} else {
				this.destroy();
				window.location.reload();
				return;
			}
		}

		this.rafId = requestAnimationFrame(this.gameLoop);
	}

	public getPlayer() { return this.player; }

	/** Starts the game loop. Call once after constructing the game. */
	public start() {
		if (this.isDestroyed || this.rafId !== null) return;
		this.lastTime = performance.now();
		this.rafId = requestAnimationFrame(this.gameLoop);
	}

	public destroy(): void {
		if (this.isDestroyed) return;
		this.isDestroyed = true;
		if (this.rafId !== null) {
			cancelAnimationFrame(this.rafId);
			this.rafId = null;
		}
		window.removeEventListener('resize', this.handleResize);
		this.input.destroy();
		unloadLevel(this.gameLayer);
		this.stage.destroy();
	}
}
