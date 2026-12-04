import kv from 'konva';
import Player from '../entities/player/player.ts';
import Platform from '../entities/platform/platform.ts';
import SpikesModel from '../entities/spikes/spikesModel.ts';
import type { Level } from '../levels/level.ts';
import Slope from '../entities/slope/slope.ts';
import Action from '../entities/action/action.ts';
import ActionManager from '../systems/actionManager.ts';
import { loadCachedImage } from '../systems/imageCache.ts';
import Game from '../game.ts';

const LEVEL_BG = '/assets/bg_level.png';
const bgResizeHandlers = new WeakMap<kv.Layer, () => void>();

export function unloadLevel(gameLayer: kv.Layer): void {
	const resizeBg = bgResizeHandlers.get(gameLayer);
	if (resizeBg) {
		window.removeEventListener('resize', resizeBg);
		bgResizeHandlers.delete(gameLayer);
	}

	gameLayer.find('.solid').forEach((node) => node.destroy());
	gameLayer.find('.slope').forEach((node) => node.destroy());
	gameLayer.find('.spikes').forEach((node) => node.destroy());
	gameLayer.find('.action').forEach((node) => node.destroy());
	gameLayer.find('.bg').forEach((node) => node.destroy());
}

export function loadLevel(
	level: Level,
	gameLayer: kv.Layer,
	player: Player
): [Slope[], ActionManager] {
	gameLayer.find('.solid').forEach((node) => node.destroy());
	gameLayer.find('.slope').forEach((node) => node.destroy());
	gameLayer.find('.spikes').forEach((node) => node.destroy());
	gameLayer.find('.action').forEach((node) => node.destroy());

	const stageWidth = gameLayer.getStage()?.width() ?? 1280;
	const stageHeight = gameLayer.getStage()?.height() ?? 720;

	if (gameLayer.find('.bg').length === 0) {
		const addBackground = (bg: kv.Shape) => {
			if (gameLayer.find('.bg').length > 0 || !gameLayer.getStage()) {
				bg.destroy();
				return;
			}
			gameLayer.add(bg);
			bg.moveToBottom();

			const resizeBg = () => {
				if (!bg.getStage()) return;
				const scaleX = gameLayer.scaleX() || 1;
				const scaleY = gameLayer.scaleY() || 1;
				bg.x(-gameLayer.x() / scaleX);
				bg.y(-gameLayer.y() / scaleY);
				bg.width(window.innerWidth / scaleX);
				bg.height(window.innerHeight / scaleY);
				gameLayer.batchDraw();
			};

			bgResizeHandlers.set(gameLayer, resizeBg);
			resizeBg();
			window.addEventListener('resize', resizeBg);
		};

		loadCachedImage(LEVEL_BG)
			.then((bgImg) => {
				addBackground(new kv.Rect({
					x: 0,
					y: 0,
					width: window.innerWidth,
					height: window.innerHeight,
					fillPatternImage: bgImg,
					fillPatternRepeat: 'repeat',
					listening: false,
					name: 'bg'
				}));
			})
			.catch((err) => {
				console.error('Failed to load level background:', err);
				addBackground(new kv.Rect({
					x: 0,
					y: 0,
					width: window.innerWidth,
					height: window.innerHeight,
					fill: '#312d2d',
					listening: false,
					name: 'bg'
				}));
			});
	}

	const actionSeparation: number = 300;
	const actionYOffset: number = 50;

	let slopeList: Slope[] = [];
	let actionManager = new ActionManager(player.controller.getInput(), player);

	// Invisible left-edge boundary wall (x: -40..0) spanning full screen height
	// Stops the player's leftmost edge flush at x = 0 so the sprite never clips off-screen
	gameLayer.add(new kv.Rect({
		x: -40,
		y: 0,
		width: 40,
		height: stageHeight,
		name: 'solid'
	}));

	for (const rect of [...level.platforms, ...level.walls]) {
		const platform = new Platform(
			rect.upperLeft.x * Game.GRID_UNIT, 
			rect.upperLeft.y * Game.GRID_UNIT, 
			rect.width * Game.GRID_UNIT, 
			rect.height * Game.GRID_UNIT
		);
		gameLayer.add(platform.getSprite());
	}

	for (const slope of level.slopes) {
		let slopeObject = new Slope(
			Number.isInteger(slope.startPoint.x) ? slope.startPoint.x * Game.GRID_UNIT : slope.startPoint.x,
			Number.isInteger(slope.startPoint.y) ? slope.startPoint.y * Game.GRID_UNIT : slope.startPoint.y,
			Number.isInteger(slope.xComponent) ? slope.xComponent * Game.GRID_UNIT : slope.xComponent,
			Number.isInteger(slope.yComponent) ? slope.yComponent * Game.GRID_UNIT : slope.yComponent);

		slopeList.push(slopeObject);
		gameLayer.add(slopeObject.getSprite());
	}

	for (const row of level.spikes) {
		const spikes = new SpikesModel(row.upperLeft.x * Game.GRID_UNIT,
									   row.upperLeft.y * Game.GRID_UNIT,
									   row.width * Game.GRID_UNIT);
		gameLayer.add(spikes.getSprite());
	}

	// Bottom dungeon spikes (30px tall at the bottom of the screen)
	const spikeHeight = 30;
	gameLayer.add(new kv.Rect({
		x: 0,
		y: stageHeight - spikeHeight,
		width: stageWidth,
		height: spikeHeight,
		fill: '#c53030',
		name: 'spikes bottom-spikes'
	}));

	player.controller.setSpawn(level.spawnPoint.x * Game.GRID_UNIT, 
								level.spawnPoint.y * Game.GRID_UNIT);
	player.controller.respawn();

	player.getSprite().moveToTop();

	const actionCount = level.actions.length;
	for (let a = 0; a < actionCount; ++a){
		let x = a * actionSeparation
		let actionObject = new Action(player.controller.getInput(),
									  actionManager,
									  level.actions[a],
									  actionSeparation / 2 + x,
									  stageHeight - actionYOffset);
		gameLayer.add(actionObject.getSprite());
	}
	
	gameLayer.batchDraw();

	return [slopeList, actionManager];
}
