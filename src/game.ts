import Input from './systems/input.ts';
import kv from 'konva';
import Player from './entities/player/player.ts';
import ActionManager from './systems/actionManager.ts';
import Slope from './entities/slope/slope.ts';
import { checkLevelClear } from './systems/collision.ts';
import type { Level } from './levels/level.ts';
import { LevelParser } from './levels/levelParser.ts';
import { loadLevel, unloadLevel } from './scenes/gameScene.ts';
import { getSaveManager } from './save/saveSession';
import { ActionType } from './entities/action/action.ts';

/**
 * Top-level game object. Creates the Konva stage, owns the shared
 * Input and all entities, and runs the main loop.
 */
export default class Game {
    /** Side length for a unit grid in a level */
    public static readonly GRID_UNIT = 30;

    /**
     * Maximum frame simulation time, in seconds.
     */
    private static readonly MAX_DELTA_TIME = 0.1;

    private input: Input;
    private stage: kv.Stage;
    private gameLayer: kv.Layer;
    private player: Player;
    private actionManager: ActionManager;

    private levels: Level[];
    private currentLevelIndex = 0;

    private lastTime = 0;
    private hasLoggedEmptyLevels = false;
    private rafId: number | null = null;
    private isDestroyed = false;

    // Prevent duplicate level completion and save operations.
    private isCompletingLevel = false;

    private slopeArray: Slope[] = [];
    private actionText: kv.Text;

    private justCancelled = false;

    private onAllLevelsComplete?: () => void;

	private tutorialText: string = "";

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
                Math.max(
                    0,
                    actions.length / 2.0 - 0.5
                ) * actionSeparation;

