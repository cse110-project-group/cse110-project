import Konva from "konva";
import { loadSceneImages } from "../systems/loadSceneImages";
import { createButton } from "../UI/createButton";
import { createScene, WIDTH, HEIGHT } from "./sceneUtils";

// The running Tutorial screen and its cleanup function.
export interface TutorialScene {
	stage: Konva.Stage;
	destroy: () => void;
}

// Load the images needed by the Tutorial screen.
function loadTutorialAssets() {
	return loadSceneImages([
		"/assets/background2.png",
		"/assets/button.png",
	]);
}

// Preload assets before switching to the Tutorial screen.
export async function preloadTutorialAssets(): Promise<boolean> {
	try {
		await loadTutorialAssets();
		return true;
	} catch (err) {
		console.error(err);
		return false;
	}
}

// Create a section containing a heading and tutorial instructions.
function addTutorialSection(
    layer: Konva.Layer,
    title: string,
    content: string,
    x: number,
    y: number,
    sectionHeight: number = 180,
    contentFontSize: number = 20,
    contentLineHeight: number = 1.3
): void {
    const sectionWidth = 500;

	// Section background.
	layer.add(
		new Konva.Rect({
			x,
			y,
			width: sectionWidth,
			height: sectionHeight,
			fill: "#FFE6AD",
			stroke: "#B18B4A",
			strokeWidth: 2,
			cornerRadius: 10,
			listening: false,
		})
	);

	// Section heading.
	layer.add(
		new Konva.Text({
			text: title,
			x: x + 24,
			y: y + 14,
			width: sectionWidth - 48,
			fontSize: 28,
			fontStyle: "bold",
			fill: "#59391D",
			listening: false,
		})
	);

	// Section instructions.
	layer.add(
		new Konva.Text({
			text: content,
			x: x + 24,
			y: y + 54,
			width: sectionWidth - 48,
<<<<<<< HEAD
<<<<<<< HEAD
			fontSize: contentFontSize,
            lineHeight: contentLineHeight,
=======
			fontSize: 20,
			lineHeight: 1.3,
>>>>>>> 6d0f22c (removed unneccsary stage.layer and duplicate code for x and buttonX from mainMenu and edited fontsize in tutorialScene)
=======
			fontSize: contentFontSize,
            lineHeight: contentLineHeight,
>>>>>>> a88e3ce (Add ADD and MULT ability instructions to tutorial)
			fill: "#493725",
			listening: false,
		})
	);
}

// Create the Tutorial screen.
export async function initTutorialScene(
	onBack: () => void
): Promise<TutorialScene | undefined> {
	let bgImg: HTMLImageElement;
	let buttonImg: HTMLImageElement;

	// Load assets before creating the Stage.
	try {
		[bgImg, buttonImg] = await loadTutorialAssets();
	} catch (err) {
		console.error(err);
		return undefined;
	}

	let scene: ReturnType<typeof createScene> | undefined;

    try {
        scene = createScene();
        const { stage, layer, destroy } = scene;
		// Add the existing game background.
		layer.add(
			new Konva.Image({
				image: bgImg,
				width: WIDTH,
				height: HEIGHT,
				listening: false,
			})
		);

		// Add the main parchment panel.
		layer.add(
			new Konva.Rect({
				x: 80,
				y: 45,
				width: WIDTH - 160,
				height: HEIGHT - 90,
				fill: "#F4D28B",
				stroke: "#51391D",
				strokeWidth: 6,
				cornerRadius: 18,
				listening: false,
			})
		);

		// Add the Tutorial title.
		layer.add(
			new Konva.Text({
				text: "HOW TO PLAY",
				x: 0,
				y: 65,
				width: WIDTH,
				align: "center",
				fontSize: 46,
				fontStyle: "bold",
				fill: "#59391D",
				listening: false,
			})
		);

		// Add a short subtitle.
		layer.add(
			new Konva.Text({
				text: "Learn the basics of Trig Temple Rush",
				x: 0,
				y: 125,
				width: WIDTH,
				align: "center",
				fontSize: 24,
				fill: "#735534",
				listening: false,
			})
		);

		// Section 1: Movement.
		addTutorialSection(
			layer,
			"1. Movement",
			[
				"A / Left Arrow: Move left",
				"D / Right Arrow: Move right",
				"Space / W / Up Arrow: Jump",
				"Release early for a shorter jump.",
			].join("\n"),
			120,
			180
		);

		// Section 2: Clearing levels.
		addTutorialSection(
			layer,
			"2. Clearing Levels",
			[
				"Use platforms to cross the room.",
				"Reach the right edge of the level.",
				"Clear each level to advance.",
			].join("\n"),
			660,
			180
		);

		// Section 3: Trigonometry abilities.
        addTutorialSection(
            layer,
            "3. Trigonometry Abilities",
            [
                "COS: Turn a slope horizontal.",
                "SIN: Turn a slope vertical.",
                "ADD: Add the first slope's length to the second.",
                "MULT: Scale the second by the first's length in grid units.",
                "COS/SIN: Choose one slope, then an endpoint.",
                "ADD/MULT: Choose two stabilized slopes, then",
                "an endpoint on the second. The first is consumed.",
            ].join("\n"),
            120,
            382,
            200,
            16,
            1.2
        );

		// Section 4: Obstacles.
		addTutorialSection(
			layer,
			"4. Obstacles",
			[
				"Platforms: Surfaces to stand on.",
				"Walls: Block your movement.",
				"Spikes: Return you to your spawn.",
				"Avoid falling onto spikes.",
			].join("\n"),
			660,
			382
		);

		// Add the Back button.
		layer.add(
			createButton({
				image: buttonImg,
				label: "Back",
				x: WIDTH / 2,
				y: 625,
				width: 220,
				height: 70,
				onClick: onBack,
			})
		);

		return {
			stage,
			destroy,
		};
	} 
    catch (err) {
		scene?.destroy();
		console.error("Failed to build Tutorial screen:", err);
		return undefined;
	}
}
