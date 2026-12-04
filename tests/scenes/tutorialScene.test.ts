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
	if (screens.delete(screen)) {
		screen.destroy();
	}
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

let stagesBeforeTest: Set<Konva.Stage>;

beforeEach(() => {
    stagesBeforeTest = new Set(Konva.stages);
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
	[...Konva.stages]
	.filter((stage) => !stagesBeforeTest.has(stage))
	.forEach((stage) => stage.destroy());

	document.body.style.cursor = "default";
	document.body.innerHTML = "";

	vi.restoreAllMocks();
});

describe("initTutorialScene", () => {
	// Test 1: Screen construction.
	it("creates the Tutorial screen with all four sections", async () => {
		const screen = await createTestScreen();
		const [layer] = screen.stage.getLayers();

		const texts = layer
			.find<Konva.Text>("Text")
			.map((text) => text.text());

		expect(screen.stage.getLayers()).toHaveLength(1);
		expect(texts).toContain("HOW TO PLAY");
		expect(texts).toContain("1. Movement");
		expect(texts).toContain("2. Clearing Levels");
		expect(texts).toContain("3. Trigonometry Abilities");
		expect(texts).toContain("4. Obstacles");

		expect(findButton(layer, "Back")).toBeDefined();
	});

	// Test 2: Tutorial instructions.
	it("displays the important gameplay instructions", async () => {
		const screen = await createTestScreen();
		const [layer] = screen.stage.getLayers();

		const content = layer
			.find<Konva.Text>("Text")
			.map((text) => text.text())
			.join("\n");

		expect(content).toContain("Move left");
		expect(content).toContain("Move right");
		expect(content).toContain("Jump");
		expect(content).toContain("Reach the right edge");
		expect(content).toContain("COS");
        expect(content).toContain("SIN");
        expect(content).toContain("ADD:");
        expect(content).toContain("MULT:");
        expect(content).toContain("two stabilized slopes");
        expect(content).toContain("Spikes");
	});

	// Test 3: Back button.
	it("calls onBack when Back is clicked", async () => {
		const onBack = vi.fn();
		const screen = await createTestScreen(onBack);
		const [layer] = screen.stage.getLayers();

		const backButton = findButton(layer, "Back");

		backButton.fire("click");

		expect(onBack).toHaveBeenCalledTimes(1);
	});

	// Test 4: Asset preloading.
	it("preloads Tutorial assets without creating a stage", async () => {
		const loaded = await preloadTutorialAssets();

		expect(loaded).toBe(true);
		expect(loadImage).toHaveBeenCalledTimes(2);
		expect(Konva.stages).toHaveLength(0);

		await createTestScreen();

		// Initialization should reuse preloaded images.
		expect(loadImage).toHaveBeenCalledTimes(2);
	});

	// Test 5: Asset caching.
	it("reuses cached images when reopening the Tutorial", async () => {
		const firstScreen = await createTestScreen();

		expect(loadImage).toHaveBeenCalledTimes(2);

		destroyTestScreen(firstScreen);

		await createTestScreen();

		// Reopening should not load the same images again.
		expect(loadImage).toHaveBeenCalledTimes(2);
	});

	// Test 6: Asset preload failure.
	it("returns false when Tutorial assets fail to preload", async () => {
		const errorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		vi.mocked(loadImage).mockRejectedValueOnce(
			new Error("Failed to load image")
		);

		const loaded = await preloadTutorialAssets();

		expect(loaded).toBe(false);
		expect(Konva.stages).toHaveLength(0);
		expect(errorSpy).toHaveBeenCalled();
	});

	// Test 7: Initialization failure and recovery.
	it("recovers after a failed image load", async () => {
		const errorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		vi.mocked(loadImage).mockRejectedValueOnce(
			new Error("Failed to load image")
		);

		const failedScreen = await initTutorialScene(vi.fn());

		expect(failedScreen).toBeUndefined();
		expect(Konva.stages).toHaveLength(0);
		expect(errorSpy).toHaveBeenCalled();

		const recoveredScreen = await createTestScreen();

		expect(recoveredScreen).toBeDefined();
		expect(loadImage).toHaveBeenCalledTimes(3);
	});

	// Test 8: Scene cleanup.
	it("destroy removes the stage and resize listener and resets the cursor", async () => {
		const addSpy = vi.spyOn(window, "addEventListener");
        const removeSpy = vi.spyOn(window, "removeEventListener");
        const screen = await createTestScreen();

        const resizeRegistration = addSpy.mock.calls.find(
            ([event]) => event === "resize"
        );

        expect(resizeRegistration).toBeDefined();
		const destroySpy = vi.spyOn(screen.stage, "destroy");

		document.body.style.cursor = "pointer";

		destroyTestScreen(screen);

		expect(destroySpy).toHaveBeenCalledTimes(1);
		expect(Konva.stages).not.toContain(screen.stage);
		expect(removeSpy).toHaveBeenCalledWith(
            "resize",
            resizeRegistration![1]
        );
		expect(document.body.style.cursor).toBe("default");
	});

	// Test 9: Construction failure.
	it("cleans up the stage if building the Tutorial fails", async () => {
		const errorSpy = vi
			.spyOn(console, "error")
			.mockImplementation(() => {});

		const removeSpy = vi.spyOn(window, "removeEventListener");

		vi.spyOn(buttonModule, "createButton").mockImplementationOnce(() => {
			throw new Error("Failed to create button");
		});

		const screen = await initTutorialScene(vi.fn());

		expect(screen).toBeUndefined();
		expect(Konva.stages).toHaveLength(0);

		expect(removeSpy).toHaveBeenCalledWith(
			"resize",
			expect.any(Function)
		);

		expect(errorSpy).toHaveBeenCalled();
	});

    // Test 10: Window resizing.
    it("rescales the Tutorial when the window is resized", async () => {
        const screen = await createTestScreen();

        Object.defineProperty(window, "innerWidth", {
            value: 640,
            configurable: true,
        });

        Object.defineProperty(window, "innerHeight", {
            value: 720,
            configurable: true,
        });

        window.dispatchEvent(new Event("resize"));

        expect(screen.stage.scaleX()).toBe(0.5);
        expect(screen.stage.scaleY()).toBe(0.5);
        expect(screen.stage.width()).toBe(640);
        expect(screen.stage.height()).toBe(360);
    });
});