            actionNode.position({
                x: width / 2 + offsetX,
                y: height - actionYOffset,
            });
        });

        this.gameLayer.batchDraw();
    };

    /**
     * Creates the game and loads the requested starting level.
     *
     * If no starting level is supplied, starts at Level 1
     * (the first level in sorted order).
     */
    constructor(
        startingLevelId?: number,
        onAllLevelsComplete?: () => void
    ) {
        this.onAllLevelsComplete = onAllLevelsComplete;

        // Parse and sort all level JSON files.
        const parser = new LevelParser();

        const rawLevelModules = import.meta.glob('./levels/*.json', {
            eager: true,
            import: 'default',
        });
      
        window.addEventListener('resize', this.handleResize);

        this.levels = Object.entries(rawLevelModules)
            .map(([path, rawData]) => parser.validate(rawData, path))
            .sort((a, b) => a.levelId - b.levelId);

        // Find the selected level before constructing the stage.
        if (startingLevelId !== undefined) {
            const index = this.levels.findIndex(
                level => level.levelId === startingLevelId
            );

            if (index === -1) {
                throw new Error(
                    `Level ${startingLevelId} not found`
                );
            }

            this.currentLevelIndex = index;
        }

        // Create the Konva stage.
        this.stage = new kv.Stage({
            container: 'container',
            width: window.innerWidth,
            height: window.innerHeight,
        });

        this.gameLayer = new kv.Layer();
        this.stage.add(this.gameLayer);

		let gridLayer = new kv.Layer();
		gridLayer.listening(false);

		for(let gridX = 0; gridX < Math.floor(window.innerWidth / Game.GRID_UNIT); ++gridX){
			let xCoord = gridX * Game.GRID_UNIT
			gridLayer.add(new kv.Line({
				points: [xCoord, 0, xCoord, window.innerHeight],
				stroke: "rgba(255, 255, 255, 0.05)",
				strokeWidth: 2
			}));
			if(gridX % 10 == 0){
				gridLayer.add(new kv.Text({
					x: xCoord,
					y: 0,
					text: gridX.toString(),
					fill: "rgba(255, 255, 255, 0.2)",
					font: "Arial",
					fontSize: 20,
					fontStyle: 'bold'
				}));
			}
		}
	
		for(let gridY = 0; gridY < Math.floor(window.innerHeight / Game.GRID_UNIT); ++gridY){
			let yCoord = gridY * Game.GRID_UNIT
			gridLayer.add(new kv.Line({
				points: [0, yCoord, window.innerWidth, yCoord],
				stroke: "rgba(255, 255, 255, 0.05)",
				strokeWidth: 2
			}));
			if(gridY % 10 == 0 && gridY != 0){
				gridLayer.add(new kv.Text({
					x: 0,
					y: yCoord,
					text: gridY.toString(),
					fill: "rgba(255, 255, 255, 0.2)",
					font: "Arial",
					fontSize: 20,
					fontStyle: 'bold'
				}));
			}
		}

		this.stage.add(gridLayer);

        // Initialize input and player.
        this.input = new Input(this.stage.container());

        this.player = new Player(
            this.input,
            this.stage.width() / 2,
            this.stage.height() / 2
        );

        this.gameLayer.add(this.player.getSprite());

        // Load the requested level.
        if (this.levels.length > 0) {
            [this.slopeArray, this.actionManager] = loadLevel(
                this.levels[this.currentLevelIndex],
                this.gameLayer,
                this.player
            );
        } else {
            this.slopeArray = [];
            this.actionManager = new ActionManager(
                this.input,
                this.player
            );
        }

        this.actionText = new kv.Text({
          x: this.player.getSprite().x() - 100,
          y: this.player.getSprite().y() - 90,
          width: 200,
          text: this.actionManager.getCurrentAction(),
          fontSize: 30,
          fontFamily: 'Arial',
          fill: "rgba(255, 255, 255, 0.5)",
          align: "center"
        });
        this.gameLayer.add(this.actionText);

        if(this.actionManager.getCurrentAction() == ActionType.NONE){
          this.actionText.setAttrs({
            "opacity": 0.0,
          });
        }
      
        this.gameLayer.draw();
    }

    /**
     * Saves the completed level and unlocks the next level.
     *
     * Replaying an older unlocked level does not move
     * saved Continue progress backward.
     */
    private async completeCurrentLevel(): Promise<void> {
        const currentLevel = this.levels[this.currentLevelIndex];
        const nextLevel = this.levels[this.currentLevelIndex + 1];

        try {
            const saveManager = await getSaveManager();

            if (this.isDestroyed) return;

            const nextAlreadyUnlocked = nextLevel
                ? saveManager.getState().unlockedLevelIds.includes(
                    String(nextLevel.levelId)
                )
                : false;

            // Persist completion before moving to the next level.
            await saveManager.completeLevel(
                String(currentLevel.levelId),
                nextLevel && !nextAlreadyUnlocked
                    ? String(nextLevel.levelId)
                    : undefined
            );

            if (this.isDestroyed) return;

            if (nextLevel) {
                // Only advance after saving successfully.
                const [slopes, manager] = loadLevel(
                    nextLevel,
                    this.gameLayer,
                    this.player
                );

                this.currentLevelIndex += 1;
                this.slopeArray = slopes;
                this.actionManager = manager;

                this.actionText.setAttrs({
					x: this.player.getSprite().x() - 100,
					y: this.player.getSprite().y() - 90,
					"text": this.actionManager.getCurrentAction(),
					"opacity": 1.0
				});

				if(this.actionManager.getCurrentAction() == ActionType.NONE){
					this.actionText.setAttrs({
						"opacity": 0.0,
					});
        		}
				this.actionText.moveToTop();

                this.gameLayer.batchDraw();
            } else {
                // Final level completed.
                this.destroy();
                if (this.onAllLevelsComplete) {
                    this.onAllLevelsComplete();
                } else {
                    window.location.reload();
                }
            }
        } catch (error) {
            console.error(
                'Failed to save or complete level:',
                error
            );

            // Do not advance when saving fails.
            if (!this.isDestroyed) {
                this.player.respawn();
            }
        } finally {
            this.isCompletingLevel = false;
        }
    }

    /**
     * Main game loop.
     */
    private gameLoop = (time: number) => {
        if (this.isDestroyed) return;

        // Pause gameplay while level progress is being saved.
        if (this.isCompletingLevel) {
            this.rafId = requestAnimationFrame(this.gameLoop);
            return;
        }

        const deltaTime = Math.min(
            Game.MAX_DELTA_TIME,
            Math.max(0, (time - this.lastTime) / 1000)
        );

        this.lastTime = time;

        // Restart controls.
        if (
            (this.isRestart() || this.player.controller.need_respawn) &&
            !this.player.justRespawned()
        ) {
            this.player.respawn();
            this.player.setRespawned(true);
			this.player.controller.need_respawn = false;

            this.actionManager.clearUpdates();
            this.actionManager.clearCurrentSelections();

            this.resetSlopeArray();
            console.log(this.slopeArray);
        }

        if (!this.isRestart()) {
            this.player.setRespawned(false);
        }

        // Cancel current action.
        if (this.isCancel() && !this.justCancelled) {
            this.actionManager.exitAction();
            this.justCancelled = true;
        }

        if (!this.isCancel()) {
            this.justCancelled = false;
        }

        // Update gameplay entities.
        this.player.update(
            deltaTime,
            this.gameLayer.getChildren(),
            this.slopeArray
        );

        this.actionManager.update(this.slopeArray);

        // Handle missing levels.
        if (this.levels.length === 0) {
            if (!this.hasLoggedEmptyLevels) {
                console.error('No valid levels available.');
                this.hasLoggedEmptyLevels = true;
            }

            this.rafId = requestAnimationFrame(this.gameLoop);
            return;
        }

        // Check whether the player completed the level.
        const playerBox = this.player.getSprite().getClientRect({
            relativeTo: this.gameLayer,
        });

        if (checkLevelClear(playerBox, this.stage.width())) {
            this.isCompletingLevel = true;

            // Saving is asynchronous; gameLoop is paused
            // by the completion guard above.
            void this.completeCurrentLevel();

            this.rafId = requestAnimationFrame(this.gameLoop);
            return;
        }

        this.actionText.setAttrs({
          x: this.player.getSprite().x() - 100,
          y: this.player.getSprite().y() - 90,
          "text": this.actionManager.getCurrentAction(),
          "opacity": 1.0
        });

        if(this.actionManager.getCurrentAction() == ActionType.NONE){
          this.actionText.setAttrs({
            "opacity": 0.0,
          });
        }

        this.rafId = requestAnimationFrame(this.gameLoop);
    };

    public getPlayer() {
        return this.player;
    }

    /**
     * Starts the game loop.
     */
    public start(): void {
        if (this.isDestroyed || this.rafId !== null) return;

        this.lastTime = performance.now();
        this.rafId = requestAnimationFrame(this.gameLoop);
    }

    /**
     * Cleans up the game and its resources.
     */
    public destroy(): void {
        if (this.isDestroyed) return;

        this.isDestroyed = true;

        if (this.rafId !== null) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }

        window.removeEventListener(
            'resize',
            this.handleResize
        );

        this.input.destroy();
        unloadLevel(this.gameLayer);
        this.stage.destroy();
    }

    /**
     * Reverts all slopes in the current level.
     */
    private resetSlopeArray(): void {
        this.slopeArray.forEach(slope => {
            slope.revert();
        });
    }

    /**
     * Checks whether the restart key is pressed.
     */
    private isRestart(): boolean {
        return this.input.isKeyDown('KeyR');
    }

    /**
     * Checks whether the cancel key is pressed.
     */
    private isCancel(): boolean {
        return this.input.isKeyDown('KeyX');
    }
}
