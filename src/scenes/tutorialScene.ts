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
	y: number
): void {
	const sectionWidth = 500;
	const sectionHeight = 180;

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
			fontSize: 21,
			lineHeight: 1.4,
			fill: "#493725",
			listening: false,
		})
	);
}

