import Game from './game.ts';
import { init, preloadMainMenuAssets } from './scenes/mainMenu.ts';
import { initLevelSelect, preloadLevelAssets } from './scenes/levelScene.ts';
import {
  initMiniGameScene,
  preloadMiniGameAssets,
} from './scenes/miniGameScene';
import { initMatchingMiniGame } from './scenes/matchingGameScene.ts';

import {
  initLockMiniGame,
  preloadLockMiniGameAssets,
} from './scenes/lockMiniGame.ts';
import {
  initTutorialScene,
  preloadTutorialAssets,
} from './scenes/tutorialScene.ts';
import { initCompletionScene,
  preloadCompletionAssets,
} from './scenes/completeScene.ts';
import { getSaveManager } from './save/saveSession';

async function main() {
  let currentScreen: { destroy: () => void } | undefined;
  let activeGame: Game | undefined;

  let transitioning = false;

/**
 * Switch between menu and minigame scenes.
 * Destroy the old scene only after the new one loads.
*/
  async function switchTo(
    preload: () => Promise<boolean>,
    create: () => Promise<{ destroy: () => void } | undefined>
  ): Promise<boolean> {
    if (transitioning) return false;

    transitioning = true;

    try {
      const loaded = await preload();
      if (!loaded) return false;

      const newScreen = await create();

      if (!newScreen) {
        console.error('Failed to initialize the next screen.');
        return false;
      }

      activeGame?.destroy();
      activeGame = undefined;

      const previousScreen = currentScreen;
      currentScreen = newScreen;
      previousScreen?.destroy();

      return true;
    } catch (err) {
      console.error('Failed to switch screens:', err);
      return false;
    } finally {
      transitioning = false;
    }
  }

/**
 * Save successful minigame completion.
 * Each minigame uses its own unique ID.
*/
async function recordMinigame(
    gameId: string,
    attempts: number
  ): Promise<void> {
    const saveManager = await getSaveManager();

    await saveManager.completeMinigame(
      gameId,
      attempts
    );
}

/**
 * Start a selected unlocked level or resume saved progress.
*/
async function startGame(levelId?: number): Promise<void> {
    if (transitioning) return;

    transitioning = true;

    try {
      const saveManager = await getSaveManager();
      const saveState = saveManager.getState();

      const targetLevelId =
        levelId ?? Number(saveState.currentLevelId);

      if (
        !Number.isInteger(targetLevelId) ||
        !saveState.unlockedLevelIds.includes(
          String(targetLevelId)
        )
      ) {
        throw new Error(
          `Level ${targetLevelId} is locked or invalid.`
        );
      }

      const game = new Game(targetLevelId, () => {
        void showCompletionScreen();
      });

      activeGame?.destroy();
      activeGame = game;

      const previousScreen = currentScreen;
      currentScreen = undefined;
      previousScreen?.destroy();

      game.start();
    } catch (error) {
      console.error('Failed to start game:', error);
    } finally {
      transitioning = false;
    }
}

/**
 * Display the main menu.
*/
async function showMainMenu() {
    await switchTo(
      preloadMainMenuAssets,
      () => init(
        () => {
          // Resume saved progress.
          void startGame();
        },
        () => {
          // Open Level Select.
          void showLevelScreen();
        },
        () => {
          // Open Mini Games.
          void showMiniGameScreen();
        },

        () => {
          // Open the Tutorial screen.
          void showTutorialScreen();
        }
      )
    );
}

/**
 * Display level selection using saved player progress.
*/
async function showLevelScreen() {
    await switchTo(
      preloadLevelAssets,
      async () => {
        const saveManager = await getSaveManager();

        return initLevelSelect(
          () => {
            void showMainMenu();
          },
          (levelId) => {
            void startGame(levelId);
          },
          saveManager.getState()
        );
      }
    );
  }

  /**
   * Display the completion screen after all levels are cleared.
   */
  async function showCompletionScreen() {
    await switchTo(
      preloadCompletionAssets,
      () =>
        initCompletionScene(
          () => {
            void showMainMenu();
          },
          () => {
            void showLevelScreen();
          }
        )
    );
  }

  /**
   * Matching Game.
   *
   * Save each successful round immediately.
   * Wait for pending saves before returning to the menu.
   */
  async function showMatchingMiniGame() {
    let pendingSave: Promise<void> = Promise.resolve();
    let isLeaving = false;

    const returnToMiniGames = () => {
      if (isLeaving) return;
      isLeaving = true;

      void (async () => {
        // Make sure completed rounds finish saving.
        await pendingSave;
        await showMiniGameScreen();
      })();
    };

    await switchTo(
      async () => true,
      async () =>
        initMatchingMiniGame(
          () => {
            // Exit after completing the current round.
            returnToMiniGames();
          },
          () => {
            // Exit without completing the current round.
            // Previously completed rounds are still saved.
            returnToMiniGames();
          },
          'easy',
          (attempts) => {
            // Called when all four pairs are matched.
            // Queue saves so multiple rounds do not
            // overwrite each other through concurrent writes.
            pendingSave = pendingSave.then(async () => {
              try {
                await recordMinigame(
                  'matching-game',
                  attempts
                );
              } catch (error) {
                console.error(
                  'Failed to save Matching Game progress:',
                  error
                );
              }
            });
          }
        )
    );
}

/**
 * Combination Lock.
 *
 * Save progress after five consecutive correct combinations.
*/
async function showLockMiniGame() {
    let isLeaving = false;

    await switchTo(
      preloadLockMiniGameAssets,
      async () =>
        initLockMiniGame(
          (attempts) => {
            if (isLeaving) return;
            isLeaving = true;

            void (async () => {
              try {
                await recordMinigame(
                  'combination-lock',
                  attempts
                );
              } catch (error) {
                console.error(
                  'Failed to save Combination Lock progress:',
                  error
                );
              }

              // Return after attempting to save completion.
              await showMiniGameScreen();
            })();
          },
          () => {
            // Canceling does not save a completion.
            if (isLeaving) return;
            isLeaving = true;

            void showMiniGameScreen();
          }
        )
    );
}

/**
 * Display the Mini Games selection screen.
*/
async function showMiniGameScreen() {
    await switchTo(
      preloadMiniGameAssets,
      () => initMiniGameScene(
        () => {
          void showMainMenu();
        },
        (gameId) => {
          if (gameId === 1) {
            void showMatchingMiniGame();
          } else if (gameId === 2) {
            void showLockMiniGame();
          } else {
            console.log(
              `Mini Game ${gameId} selected`
            );
          }
        }
      )
    );
}

/**
 * Display the Tutorial screen.
*/
async function showTutorialScreen() {
    await switchTo(
      preloadTutorialAssets,
      () => initTutorialScene(() => {
        // Return to the Main Menu when Back is clicked.
        void showMainMenu();
      })
    );
}
  window.addEventListener('beforeunload', () => {
    activeGame?.destroy();
    activeGame = undefined;
  });

  await showMainMenu();
}

void main();
