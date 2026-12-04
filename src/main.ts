import Game from './game.ts'
import { init, preloadMainMenuAssets } from './scenes/mainMenu.ts'
import { initLevelSelect, preloadLevelAssets } from './scenes/levelScene.ts'
import {
  initMiniGameScene,
  preloadMiniGameAssets,
<<<<<<< HEAD
} from "./scenes/miniGameScene.ts";
=======
} from "./scenes/miniGameScene";
import { initMatchingMiniGame } from "./scenes/matchingGameScene.ts";
>>>>>>> f81051f (fixed issues)
import {
  initLockMiniGame,
  preloadLockMiniGameAssets,
} from './scenes/lockMiniGame.ts'
import { initMatchingMiniGame } from "./scenes/matchingGameScene.ts";

async function main() {
  let currentScreen: { destroy: () => void } | undefined;
  let activeGame: Game | undefined;

  let transitioning = false;

  async function switchTo(
    preload: () => Promise<boolean>,
    create: () => Promise<{ destroy: () => void } | undefined>
  ): Promise<boolean> {
    if (transitioning) return false;
    transitioning = true;

    try {
      // Load all assets before switching.
      const loaded = await preload();
      if (!loaded) return false;

      // Initialize the next screen before destroying the old one.
      const newScreen = await create();

      if (!newScreen) {
        console.error("Failed to initialize the next screen.");
        return false;
      }

      // Switch only after initialization succeeds.
      activeGame?.destroy();
      activeGame = undefined;

      const previousScreen = currentScreen;
      currentScreen = newScreen;
      previousScreen?.destroy();

      return true;
    } catch (err) {
      console.error("Failed to switch screens:", err);
      return false;
    } finally {
      transitioning = false;
    }
  }

async function showMainMenu() {
    await switchTo(
      preloadMainMenuAssets,
      () => init(
        () => {
          // Start the actual game.
          if (transitioning) return;

          transitioning = true;

          try {
            activeGame?.destroy();
            const game = new Game();
            activeGame = game;

            currentScreen?.destroy();
            currentScreen = undefined;

            game.start();
          } catch (err) {
            console.error("Failed to start game:", err);
          } finally {
            transitioning = false;
          }
        },
        () => {
          // Open the Level Selection screen.
          void showLevelScreen();
        },

        () => {
          // Open the Mini Games screen.
          void showMiniGameScreen();
        }
      )
    );
  }

  async function showLevelScreen() {
    await switchTo(
      preloadLevelAssets,
      () => initLevelSelect(() => {
        // Return to the Main Menu when Back is clicked.
        void showMainMenu();
      })
    );
  }

  async function showLockMiniGame() {
    await switchTo(
      preloadLockMiniGameAssets,
      async () =>
        initLockMiniGame(
          () => {
            // Return to the Mini Games screen when the mini-game is completed.
            void showMiniGameScreen();
          },
          () => {
            // Return to the Mini Games screen when the mini-game is canceled.
            void showMiniGameScreen();
          }
        )
    );
  }
async function showMatchingMiniGame() {
	await switchTo(
    	async () => true,
    	async () =>
      		initMatchingMiniGame(
        		() => {
          			void showMiniGameScreen();
        		},
        	() => {
          	void showMiniGameScreen();
        }
    )
  	);
}

async function showMiniGameScreen() {
    await switchTo(
      preloadMiniGameAssets,
      () => initMiniGameScene(
        () => {
          // Return to the Main Menu.
          void showMainMenu();
        },
        (gameId) => {
          if (gameId==1) {
            void showMatchingMiniGame();
          } else {
            console.log(`Mini game ${gameId} selected`)
          }
          if (gameId === 2) {
            void showLockMiniGame();
          } else {
            console.log(`Mini Game ${gameId} selected`);
          }
          console.log(`Mini Game ${gameId} selected`);
        }
      )
    );
  }

  window.addEventListener('beforeunload', () => {
    activeGame?.destroy();
    activeGame = undefined;
  });

  await showMainMenu();
}

main();
