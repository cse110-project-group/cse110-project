// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, } from "vitest";
import "../helpers/canvasStub.ts";
import Konva from "konva";
import { loadImage } from "../../src/systems/loadImage.ts";
import { resetImageCache } from "../../src/systems/imageCache.ts";
import * as buttonModule from "../../src/UI/createButton.ts";
import { initTutorialScene, preloadTutorialAssets, type TutorialScene, } from "../../src/scenes/tutorialScene.ts";

// Mock image loading so actual image files are not needed.
vi.mock("../../src/systems/loadImage.ts", () => ({
	loadImage: vi.fn(() =>
		Promise.resolve(document.createElement("canvas"))
	),
}));

// Track Tutorial screens so they can be cleaned up after each test.
const screens = new Set<TutorialScene>();

// Create and track a Tutorial screen.
async function createTestScreen(
	onBack: () => void = vi.fn()
): Promise<TutorialScene> {
	const screen = await initTutorialScene(onBack);

	if (!screen) {
		throw new Error("Failed to initialize Tutorial screen.");
	}

	screens.add(screen);
	return screen;
}

// Destroy a screen and remove it from the cleanup collection.
function destroyTestScreen(screen: TutorialScene): void {
	screens.delete(screen);
	screen.destroy();
}

// Find a button by its label.
function findButton(
	layer: Konva.Layer,
	label: string
): Konva.Group {
	const group = layer
		.find<Konva.Group>("Group")
		.find((g) => g.findOne<Konva.Text>("Text")?.text() === label);

	if (!group) {
		throw new Error(`No button labeled "${label}"`);
	}

	return group;
}

beforeEach(() => {
	vi.mocked(loadImage).mockReset();
	vi.mocked(loadImage).mockImplementation(() =>
		Promise.resolve(
			document.createElement("canvas") as unknown as HTMLImageElement
		)
	);

	document.body.innerHTML = '<div id="container"></div>';

	Object.defineProperty(window, "innerWidth", {
		value: 1280,
		configurable: true,
	});

	Object.defineProperty(window, "innerHeight", {
		value: 720,
		configurable: true,
	});

	resetImageCache();
});

afterEach(() => {
	// Destroy all remaining Tutorial screens.
	screens.forEach((screen) => screen.destroy());
	screens.clear();

	// Clean up any remaining Konva stages.
	[...Konva.stages].forEach((stage) => stage.destroy());

	document.body.style.cursor = "default";
	document.body.innerHTML = "";

	vi.restoreAllMocks();
});

