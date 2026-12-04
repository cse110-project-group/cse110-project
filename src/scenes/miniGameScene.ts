import Konva from "konva";
import { loadSceneImages } from "../systems/loadSceneImages";
import { createButton } from "../UI/createButton";
import { createScene, WIDTH, HEIGHT } from "./sceneUtils";


// Cache the assets needed for the Mini Games screen.
let miniGameAssetsPromise:
 | Promise<[HTMLImageElement, HTMLImageElement]>
 | undefined;


// Reset cached assets between tests.
export function resetMiniGameAssets(): void {
  miniGameAssetsPromise = undefined;
}


// Load images used by the Mini Games screen.
function loadMiniGameAssets() {
  if (!miniGameAssetsPromise) {
    miniGameAssetsPromise = loadSceneImages([
      "/assets/background2.png",
      "/assets/button.png",
    ])
      .then(
        (images) =>
          [images[0], images[1]] as [HTMLImageElement, HTMLImageElement]
      )
      .catch((err) => {
        miniGameAssetsPromise = undefined;
        throw err;
      });
  }

  return miniGameAssetsPromise;
}

// The running Mini Games screen and its cleanup function.
export interface MiniGameScene {
 stage: Konva.Stage;
 destroy: () => void;
}


// Creates the Mini Games selection screen.
export async function initMiniGameScene(
 onBack: () => void,
 onSelectMiniGame: (gameId: number) => void
): Promise<MiniGameScene | undefined> {
 let bgImg: HTMLImageElement;
 let buttonImg: HTMLImageElement;


 // Load the images before creating the Stage.
 try {
   [bgImg, buttonImg] = await loadMiniGameAssets();
 } catch (err) {
   console.error(err);
   return undefined;
 }


 // Create the Stage and Layer.
 const { stage, layer, destroy } = createScene();


 // Add the background.
 layer.add(
   new Konva.Image({
     image: bgImg,
     width: WIDTH,
     height: HEIGHT,
   })
 );

// Add the title.
 layer.add(
   new Konva.Text({
     text: "Mini Games",
     x: WIDTH / 2 - 190 - 180,
     y: 200,
     width: 360,
     align: "center",
     fontSize: 40,
     fontStyle: "bold",
     fill: "black",
     shadowBlur: 10,
     shadowColor: "white"
   })
 );


 // Create the two Mini Game buttons.
 const miniGames = [
   { id: 1, label: "Matching" },
   { id: 2, label: "Comb. Lock" },
 ];


  const btnW = 50 * 5;
  const btnH = 15 * 5;
  const buttonX = WIDTH / 2 - 190;
  const startY = 330;
  const gap = 90;


 miniGames.forEach((game, index) => {
   const miniGameButton = createButton({
     image: buttonImg,
     label: game.label,
     x: buttonX,
     y: startY + index * gap,
     width: btnW,
     height: btnH,
     onClick: () => onSelectMiniGame(game.id),
   });


   layer.add(miniGameButton);
 });


 // Create the Back button.
 layer.add(
   createButton({
     image: buttonImg,
     label: "Back",
     x: 450,
     y: startY + miniGames.length * gap,
     width: btnW,
     height: btnH,
     onClick: onBack,
   })
 );


 return {
   stage,
   destroy,
 };

}

// Preload assets before transitioning to this screen.
export async function preloadMiniGameAssets(): Promise<boolean> {
 try {
   await loadMiniGameAssets();
   return true;
 } catch (err) {
   console.error(err);
   return false;
 }
}
