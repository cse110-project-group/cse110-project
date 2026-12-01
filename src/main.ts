import Game from './game.ts'
import { init, preloadMainMenuAssets } from './scenes/mainMenu.ts'
import type { MainMenu } from './scenes/mainMenu.ts'
import { initLevelSelect, preloadLevelAssets } from './scenes/levelScene.ts'
import type { LevelSelect } from './scenes/levelScene.ts'
import {
 initMiniGameScene,
 preloadMiniGameAssets,
 type MiniGameScene,
} from "./scenes/miniGameScene";


async function main() {
	let menu: MainMenu | undefined;

	let levelScreen: LevelSelect | undefined;

    let miniGameScreen: MiniGameScene | undefined;

    let transitioning = false;

async function showMainMenu() {
    if (transitioning) return;
    transitioning = true;

    try {
        // Load assets before destroying the level screen.
        const loaded = await preloadMainMenuAssets();
        if (!loaded) return;

        levelScreen?.destroy();
        levelScreen = undefined;

        miniGameScreen?.destroy();
        miniGameScreen = undefined;

        const newMenu = await init(
            () => {
                // EXISTING: Start Game behavior.
                if (transitioning) return;
                transitioning = true;

                try {
                    const game = new Game();

                    menu?.destroy();
                    menu = undefined;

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
                void showMiniGameScreen();
            }

        );

        if (!newMenu) {
            console.error("Main menu failed to initialize.");
            return;
        }

        menu = newMenu;
    } catch (err) {
        console.error("Failed to open main menu:", err);
    } finally {
        transitioning = false;
    }
}


	
async function showLevelScreen() {
    if (transitioning) return;
    transitioning = true;

    try {
        // Load assets before destroying the main menu.
        const loaded = await preloadLevelAssets();
        if (!loaded) return;

        menu?.destroy();
        menu = undefined;

        const newLevelScreen = await initLevelSelect(() => {
            // Return to the Main Menu when Back is clicked.
            void showMainMenu();
        });

        if (!newLevelScreen) {
            console.error("Level screen failed to initialize.");
            return;
        }

        levelScreen = newLevelScreen;
    } 
    catch (err) {
        console.error("Failed to open level screen:", err);
    } 
    finally {
        transitioning = false;
    }
}

async function showMiniGameScreen() {
   if (transitioning) return;
   transitioning = true;


   try {
       const loaded = await preloadMiniGameAssets();
       if (!loaded) return;


       menu?.destroy();
       menu = undefined;


       levelScreen?.destroy();
       levelScreen = undefined;


       const newMiniGameScreen = await initMiniGameScene(
           () => {
               void showMainMenu();
           },
           (gameId) => {
               console.log(`Mini Game ${gameId} selected`);
           }
       );


       if (!newMiniGameScreen) {
           console.error("Mini Games screen failed to initialize.");
           return;
       }


       miniGameScreen = newMiniGameScreen;
   } catch (err) {
       console.error("Failed to open Mini Games screen:", err);
   } finally {
       transitioning = false;
   }
}
    await showMainMenu();
}

main();