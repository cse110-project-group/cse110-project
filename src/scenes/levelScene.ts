
import Konva from "konva";
import { loadCachedImage, resetImageCache } from "../systems/imageCache";
import { createButton } from "../UI/createButton";
import { createScene, WIDTH, HEIGHT } from "./sceneUtils";
import type { SaveState } from "../save/saveState";

export const TOTAL_LEVELS = 6;

let levelAssetsPromise:
  | Promise<[HTMLImageElement, HTMLImageElement, HTMLImageElement]>
  | undefined;

// Reset cached level assets between tests.
export function resetLevelAssets(): void {
  levelAssetsPromise = undefined;
  resetImageCache();
}

function loadLevelAssets() {
  if (!levelAssetsPromise) {
    levelAssetsPromise = Promise.all([
      loadCachedImage("/assets/background2.png"),
      loadCachedImage("/assets/button.png"),
      loadCachedImage("/assets/Locked_Level.png"),
    ]).catch((err) => {
      levelAssetsPromise = undefined;
      throw err;
    });
  }

  return levelAssetsPromise;
}

// The running level screen and its cleanup function.
export interface LevelSelect {
  stage: Konva.Stage;
  destroy: () => void;
}

/**
 * Creates the level selection screen.
 *
 * onBack: Returns to the main menu.
 * onSelectLevel: Starts the selected unlocked level.
 * progress: Saved completed and unlocked levels.
 */
export async function initLevelSelect(
  onBack: () => void,
  onSelectLevel?: (levelId: number) => void,
  progress?: Pick<SaveState, "unlockedLevelIds" | "completedLevelIds">
): Promise<LevelSelect | undefined> {
  let bgImg: HTMLImageElement;
  let buttonImg: HTMLImageElement;
  let Locked_LevelImg: HTMLImageElement;

  // Load images before creating the Stage.
  try {
    [bgImg, buttonImg, Locked_LevelImg] = await loadLevelAssets();
  } catch (err) {
    console.error(err);
    return undefined;
  }

  // Read saved player progress.
  // Level 1 is the default unlocked level for a new game.
  const unlockedLevels = new Set(
    progress?.unlockedLevelIds ?? ["1"]
  );

  const completedLevels = new Set(
    progress?.completedLevelIds ?? []
  );

  // Create the Stage and Layer.
  const { stage, layer: levelLayer, destroy } = createScene();

  try {
    // Add the background.
    levelLayer.add(
      new Konva.Image({
        image: bgImg,
        width: WIDTH,
        height: HEIGHT,
      })
    );

    // Add the title.
    levelLayer.add(
      new Konva.Text({
        text: "Level Select",
        x: 0,
        y: 100,
        width: WIDTH,
        align: "center",
        fontSize: 60,
        fontStyle: "bold",
        stroke: "white",
        fill: "black",
        shadowBlur: 20,
        shadowColor: "black"
      })
    );

    // Level button dimensions and spacing.
    const columns = 3;

    const btnW = 190;
    const btnH = 100;

    const gapX = 260;
    const gapY = 155;

    const startX = WIDTH / 2 - ((columns - 1) * gapX) / 2;
    const startY = 330;

    // Create the level buttons in a 2x3 grid.
    for (let level = 1; level <= TOTAL_LEVELS; level++) {
      const index = level - 1;

      const col = index % columns;
      const row = Math.floor(index / columns);

      const x = startX + col * gapX;
      const y = startY + row * gapY;

      // Check saved player progress.
      const levelId = String(level);

      const isUnlocked = unlockedLevels.has(levelId);
      const isCompleted = completedLevels.has(levelId);

      // Use the normal image for unlocked levels
      // and the locked image for unavailable levels.
      const levelButton = createButton({
        image: isUnlocked ? buttonImg : Locked_LevelImg,

        label: isCompleted
          ? `Level ${level} ✓`
          : `Level ${level}`,

        x,
        y,
        width: btnW,
        height: btnH,
        labelPosition: "above",
        labelBackground: true,

        onClick: () => {
          // Only allow unlocked levels to be selected.
          if (isUnlocked && onSelectLevel) {
            onSelectLevel(level);
          }
        },
      });

      // Disable interaction with locked levels.
      // Also disable selection until a launch callback is provided.
      levelButton.listening(
        isUnlocked && onSelectLevel !== undefined
      );

      levelLayer.add(levelButton);
    }

    // Create a Back button.
    levelLayer.add(
      createButton({
        image: buttonImg,
        label: "Back",
        x: WIDTH / 2,
        y: 650,
        width: 220,
        height: 75,
        onClick: onBack,
      })
    );

    // Add the Layer to the Stage.
    return {
      stage,
      destroy,
    };
  } catch (err) {
    destroy();
    console.error("Failed to build Level Select:", err);
    return undefined;
  }
}

export async function preloadLevelAssets(): Promise<boolean> {
  try {
    await loadLevelAssets();
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}
