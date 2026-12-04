import { SaveManager } from './saveManager';
import { BrowserStorageAdapter } from './browserStorageAdapter';

let savePromise: Promise<SaveManager> | undefined;

export function getSaveManager(): Promise<SaveManager> {
    if (!savePromise) {
        savePromise = SaveManager.load(
            new BrowserStorageAdapter(),
            '1'
        ).catch(error => {
            savePromise = undefined;
            throw error;
        });
    }

    return savePromise;
}