// src/mainMenu.ts
import Konva from "konva";
import { resetImageCache } from "../systems/imageCache";
import { loadSceneImages } from "../systems/loadSceneImages";
import { createButton } from "../UI/createButton";
import { createScene, WIDTH, HEIGHT } from "./sceneUtils";

let mainMenuAssetsPromise:
  | Promise<[HTMLImageElement, HTMLImageElement]>
  | undefined;


// Reset cached assets between tests.
export function resetMainMenuAssets(): void {
  mainMenuAssetsPromise = undefined;
  resetImageCache();
}

// Load images once and reuse them when returning to the menu.
function loadMainMenuAssets() {
  if (!mainMenuAssetsPromise) {
    mainMenuAssetsPromise = loadSceneImages([
      "/assets/background2.png",
      "/assets/button.png",
    ]).then((images) => [images[0], images[1]] as [HTMLImageElement, HTMLImageElement])
      .catch((err) => {
      mainMenuAssetsPromise = undefined;
      throw err;
    });
  }

  
  return mainMenuAssetsPromise;
}

// Check that menu images load before switching scenes.
export async function preloadMainMenuAssets(): Promise<boolean> {
  try {
    await loadMainMenuAssets();
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}


// The running menu: its stage, and a way to tear everything down.
export interface MainMenu {
  stage: Konva.Stage;
  destroy: () => void;
}

// Scale the stage to fit the window while keeping the aspect ratio.
export { fitStageToWindow } from "../scenes/sceneUtils";

// onStart runs when Start Game is clicked.
export async function init(
  onStart: () => void,
  onLevels: () => void,
  onMiniGames: () => void,
  onTutorial: () => void,
): Promise<MainMenu | undefined> {
  let bgImg: HTMLImageElement;
  let playImg: HTMLImageElement;

  // Load images before creating the stage, so a failed load leaves no blank canvas.
  try {
    [bgImg, playImg] = await loadMainMenuAssets();
  } catch (err) {
    console.error(err);
    return undefined;
  }

  const { stage, layer: menuLayer, destroy } = createScene();
  const buttonX = WIDTH / 2 - 190;

  try {
    menuLayer.add(
      new Konva.Image({ image: bgImg, width: WIDTH, height: HEIGHT })
    );

   // Add the title.
   menuLayer.add(
     new Konva.Text({
       text: "Trig Temple Rush",
       x: buttonX - 180,
       y: 180,
       width: 360,
       align: "center",
       fontSize: 40,
       fontStyle: "bold",
       fill: "black",
       shadowBlur: 10,
       shadowColor: "white"
     })
   );

    const btnW = 50 * 5;
    const btnH = 15 * 5;
    const startY = 280;
    const gap = 90;

    const buttons = [
      { label: "Start Game", onClick: onStart },
      { label: "Levels", onClick: onLevels },
      { label: "Mini Games", onClick: onMiniGames },
      { label: "Tutorial", onClick: onTutorial },
    ];

    buttons.forEach(({ label, onClick }, i) => {
      menuLayer.add(
        createButton({
          image: playImg,
          label,
          x: buttonX,
          y: startY + gap * i,
          width: btnW,
          height: btnH,
          onClick,
        })
      );
    });

    return {
      stage,
      destroy,
    };
  } catch (err) {
    destroy();
    console.error("Failed to build Main Menu:", err);
    return undefined;
  }
}