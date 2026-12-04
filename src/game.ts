import Input from './systems/input.ts';
import kv from 'konva';
import Player from './entities/player/player.ts';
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
	private actionManager: ActionManager;
	private levels: Level[];
	private currentLevelIndex = 0;
	/** Timestamp of the previous frame, in milliseconds. */
	private lastTime = 0;
	private hasLoggedEmptyLevels = false;
	private rafId: number | null = null;
	private isDestroyed = false;

	private slopeArray: Slope[] = [];
	private originalSlopes: Slope[] = [];

	private actionText: kv.Text;

	private justCancelled: boolean = false;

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

		for(let gridX = 0; gridX < Math.floor(window.innerWidth / Game.GRID_UNIT); ++gridX){
			let xCoord = gridX * Game.GRID_UNIT
			this.gameLayer.add(new kv.Line({
				points: [xCoord, 0, xCoord, window.innerHeight],
				stroke: "rgba(255, 255, 255, 0.05)",
				strokeWidth: 2
			}));
		}
	
		for(let gridY = 0; gridY < Math.floor(window.innerHeight / Game.GRID_UNIT); ++gridY){
			let yCoord = gridY * Game.GRID_UNIT
			this.gameLayer.add(new kv.Line({
				points: [0, yCoord, window.innerWidth, yCoord],
				stroke: "rgba(255, 255, 255, 0.05)",
				strokeWidth: 2
			}));
		}

		// below are the test platforms so u can test movement, delete when we have levels
		// START TEST PLATFORMS
		
		const unit = Game.GRID_UNIT; // 30
		const snap = (val: number) => Math.floor(val / unit) * unit;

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

		this.gameLayer.add(this.player.getSprite());


		if (this.levels.length > 0) {
			[this.slopeArray, this.actionManager] =
				loadLevel(this.levels[this.currentLevelIndex],
					this.gameLayer, this.player);
		}
		else{
			this.slopeArray = [];
			this.actionManager = new ActionManager(this.input, this.player);
		}

		this.actionText = new kv.Text({
			x: this.player.getSprite().x() - 100,
			y: this.player.getSprite().y() - 80,
			width: 200,
			text: this.actionManager.getCurrentAction(),
			fontSize: 30,
			fontFamily: 'Arial',
			fill: "rgba(255, 255, 255, 0.5)",
			align: "center"
		});
		this.gameLayer.add(this.actionText);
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

		if(this.isRestart() && !this.player.justRespawned()){
			this.player.respawn();
			this.player.setRespawned(true);
			this.actionManager.clearUpdates();
			this.actionManager.clearCurrentSelections();
			this.resetSlopeArray();
			console.log(this.slopeArray);
		}

		if(!this.isRestart()) this.player.setRespawned(false);

		if (this.isCancel() && !this.justCancelled){
			this.actionManager.exitAction();
			this.justCancelled = true;
		}

		if(!this.isCancel()) this.justCancelled = false;

		/** Remember to populate slopeArray with array containing level slopes */

		this.player.update(deltaTime, this.gameLayer.getChildren(), this.slopeArray);
		this.actionManager.update(this.slopeArray);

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

		this.actionText.setAttrs({
			x: this.player.getSprite().x() - 100,
			y: this.player.getSprite().y() - 80,
			"text": this.actionManager.getCurrentAction(),
			"opacity": 1.0
		});

		if(this.actionManager.getCurrentAction() == ActionType.NONE){
			this.actionText.setAttrs({
				"opacity": 0.0,
			});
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

	/** Helper to revert all slopes in current level. */
	private resetSlopeArray(){
		this.slopeArray.map(s => {s.revert();});
	}

	/** Checks whether the restart button is pressed in Input. */
	private isRestart(): boolean{
		return this.input.isKeyDown('KeyR');
	}

	/** Checks whether the cancel button is pressed in Input */
	private isCancel(): boolean{
		return this.input.isKeyDown('Escape');
	}
}
